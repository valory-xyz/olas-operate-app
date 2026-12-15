const crypto = require('crypto');

const TOKEN_BYTES = 32;

const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

const buildLaunchConfig = (token, allowedOrigin) => ({
  token,
  allowed_origin: allowedOrigin,
});

/**
 * One token, so the daemon, the header rule and `/shutdown` cannot disagree;
 * `/shutdown` carries it only once a daemon was handed this launch's config.
 * @param {{ stop: (token?: string) => Promise<void>, token?: string }} options
 */
const createLaunchTokenUses = ({ stop, token = createLaunchToken() }) => {
  let handedToDaemon = false;
  return {
    launchConfig: (allowedOrigin) => {
      handedToDaemon = true;
      return buildLaunchConfig(token, allowedOrigin);
    },
    mainWindow: ({ pearlOrigin, middlewareOrigin }) => ({
      pearlOrigin,
      middlewareOrigin,
      token,
    }),
    stopLeftover: () => stop(),
    stopOwn: () => (handedToDaemon ? stop(token) : stop()),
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
