const { BrowserWindow } = require('electron');

const { logger } = require('../logger');

const broadcast = (channel) => {
  BrowserWindow.getAllWindows().forEach((win) => {
    logger.electron(`${channel} to ${win.id}`);
    win.webContents.send(channel);
  });
};

module.exports = { broadcast };
