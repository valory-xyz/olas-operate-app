const { shell } = require('electron');

const { logger } = require('../logger');
const { guardNavigation, openExternalSafely } = require('../utils/navigation');
const { installTokenHeader } = require('../utils/tokenHeader');

/**
 * The main window's page: the only one whose middleware requests carry the
 * token. It stays on Pearl's origin and opens outside links in the browser.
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

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(shell, logger, url);
    return { action: 'deny' };
  });

  guardNavigation(mainWindow.webContents, logger, pearlOrigin);
};

module.exports = { secureMainWindow };
