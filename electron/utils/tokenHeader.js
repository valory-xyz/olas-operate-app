/**
 * Adds `Authorization: Bearer <token>` to requests for the middleware origin,
 * only when they come from the main window's own webContents.
 * @param {Electron.Session} targetSession
 * @param {{ middlewareOrigin: string, token: string, getMainWebContentsId: () => number | undefined }} options
 */
const installTokenHeader = (
  targetSession,
  { middlewareOrigin, token, getMainWebContentsId },
) => {
  targetSession.webRequest.onBeforeSendHeaders(
    { urls: [`${middlewareOrigin}/*`] },
    (details, callback) => {
      const isMainWindow =
        details.webContentsId !== undefined &&
        details.webContentsId === getMainWebContentsId();
      const isMiddleware = new URL(details.url).origin === middlewareOrigin;

      if (!isMainWindow || !isMiddleware) {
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
