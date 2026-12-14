const { parseUrl } = require('./url');

const EXTERNAL_URL_SCHEMES = ['https:', 'http:', 'mailto:'];
const IN_APP_POPUP_SCHEMES = ['https:', 'http:'];

const isAllowedExternalUrl = (url) =>
  EXTERNAL_URL_SCHEMES.includes(parseUrl(url)?.protocol);

const openExternalSafely = (shell, logger, url) => {
  if (!isAllowedExternalUrl(url)) {
    logger.electron(`Blocked opening an external URL: ${url}`);
    return;
  }
  shell.openExternal(url).catch((error) => {
    logger.electron(`Failed to open external URL ${url}: ${error}`);
  });
};

/**
 * Only main-frame navigations are guarded: `will-redirect` also fires for
 * subframes (Transak, Web3Auth, the agent UI), whose redirects must go through.
 */
const guardNavigation = (webContents, logger, allowedOrigin) => {
  const blockOtherOrigins = (
    event,
    legacyUrl,
    _isInPlace,
    legacyIsMainFrame,
  ) => {
    const isMainFrame = event.isMainFrame ?? legacyIsMainFrame;
    if (isMainFrame === false) return;

    const url = event.url ?? legacyUrl;
    if (parseUrl(url)?.origin === allowedOrigin) return;
    event.preventDefault();
    logger.electron(`Blocked navigation away from ${allowedOrigin}: ${url}`);
  };
  webContents.on('will-navigate', blockOtherOrigins);
  webContents.on('will-redirect', blockOtherOrigins);
};

/**
 * Window-open handler for windows hosting third-party frames: http(s) popups
 * open in-app without the preload and in `partition`; anything else goes to
 * the default browser through the scheme filter.
 */
const isolatedPopupHandler =
  (shell, logger, partition) =>
  ({ url }) => {
    if (!IN_APP_POPUP_SCHEMES.includes(parseUrl(url)?.protocol)) {
      openExternalSafely(shell, logger, url);
      return { action: 'deny' };
    }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          partition,
        },
      },
    };
  };

module.exports = {
  isAllowedExternalUrl,
  openExternalSafely,
  guardNavigation,
  isolatedPopupHandler,
};
