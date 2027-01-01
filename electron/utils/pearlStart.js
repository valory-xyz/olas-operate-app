const { createStart } = require('./start');

/**
 * Pearl's start, tied to its windows, tray icon and middleware.
 * @param {{
 *   getSplashWindow: () => Electron.BrowserWindow | null,
 *   getActiveWindow: () => Electron.BrowserWindow | null,
 *   closeMainWindow: () => void,
 *   createTray: () => void,
 *   stopDaemon: () => Promise<void>,
 *   logger: { electron: (message: string) => void },
 * }} options
 */
const createPearlStart = ({
  getSplashWindow,
  getActiveWindow,
  closeMainWindow,
  createTray,
  stopDaemon,
  logger,
}) => {
  const start = createStart({
    showFailure: (failure) => {
      const splash = getSplashWindow();
      splash?.webContents.send('start-failure', failure);
      splash?.show();
    },
    cleanUpSteps: { closeMainWindow, createTray, stopDaemon },
    logger,
  });
  return {
    ...start,
    /** Fails the start when a middleware that already serves stops before Pearl has loaded. */
    watchDaemon: (daemon) => {
      daemon.once('exit', () =>
        start.fail(new Error('The middleware stopped before Pearl had loaded')),
      );
    },
    /** For when the user opens Pearl while it already runs. */
    showActiveWindow: () => {
      const window = getActiveWindow();
      if (window?.isMinimized()) window.restore();
      else window?.show();
    },
  };
};

module.exports = { createPearlStart };
