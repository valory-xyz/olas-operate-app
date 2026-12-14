const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

/**
 * Only Pearl's own page gets the token: the main window's top frame on Pearl's
 * origin. Subframes such as the agent UI share that webContents, so the frame is checked too.
 * @param {Electron.Session} targetSession
 * @param {{ middlewareOrigin: string, pearlOrigin: string, token: string, getMainWebContentsId: () => number | undefined }} options
 */
const installTokenHeader = (
  targetSession,
  { middlewareOrigin, pearlOrigin, token, getMainWebContentsId },
) => {
  targetSession.webRequest.onBeforeSendHeaders(
    { urls: [`${middlewareOrigin}/*`] },
    (details, callback) => {
      const mainWebContentsId = getMainWebContentsId();
      const isMainWindow =
        mainWebContentsId !== undefined &&
        details.webContentsId === mainWebContentsId;
      const isPearlTopFrame =
        !!details.frame &&
        !details.frame.parent &&
        originOf(details.frame.url) === pearlOrigin;
      const isMiddleware = originOf(details.url) === middlewareOrigin;

      if (!isMainWindow || !isPearlTopFrame || !isMiddleware) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }

      callback({
        requestHeaders: {
          ...details.requestHeaders,
          Authorization: `Bearer ${token}`,
        },
      });
    },
  );
};

module.exports = { installTokenHeader };
