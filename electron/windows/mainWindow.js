const { shell } = require('electron');

const { logger } = require('../logger');
const {
  externalLinkHandler,
  guardNavigation,
} = require('../utils/navigation');
const { installTokenHeader } = require('../utils/tokenHeader');

/**
 * The only page whose middleware requests carry the token.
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

module.exports = { secureMainWindow };
