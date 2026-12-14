const { contextBridge, ipcRenderer } = require('electron/renderer');

/** IPC methods for transak window */
const onRampWindow = {
  show: (amountToPay, networkName, cryptoCurrencyCode, walletAddress) =>
    ipcRenderer.invoke(
      'onramp-window-show',
      amountToPay,
      networkName,
      cryptoCurrencyCode,
      walletAddress,
    ),
  close: () => ipcRenderer.invoke('onramp-window-close'),
  transactionSuccess: () => ipcRenderer.invoke('onramp-transaction-success'),
  transactionFailure: () => ipcRenderer.invoke('onramp-transaction-failure'),
};

/** IPC methods for web3auth window */
const web3AuthWindow = {
  show: () => ipcRenderer.invoke('web3auth-window-show'),
  close: () => ipcRenderer.invoke('web3auth-window-close'),
  authSuccess: (address) =>
    ipcRenderer.invoke('web3auth-address-received', address),
};

/** IPC methods for web3auth swap owner window */
const web3AuthSwapOwnerWindow = {
  show: (params) =>
    ipcRenderer.invoke('web3auth-swap-owner-window-show', params),
  close: () => ipcRenderer.invoke('web3auth-swap-owner-window-close'),
  swapSuccess: (result) =>
    ipcRenderer.invoke('web3auth-swap-owner-success', result),
  swapFailure: (result) =>
    ipcRenderer.invoke('web3auth-swap-owner-failure', result),
};

/** IPC methods for terms window */
const termsAndConditionsWindow = {
  show: (hash) => ipcRenderer.invoke('terms-window-show', hash),
};

/** The agent UI view over the Profile area; see `electron/windows/agentUi.js`. */
const agentUi = {
  setBounds: (bounds) => ipcRenderer.invoke('agent-ui-set-bounds', bounds),
  close: () => ipcRenderer.invoke('agent-ui-close'),
};

/** IPC methods for OS wake-lock — keeps the device awake during auto-run. */
const wakeLock = {
  start: () => ipcRenderer.invoke('wake-lock-start'),
  stop: () => ipcRenderer.invoke('wake-lock-stop'),
};

/** IPC methods for the Connect agent's local server; see `connect-start-session` in main.js. */
const connect = {
  startSession: () => ipcRenderer.invoke('connect-start-session'),
  getSettings: () => ipcRenderer.invoke('connect-get-settings'),
};

/** IPC bridge for OTA updates (distinct from the electron-updater instance in electron/update.js) */
const autoUpdater = {
  checkForUpdates: () => ipcRenderer.invoke('update-check'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  cancelDownload: () => ipcRenderer.invoke('update-cancel'),
  quitAndInstall: () => ipcRenderer.invoke('update-quit-and-install'),
  onUpdateAvailable: (cb) => {
    const handler = (_event, info) => cb(info);
    ipcRenderer.on('update-available', handler);
    return () => ipcRenderer.removeListener('update-available', handler);
  },
  onDownloadProgress: (cb) => {
    const handler = (_event, progress) => cb(progress);
    ipcRenderer.on('update-download-progress', handler);
    return () =>
      ipcRenderer.removeListener('update-download-progress', handler);
  },
  onUpdateDownloaded: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('update-downloaded', handler);
    return () => ipcRenderer.removeListener('update-downloaded', handler);
  },
  onUpdateError: (cb) => {
    const handler = (_event, err) => cb(err);
    ipcRenderer.on('update-error', handler);
    return () => ipcRenderer.removeListener('update-error', handler);
  },
  onUpdateNotAvailable: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('update-not-available', handler);
    return () => ipcRenderer.removeListener('update-not-available', handler);
  },
};

contextBridge.exposeInMainWorld('electronAPI', {
  setIsAppLoaded: (isAppLoaded) =>
    ipcRenderer.send('is-app-loaded', isAppLoaded),
  closeApp: () => ipcRenderer.send('close-app'),
  minimizeApp: () => ipcRenderer.send('minimize-app'),
  setTrayIcon: (status) => ipcRenderer.send('tray', status),
  ipcRenderer: {
    send: (channel, data) => ipcRenderer.send(channel, data),
    on: (channel, func) => {
      const handler = (event, ...args) => func(...args);
      ipcRenderer.on(channel, handler);
      return () => ipcRenderer.removeListener(channel, handler);
    },
    invoke: (channel, data) => ipcRenderer.invoke(channel, data),
    removeListener: (channel, func) =>
      ipcRenderer.removeListener(channel, func),
  },
  store: {
    store: () => ipcRenderer.invoke('store'),
    get: (key) => ipcRenderer.invoke('store-get', key),
    set: (key, value) => ipcRenderer.invoke('store-set', key, value),
    delete: (key) => ipcRenderer.invoke('store-delete', key),
    clear: () => ipcRenderer.invoke('store-clear'),
  },
  showNotification: (title, description) =>
    ipcRenderer.send('show-notification', title, description),
  saveLogs: (data) => ipcRenderer.invoke('save-logs', data),
  saveLogsForSupport: (data) =>
    ipcRenderer.invoke('save-logs-for-support', data),
  cleanupSupportLogs: () => ipcRenderer.invoke('cleanup-support-logs'),
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  openPath: (filePath) => ipcRenderer.send('open-path', filePath),
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  getOsInfo: () => ipcRenderer.invoke('os-info'),
  onRampWindow,
  web3AuthWindow,
  web3AuthSwapOwnerWindow,
  termsAndConditionsWindow,
  agentUi,
  wakeLock,
  connect,
  logEvent: (message) => ipcRenderer.invoke('log-event', message),
  nextLogError: (error, errorInfo) =>
    ipcRenderer.invoke('next-log-error', error, errorInfo),
  autoUpdater,
});
