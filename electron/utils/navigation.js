const { POPUP_PARTITIONS } = require('../constants');
const { parseUrl, urlForLog } = require('./url');

const WEB_URL_SCHEMES = ['https:', 'http:'];
const EXTERNAL_URL_SCHEMES = [...WEB_URL_SCHEMES, 'mailto:'];

const isAllowedExternalUrl = (url, schemes = EXTERNAL_URL_SCHEMES) =>
  schemes.includes(parseUrl(url)?.protocol);

const openExternalSafely = (
  shell,
  logger,
  url,
  schemes = EXTERNAL_URL_SCHEMES,
) => {
  if (!isAllowedExternalUrl(url, schemes)) {
    logger.electron(`Blocked opening an external URL: ${urlForLog(url)}`);
    return;
  }
  shell.openExternal(url).catch((error) => {
    logger.electron(`Failed to open external URL ${urlForLog(url)}: ${error}`);
  });
};

/** Window-open handler: every URL goes to the default browser through the scheme filter. */
const externalLinkHandler =
  (shell, logger, schemes = EXTERNAL_URL_SCHEMES) =>
  ({ url }) => {
    openExternalSafely(shell, logger, url, schemes);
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
      `Blocked navigation away from ${allowedOrigin}: ${urlForLog(url)}`,
    );
  };
  webContents.on('will-navigate', blockOtherOrigins);
  webContents.on('will-redirect', blockOtherOrigins);
};

/** Popups from third-party frames: in-app but isolated, never with the preload. */
const isolatedPopupHandler = (shell, logger, partition) => {
  if (!Object.values(POPUP_PARTITIONS).includes(partition)) {
    throw new Error(`Not a popup partition: ${partition}`);
  }
  return ({ url }) => {
    if (!isAllowedExternalUrl(url, WEB_URL_SCHEMES)) {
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
};

module.exports = {
  WEB_URL_SCHEMES,
  isAllowedExternalUrl,
  openExternalSafely,
  externalLinkHandler,
  guardNavigation,
  isolatedPopupHandler,
};
