const { WebContentsView, shell } = require('electron');

const { logger } = require('../logger');
const { AGENT_SERVER_URL, AGENT_UI_PARTITION } = require('../constants');
const { guardNavigation, openExternalSafely } = require('../utils/navigation');
const { parseUrl } = require('../utils/url');

/** Matches the Profile area's rounded corners. */
const AGENT_UI_BORDER_RADIUS = 8;

const AGENT_UI_LINK_SCHEMES = ['https:', 'http:'];

/** Agent UI links open in the default browser (http/https only); nothing opens in-app. */
const agentUiLinkHandler = ({ url }) => {
  if (AGENT_UI_LINK_SCHEMES.includes(parseUrl(url)?.protocol)) {
    openExternalSafely(shell, logger, url);
  } else {
    logger.electron(`Blocked opening an agent UI link: ${url}`);
  }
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
 * Closed when the Profile area unmounts, so each visit loads the agent UI afresh.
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
    created.webContents.setWindowOpenHandler(agentUiLinkHandler);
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
    // A failed load is logged by did-fail-load above.
    created.webContents.loadURL(url).catch(() => {});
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
  // A reload or crash of the main page skips its unmount, so close here too.
  mainWindow.webContents.on(
    'did-start-navigation',
    (event, _url, legacyIsInPlace, legacyIsMainFrame) => {
      const isMainFrame = event.isMainFrame ?? legacyIsMainFrame;
      const isSameDocument = event.isSameDocument ?? legacyIsInPlace;
      if (isMainFrame && !isSameDocument) agentUi.close();
    },
  );
  mainWindow.webContents.on('render-process-gone', agentUi.close);
};

module.exports = {
  agentUiLinkHandler,
  createAgentUiController,
  parseAgentUiBounds,
  registerAgentUiIpc,
};
