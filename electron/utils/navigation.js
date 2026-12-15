const { POPUP_PARTITIONS } = require('../constants');
const { parseUrl, urlForLog } = require('./url');

const WEB_URL_SCHEMES = ['https:', 'http:'];
const SIGN_IN_POPUP_SCHEMES = ['https:'];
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
const guardMainFrame = (webContents, logger, isAllowed, describeBlock) => {
  const blockDisallowed = (event, legacyUrl, _isInPlace, legacyIsMainFrame) => {
    const isMainFrame = event.isMainFrame ?? legacyIsMainFrame;
    if (isMainFrame === false) return;

    const url = event.url ?? legacyUrl;
    const parsed = parseUrl(url);
    if (parsed && isAllowed(parsed)) return;
    event.preventDefault();
    logger.electron(`${describeBlock}: ${urlForLog(url)}`);
  };
  webContents.on('will-navigate', blockDisallowed);
  webContents.on('will-redirect', blockDisallowed);
};

const guardNavigation = (webContents, logger, allowedOrigin) =>
  guardMainFrame(
    webContents,
    logger,
    (url) => url.origin === allowedOrigin,
    `Blocked navigation away from ${allowedOrigin}`,
  );

/** A file: page has an opaque origin, so its window is held to that one URL. */
const guardNavigationToUrl = (webContents, logger, allowedUrl) => {
  const allowedHref = parseUrl(allowedUrl)?.href;
  guardMainFrame(
    webContents,
    logger,
    (url) => url.href === allowedHref,
    "Blocked navigation away from the window's page",
  );
};

/** Popups from third-party sign-in frames: in-app over https, isolated, never with the preload. */
const isolatedPopupHandler = (shell, logger, partition) => {
  if (!Object.values(POPUP_PARTITIONS).includes(partition)) {
    throw new Error(`Not a popup partition: ${partition}`);
  }
  return ({ url }) => {
    if (!isAllowedExternalUrl(url, SIGN_IN_POPUP_SCHEMES)) {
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

/** Guards popups by scheme, not origin: sign-in flows cross providers' origins. */
const isolatePopups = (webContents, shell, logger, partition) => {
  webContents.setWindowOpenHandler(
    isolatedPopupHandler(shell, logger, partition),
  );
  webContents.on('did-create-window', (child) => {
    guardMainFrame(
      child.webContents,
      logger,
      (url) => SIGN_IN_POPUP_SCHEMES.includes(url.protocol),
      'Blocked a sign-in popup navigation',
    );
    isolatePopups(child.webContents, shell, logger, partition);
  });
};

module.exports = {
  WEB_URL_SCHEMES,
  isAllowedExternalUrl,
  openExternalSafely,
  externalLinkHandler,
  guardNavigation,
  guardNavigationToUrl,
  isolatedPopupHandler,
  isolatePopups,
};
