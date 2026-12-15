const crypto = require('crypto');

const TOKEN_BYTES = 32;

const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

/**
 * One token, so the daemon, the header rule and `/shutdown` cannot disagree.
 * @param {{ stop: (token?: string) => Promise<void>, token?: string }} options
 */
const createLaunchTokenUses = ({ stop, token = createLaunchToken() }) => {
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

module.exports = {
  createLaunchTokenUses,
  sendLaunchConfig,
};
