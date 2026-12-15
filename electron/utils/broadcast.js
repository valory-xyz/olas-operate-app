const { BrowserWindow } = require('electron');

const { logger } = require('../logger');

/** Sends `channel` to every window, the main one included. */
const broadcast = (channel) => {
  BrowserWindow.getAllWindows().forEach((win) => {
    logger.electron(`${channel} to ${win.id}`);
    win.webContents.send(channel);
  });
};

module.exports = { broadcast };
