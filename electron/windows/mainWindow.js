const { shell } = require('electron');

const { logger } = require('../logger');
const {
  externalLinkHandler,
  guardNavigation,
} = require('../utils/navigation');
const { installTokenHeader } = require('../utils/tokenHeader');

/**
 * @param {Electron.BrowserWindow} mainWindow
 * @param {{ pearlOrigin: string, middlewareOrigin: string, token: string }} options
 */
const secureMainWindow = (
  mainWindow,
  { pearlOrigin, middlewareOrigin, token },
) => {
  installTokenHeader(mainWindow.webContents.session, {
    middlewareOrigin,
    pearlOrigin,
    token,
    getMainWebContentsId: () =>
      mainWindow.isDestroyed() ? undefined : mainWindow.webContents.id,
  });

  mainWindow.webContents.setWindowOpenHandler(
    externalLinkHandler(shell, logger),
  );

  guardNavigation(mainWindow.webContents, logger, pearlOrigin);
};

/**
 * For when the user opens Pearl while it already runs.
 * @param {Electron.BrowserWindow | null} window
 */
const showWindow = (window) => {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  else window.show();
};

/**
 * For when the user closes the main window: without a tray icon, a hidden Pearl could not be quit.
 * @param {Electron.BrowserWindow} window
 * @param {{ hasTray: boolean, quit: () => void }} options
 */
const hideOrQuit = (window, { hasTray, quit }) =>
  hasTray ? window.hide() : quit();

module.exports = { hideOrQuit, secureMainWindow, showWindow };
