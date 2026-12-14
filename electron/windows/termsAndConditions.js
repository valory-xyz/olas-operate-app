const { BrowserWindow, shell } = require('electron');
const path = require('path');

const { logger } = require('../logger');
const { POPUP_PARTITIONS } = require('../constants');
const { guardNavigation, openExternalSafely } = require('../utils/navigation');

const TERMS_ORIGIN = 'https://olas.network';

/** @type {Electron.BrowserWindow | null} */
let termsAndConditionsWindow = null;
const getTermsAndConditionsWindow = () => termsAndConditionsWindow;

/**
 * Create the terms window for displaying terms iframe
 */
/** @type {()=>Promise<BrowserWindow|undefined>} */
const createTermsAndConditionsWindow = async (hash) => {
  if (
    !getTermsAndConditionsWindow() ||
    getTermsAndConditionsWindow().isDestroyed
  ) {
    termsAndConditionsWindow = new BrowserWindow({
      title: 'Terms & Conditions',
      resizable: false,
      draggable: true,
      frame: true,
      fullscreenable: false,
      maximizable: false,
      closable: true,
      width: 800,
      height: 700,
      webPreferences: { partition: POPUP_PARTITIONS.TERMS },
    });

    termsAndConditionsWindow.webContents.setWindowOpenHandler(({ url }) => {
      // outside links go to the default browser through the scheme filter
      openExternalSafely(shell, logger, url);
      return { action: 'deny' };
    });
    guardNavigation(termsAndConditionsWindow.webContents, logger, TERMS_ORIGIN);

    const termsUrl = `${TERMS_ORIGIN}/pearl-terms?hideLayout=true${hash ? `#${hash}` : ''}`;
    logger.electron(`Terms URL: ${termsUrl}`);
    termsAndConditionsWindow.loadURL(termsUrl).then(() => {
      logger.electron(
        `Open Terms And Conditions window: ${termsAndConditionsWindow.url}`,
      );
    });
  } else {
    logger.electron('Terms window already exists');
  }

  termsAndConditionsWindow.on('close', function (event) {
    event.preventDefault();
    termsAndConditionsWindow?.destroy();
  });

  return termsAndConditionsWindow;
};

const handleTermsAndConditionsWindowShow = (hash) => {
  logger.electron('terms-window-show');
  if (
    !getTermsAndConditionsWindow() ||
    getTermsAndConditionsWindow().isDestroyed()
  ) {
    createTermsAndConditionsWindow(hash)?.then((window) => window.show());
  } else {
    getTermsAndConditionsWindow()?.show();
  }
};

module.exports = {
  handleTermsAndConditionsWindowShow,
};
