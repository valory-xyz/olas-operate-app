const { BrowserWindow, shell, systemPreferences } = require('electron');
const path = require('path');

const { logger } = require('../logger');
const { isMac, POPUP_PARTITIONS } = require('../constants');
const {
  externalLinkHandler,
  guardNavigation,
} = require('../utils/navigation');

/** @type {Electron.BrowserWindow | null} */
let onRampWindow = null;
const isOnRampWindowOpen = () => !!onRampWindow && !onRampWindow.isDestroyed();

/** The on-ramp page's query, from the inputs given. */
const buildOnRampQuery = ({
  amountToPay,
  networkName,
  cryptoCurrencyCode,
  walletAddress,
}) => {
  const query = new URLSearchParams();
  if (amountToPay) query.append('amount', amountToPay.toString());
  if (networkName) query.append('networkName', networkName);
  if (cryptoCurrencyCode) query.append('cryptoCurrencyCode', cryptoCurrencyCode);
  if (walletAddress) query.append('walletAddress', walletAddress);
  return query;
};

/** Camera access for the KYC step. */
const askForCameraAccess = async () => {
  if (!isMac) return;
  try {
    const granted = await systemPreferences.askForMediaAccess('camera');
    logger.electron(`macOS camera permission granted: ${granted}`);
  } catch (e) {
    logger.electron(`Error requesting macOS camera permission: ${e}`);
  }
};

/**
 * Create the on-ramping window for displaying transak iframe
 * @param {string} baseUrl Pearl's origin
 * @param {{ width: number, height: number }} size
 */
const createOnRampWindow = async (baseUrl, size, inputs) => {
  onRampWindow = new BrowserWindow({
    title: 'Buy Crypto on Transak',
    resizable: false,
    draggable: true,
    frame: false,
    transparent: true,
    fullscreenable: false,
    maximizable: false,
    closable: false,
    width: size.width,
    height: size.height,
    media: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload.js'),
      partition: POPUP_PARTITIONS.ONRAMP,
    },
  });

  onRampWindow.webContents.setWindowOpenHandler(
    externalLinkHandler(shell, logger),
  );
  guardNavigation(onRampWindow.webContents, logger, new URL(baseUrl).origin);

  const onRampPage = `${baseUrl}/onramp`;
  const onRampUrl = `${onRampPage}?${buildOnRampQuery(inputs).toString()}`;
  logger.electron(`OnRamp URL: ${onRampUrl}`);

  await askForCameraAccess();

  const window = onRampWindow;
  window
    .loadURL(onRampUrl)
    .then(() => logger.electron(`onRampWindow: ${onRampPage}`))
    .catch((error) =>
      logger.electron(`onRampWindow failed to load ${onRampPage}: ${error}`),
    );

  window.on('close', (event) => {
    event.preventDefault();
    window.destroy();
  });

  return window;
};

/** Tells every window, the main one included, about the on-ramp. */
const broadcast = (channel) => {
  BrowserWindow.getAllWindows().forEach((win) => {
    logger.electron(`${channel} to ${win.id}`);
    win.webContents.send(channel);
  });
};

/**
 * On-ramp window IPC.
 * @param {Electron.IpcMain} ipcMain
 * @param {{ getBaseUrl: () => string, getSize: () => { width: number, height: number } }} options
 */
const registerOnRampIpc = (ipcMain, { getBaseUrl, getSize }) => {
  ipcMain.handle(
    'onramp-window-show',
    (_event, amountToPay, networkName, cryptoCurrencyCode, walletAddress) => {
      logger.electron('onramp-window-show');

      if (isOnRampWindowOpen()) {
        onRampWindow.show();
        return;
      }
      return createOnRampWindow(getBaseUrl(), getSize(), {
        amountToPay,
        networkName,
        cryptoCurrencyCode,
        walletAddress,
      }).then((window) => window.show());
    },
  );

  ipcMain.handle('onramp-window-close', () => {
    logger.electron('onramp-window-close');

    if (!isOnRampWindowOpen()) return;

    onRampWindow.destroy();
    broadcast('onramp-window-did-close');
  });

  ipcMain.handle('onramp-transaction-success', () => {
    logger.electron('onramp-transaction-success');
    broadcast('onramp-transaction-success');
  });

  ipcMain.handle('onramp-transaction-failure', () => {
    logger.electron('onramp-transaction-failure');
    broadcast('onramp-transaction-failure');
  });
};

module.exports = { registerOnRampIpc };
