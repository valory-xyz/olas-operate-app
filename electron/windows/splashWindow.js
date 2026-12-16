const path = require('path');
const { pathToFileURL } = require('url');

const { BrowserWindow, shell } = require('electron');

const { logger } = require('../logger');
const {
  externalLinkHandler,
  guardNavigationToUrl,
} = require('../utils/navigation');

const SPLASH_PAGE_URL = pathToFileURL(
  path.join(__dirname, '..', 'resources', 'app-loading.html'),
).href;

/**
 * @param {{ width: number, height: number, icon: Electron.NativeImage }} options
 * @returns {Electron.BrowserWindow}
 */
const createSplashWindow = ({ width, height, icon }) => {
  const splashWindow = new BrowserWindow({
    width,
    icon,
    height,
    resizable: false,
    show: true,
    title: 'Pearl',
    frame: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, '..', 'preload-splash.js'),
    },
  });
  splashWindow.webContents.setWindowOpenHandler(
    externalLinkHandler(shell, logger),
  );
  guardNavigationToUrl(splashWindow.webContents, logger, SPLASH_PAGE_URL);
  splashWindow
    .loadURL(SPLASH_PAGE_URL)
    .catch((error) =>
      logger.electron(`splashWindow failed to load its page: ${error}`),
    );
  return splashWindow;
};

module.exports = { SPLASH_PAGE_URL, createSplashWindow };
