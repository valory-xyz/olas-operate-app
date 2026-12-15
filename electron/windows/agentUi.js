const { WebContentsView, shell } = require('electron');

const { logger } = require('../logger');
const { AGENT_SERVER_URL, AGENT_UI_PARTITION } = require('../constants');
const { guardNavigation, openExternalSafely } = require('../utils/navigation');
const { parseUrl, withoutQuery } = require('../utils/url');

/** Matches the Profile area's rounded corners. */
const AGENT_UI_BORDER_RADIUS = 8;

const AGENT_UI_LINK_SCHEMES = ['https:', 'http:'];

/** Agent UI links open in the default browser (http/https only); nothing opens in-app. */
const agentUiLinkHandler = ({ url }) => {
  if (AGENT_UI_LINK_SCHEMES.includes(parseUrl(url)?.protocol)) {
    openExternalSafely(shell, logger, url);
  } else {
    logger.electron(`Blocked opening an agent UI link: ${withoutQuery(url)}`);
  }
  return { action: 'deny' };
};

const isNonNegativeNumber = (value) => Number.isFinite(value) && value >= 0;

/**
 * The renderer's `AgentUiBounds` (CSS pixels) as window DIPs at `zoomFactor`,
 * rounded: a rectangle, or `null` to hide the view. Anything else is `undefined`.
 */
const parseAgentUiBounds = (value, zoomFactor = 1) => {
  if (value === null) return null;
  if (typeof value !== 'object') return undefined;
  const { x, y, width, height } = value;
  if (![x, y, width, height].every(isNonNegativeNumber)) return undefined;
  const toDip = (cssPixels) => Math.round(cssPixels * zoomFactor);
  return { x: toDip(x), y: toDip(y), width: toDip(width), height: toDip(height) };
};

/** No agent UI needs a browser permission (camera, microphone, ...), so none is granted. */
const denyAllPermissions = (agentUiSession) => {
  agentUiSession.setPermissionRequestHandler((_webContents, _permission, callback) =>
    callback(false),
  );
  agentUiSession.setPermissionCheckHandler(() => false);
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
    denyAllPermissions(created.webContents.session);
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
    if (parent.isDestroyed()) return;
    const bounds = parseAgentUiBounds(value, parent.webContents.getZoomFactor());
    if (bounds === undefined) {
      logger.electron('Ignoring invalid agent UI bounds');
      return;
    }
    if (bounds === null) {
      view?.setVisible(false);
      return;
    }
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
  const isFromMainWindow = (event, channel) => {
    if (!mainWindow.isDestroyed() && event.sender === mainWindow.webContents) {
      return true;
    }
    logger.electron(`Ignoring ${channel} from a page other than Pearl's`);
    return false;
  };

  ipcMain.handle('agent-ui-set-bounds', (event, bounds) => {
    if (isFromMainWindow(event, 'agent-ui-set-bounds')) {
      agentUi.setBounds(bounds);
    }
  });
  ipcMain.handle('agent-ui-close', (event) => {
    if (isFromMainWindow(event, 'agent-ui-close')) agentUi.close();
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
