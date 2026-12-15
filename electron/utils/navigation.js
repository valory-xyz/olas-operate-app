const { parseUrl, withoutQuery } = require('./url');

const EXTERNAL_URL_SCHEMES = ['https:', 'http:', 'mailto:'];
const IN_APP_POPUP_SCHEMES = ['https:', 'http:'];

const isAllowedExternalUrl = (url) =>
  EXTERNAL_URL_SCHEMES.includes(parseUrl(url)?.protocol);

const openExternalSafely = (shell, logger, url) => {
  if (!isAllowedExternalUrl(url)) {
    logger.electron(`Blocked opening an external URL: ${withoutQuery(url)}`);
    return;
  }
  shell.openExternal(url).catch((error) => {
    logger.electron(
      `Failed to open external URL ${withoutQuery(url)}: ${error}`,
    );
  });
};

/** Window-open handler: every URL goes to the default browser through the scheme filter. */
const externalLinkHandler =
  (shell, logger) =>
  ({ url }) => {
    openExternalSafely(shell, logger, url);
    return { action: 'deny' };
  };

/** Main frame only: subframe redirects (third-party flows) must go through. */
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
    logger.electron(
      `Blocked navigation away from ${allowedOrigin}: ${withoutQuery(url)}`,
    );
  };
  webContents.on('will-navigate', blockOtherOrigins);
  webContents.on('will-redirect', blockOtherOrigins);
};

/** Popups from third-party frames: in-app but isolated, never with the preload. */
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
  externalLinkHandler,
  guardNavigation,
  isolatedPopupHandler,
};
