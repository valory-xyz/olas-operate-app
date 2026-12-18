const crypto = require('crypto');

const TOKEN_BYTES = 32;

/** The `Authorization` value the daemon accepts for `token`. */
const bearerAuthorization = (token) => `Bearer ${token}`;

const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

/**
 * One token, so the daemon, the header rule and `/shutdown` cannot disagree.
 * The token is handed to `holdForLogExports` at once, so log exports redact it from the start.
 * @param {{ stop: (token?: string) => Promise<void>, holdForLogExports: (token: string) => void, token?: string }} options
 */
const createLaunchTokenUses = ({
  stop,
  holdForLogExports,
  token = createLaunchToken(),
}) => {
  if (typeof holdForLogExports !== 'function') {
    throw new TypeError('createLaunchTokenUses needs holdForLogExports');
  }
  holdForLogExports(token);
  let ownDaemonServing = false;
  return {
    /** What one daemon is launched with: `markServing` is called once it serves. */
    daemonLaunch: (allowedOrigin) => ({
      config: { token, allowed_origin: allowedOrigin },
      markServing: () => {
        ownDaemonServing = true;
      },
    }),
    mainWindow: ({ pearlOrigin, middlewareOrigin }) => ({
      pearlOrigin,
      middlewareOrigin,
      token,
    }),
    /** Once this launch's daemon is stopped, `stopOwn` sends no token. */
    forgetOwnDaemon: () => {
      ownDaemonServing = false;
    },
    stopLeftover: () => stop(),
    stopOwn: () => (ownDaemonServing ? stop(token) : stop()),
  };
};

/** A daemon that closed stdin before reading its launch config fails through `onFailure`. */
const sendLaunchConfig = (daemon, launchConfig, logger, onFailure) => {
  daemon.stdin.on('error', (error) => {
    const message = `Could not send the launch config (${error.code})`;
    logger.electron(message);
    onFailure(new Error(message));
  });
  daemon.stdin.write(`${JSON.stringify(launchConfig)}\n`);
  daemon.stdin.end();
};

/**
 * Resolves to whether the middleware answers a request without the launch token with 401.
 * Logs and resolves false otherwise; never rejects.
 * @param {{ backendUrl: string, requestStatus: (url: string) => Promise<number>, logger: { electron: (message: string) => void } }} deps
 */
const checkTokenRequired = async ({ backendUrl, requestStatus, logger }) => {
  try {
    const status = await requestStatus(`${backendUrl}/api`);
    if (status === 401) return true;
    logger.electron(
      `ERROR: the middleware does not require the launch token (GET /api without it answered ${status})`,
    );
  } catch (error) {
    logger.electron(
      `ERROR: could not check that the middleware requires the launch token (${error?.code ?? error?.message})`,
    );
  }
  return false;
};

module.exports = {
  bearerAuthorization,
  checkTokenRequired,
  createLaunchTokenUses,
  sendLaunchConfig,
};
