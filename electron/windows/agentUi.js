const { WebContentsView, shell } = require('electron');

const { logger } = require('../logger');
const { AGENT_SERVER_URL, AGENT_UI_PARTITION } = require('../constants');
const {
  WEB_URL_SCHEMES,
  externalLinkHandler,
  guardNavigation,
} = require('../utils/navigation');
const { urlForLog } = require('../utils/url');

/** Matches the Profile area's rounded corners. */
const AGENT_UI_BORDER_RADIUS = 8;

const agentUiLinkHandler = externalLinkHandler(shell, logger, WEB_URL_SCHEMES);

/** A crashed agent UI is rebuilt at most this many times in `CRASH_REBUILD_WINDOW_MS`. */
const MAX_CRASH_REBUILDS = 3;
const CRASH_REBUILD_WINDOW_MS = 60_000;

const isNonNegativeNumber = (value) => Number.isFinite(value) && value >= 0;

/** CSS-px `AgentUiBounds` as window DIPs, `null` to hide, or `undefined` when invalid. */
const parseAgentUiBounds = (value, zoomFactor) => {
  if (value === null) return null;
  if (typeof value !== 'object') return undefined;
  const { x, y, width, height } = value;
  if (![x, y, width, height].every(isNonNegativeNumber)) return undefined;
  const toDip = (cssPixels) => Math.round(cssPixels * zoomFactor);
  return {
    x: toDip(x),
    y: toDip(y),
    width: toDip(width),
    height: toDip(height),
  };
};

/** No agent UI needs a browser permission (camera, microphone, ...), so none is granted. */
const denyAllPermissions = (agentUiSession) => {
  agentUiSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  agentUiSession.setPermissionCheckHandler(() => false);
};

/**
 * Closed when the Profile area unmounts, so each visit loads the agent UI afresh.
 * @param {Electron.BrowserWindow} parent
 * @param {{ url?: string, now?: () => number }} [options]
 */
const createAgentUiController = (
  parent,
  { url = AGENT_SERVER_URL, now = Date.now } = {},
) => {
  /** @type {Electron.WebContentsView | null} */
  let view = null;
  /** The bounds the view was last shown at, `null` while hidden or closed. */
  let shownBounds = null;
  /** @type {number[]} */
  let crashRebuilds = [];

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
          `Agent UI failed to load (${errorCode}): ${errorDescription} at ${urlForLog(validatedURL)}`,
        );
      },
    );
    created.webContents.on(
      'render-process-gone',
      (_event, { reason, exitCode }) => {
        logger.electron(
          `Agent UI renderer gone (${reason}, exit code ${exitCode})`,
        );
        if (created !== view) return;
        removeView();
        rebuildAfterCrash();
      },
    );
    parent.contentView.addChildView(created);
    // A failed load is logged by did-fail-load above.
    created.webContents.loadURL(url).catch(() => {});
    return created;
  };

  const removeView = () => {
    if (!view) return;
    if (!parent.isDestroyed()) parent.contentView.removeChildView(view);
    view.webContents.close();
    view = null;
  };

  /** The renderer sends no bounds while the area keeps its size, so rebuild here. */
  const rebuildAfterCrash = () => {
    if (!shownBounds || parent.isDestroyed()) return;
    const at = now();
    crashRebuilds = crashRebuilds.filter(
      (rebuiltAt) => at - rebuiltAt < CRASH_REBUILD_WINDOW_MS,
    );
    if (crashRebuilds.length >= MAX_CRASH_REBUILDS) {
      logger.electron(
        `Agent UI crashed ${MAX_CRASH_REBUILDS} times in a minute; not rebuilding it until the Profile area is shown again`,
      );
      return;
    }
    crashRebuilds.push(at);
    view = createView();
    view.setBounds(shownBounds);
    view.setVisible(true);
  };

  const close = () => {
    shownBounds = null;
    removeView();
  };

  /** @param {unknown} value */
  const setBounds = (value) => {
    if (parent.isDestroyed()) return;
    const bounds = parseAgentUiBounds(
      value,
      parent.webContents.getZoomFactor(),
    );
    if (bounds === undefined) {
      logger.electron('Ignoring invalid agent UI bounds');
      return;
    }
    if (bounds === null) {
      shownBounds = null;
      view?.setVisible(false);
      return;
    }
    shownBounds = bounds;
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
  const handleFromMainWindow = (channel, handler) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) {
        logger.electron(`Ignoring ${channel} from a page other than Pearl's`);
        return;
      }
      handler(...args);
    });

  handleFromMainWindow('agent-ui-set-bounds', agentUi.setBounds);
  handleFromMainWindow('agent-ui-close', agentUi.close);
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
