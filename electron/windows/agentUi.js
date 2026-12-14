const { WebContentsView, shell } = require('electron');

const { logger } = require('../logger');
const {
  AGENT_SERVER_URL,
  AGENT_UI_PARTITION,
  POPUP_PARTITIONS,
  popupAllowedUrls,
} = require('../constants');
const { WIDTH, HEIGHT } = require('../constants/size');
const { guardNavigation, openExternalSafely } = require('../utils/navigation');

/** Matches the Profile area's rounded corners. */
const AGENT_UI_BORDER_RADIUS = 8;

/**
 * The allowed agent UI popups open in-app, in their own partition; every
 * other URL goes to the default browser through the scheme filter.
 * @param {Electron.BrowserWindow} parent
 */
const agentPopupHandler =
  (parent) =>
  ({ url }) => {
    if (popupAllowedUrls.includes(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent,
          modal: true,
          width: WIDTH,
          height: HEIGHT,
          autoHideMenuBar: true,
          resizable: false,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            partition: POPUP_PARTITIONS.AGENT_POPUP,
          },
        },
      };
    }

    openExternalSafely(shell, logger, url);
    return { action: 'deny' };
  };

const isNonNegativeNumber = (value) => Number.isFinite(value) && value >= 0;

/**
 * The renderer's `AgentUiBounds`, rounded to whole pixels: a rectangle, or
 * `null` to hide the view. Anything else is `undefined`.
 */
const parseAgentUiBounds = (value) => {
  if (value === null) return null;
  if (typeof value !== 'object') return undefined;
  const { x, y, width, height } = value;
  if (![x, y, width, height].every(isNonNegativeNumber)) return undefined;
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
};

/**
 * The agent UI, in its own view and session over the Profile area of `parent`.
 * Created on the first bounds, hidden on `null`, and closed when the Profile
 * area unmounts, so the next visit loads the agent UI afresh.
 * @param {Electron.BrowserWindow} parent
 * @param {{ url?: string }} [options] the agent UI's URL; the running agent's by default
 */
const createAgentUiController = (parent, { url = AGENT_SERVER_URL } = {}) => {
  /** @type {Electron.WebContentsView | null} */
  let view = null;

  const createView = () => {
    const created = new WebContentsView({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        partition: AGENT_UI_PARTITION,
      },
    });
    created.setBorderRadius(AGENT_UI_BORDER_RADIUS);
    created.webContents.setWindowOpenHandler(agentPopupHandler(parent));
    guardNavigation(created.webContents, logger, new URL(url).origin);
    created.webContents.on(
      'did-fail-load',
      (_event, errorCode, errorDescription, validatedURL) => {
        logger.electron(
          `Agent UI failed to load (${errorCode}): ${errorDescription} at ${validatedURL}`,
        );
      },
    );
    parent.contentView.addChildView(created);
    created.webContents.loadURL(url);
    return created;
  };

  const close = () => {
    if (!view) return;
    if (!parent.isDestroyed()) parent.contentView.removeChildView(view);
    view.webContents.close();
    view = null;
  };

  /** @param {unknown} value */
  const setBounds = (value) => {
    const bounds = parseAgentUiBounds(value);
    if (bounds === undefined) {
      logger.electron('Ignoring invalid agent UI bounds');
      return;
    }
    if (bounds === null) {
      view?.setVisible(false);
      return;
    }
    if (parent.isDestroyed()) return;
    view = view ?? createView();
    view.setBounds(bounds);
    view.setVisible(true);
  };

  return { setBounds, close };
};

/**
 * Agent UI IPC, accepted only from the main window's own page.
 * @param {Electron.IpcMain} ipcMain
 * @param {Electron.BrowserWindow} mainWindow
 */
const registerAgentUiIpc = (ipcMain, mainWindow) => {
  const agentUi = createAgentUiController(mainWindow);
  const isFromMainWindow = (event) =>
    !mainWindow.isDestroyed() && event.sender === mainWindow.webContents;

  ipcMain.handle('agent-ui-set-bounds', (event, bounds) => {
    if (isFromMainWindow(event)) agentUi.setBounds(bounds);
  });
  ipcMain.handle('agent-ui-close', (event) => {
    if (isFromMainWindow(event)) agentUi.close();
  });
  mainWindow.on('closed', agentUi.close);
};

module.exports = {
  agentPopupHandler,
  createAgentUiController,
  parseAgentUiBounds,
  registerAgentUiIpc,
};
