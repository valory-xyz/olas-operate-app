const { bearerAuthorization } = require('./launchConfig');
const { parseUrl } = require('./url');

/**
 * Only the main window's top frame on Pearl's origin gets the token; a frame inside Pearl's page does not.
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
        parseUrl(details.frame.url)?.origin === pearlOrigin;
      const isMiddleware = parseUrl(details.url)?.origin === middlewareOrigin;

      if (!isMainWindow || !isPearlTopFrame || !isMiddleware) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }

      const otherHeaders = Object.fromEntries(
        Object.entries(details.requestHeaders).filter(
          ([name]) => !/^authorization$/i.test(name),
        ),
      );
      callback({
        requestHeaders: {
          ...otherHeaders,
          Authorization: bearerAuthorization(token),
        },
      });
    },
  );
};

module.exports = { installTokenHeader };
