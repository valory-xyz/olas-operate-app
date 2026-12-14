const EXTERNAL_URL_SCHEMES = ['https:', 'http:', 'mailto:'];

const parseUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const isAllowedExternalUrl = (url) =>
  EXTERNAL_URL_SCHEMES.includes(parseUrl(url)?.protocol);

const openExternalSafely = (shell, logger, url) => {
  if (!isAllowedExternalUrl(url)) {
    logger.electron(`Blocked opening an external URL: ${url}`);
    return;
  }
  shell.openExternal(url);
};

const guardNavigation = (webContents, logger, allowedOrigin) => {
  const blockOtherOrigins = (event, url) => {
    if (parseUrl(url)?.origin === allowedOrigin) return;
    event.preventDefault();
    logger.electron(`Blocked navigation away from ${allowedOrigin}: ${url}`);
  };
  webContents.on('will-navigate', blockOtherOrigins);
  webContents.on('will-redirect', blockOtherOrigins);
};

module.exports = { isAllowedExternalUrl, openExternalSafely, guardNavigation };
