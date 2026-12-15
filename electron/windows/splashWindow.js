const path = require('path');
const { pathToFileURL } = require('url');

const { BrowserWindow } = require('electron');

const { logger } = require('../logger');
const { guardNavigationToUrl } = require('../utils/navigation');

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
  guardNavigationToUrl(splashWindow.webContents, logger, SPLASH_PAGE_URL);
  splashWindow.loadURL(SPLASH_PAGE_URL);
  return splashWindow;
};

module.exports = { SPLASH_PAGE_URL, createSplashWindow };
