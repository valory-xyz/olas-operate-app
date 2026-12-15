const crypto = require('crypto');

const TOKEN_BYTES = 32;

const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

/** @returns {{ token: string, allowed_origin: string }} */
const buildLaunchConfig = (token, allowedOrigin) => ({
  token,
  allowed_origin: allowedOrigin,
});

/**
 * This launch's token and the only places it goes: the daemon's launch
 * config, the main window's header rule and `/shutdown` of this launch's daemon.
 */
const createLaunchTokenUses = (token = createLaunchToken()) => ({
  launchConfig: (allowedOrigin) => buildLaunchConfig(token, allowedOrigin),
  mainWindow: ({ pearlOrigin, middlewareOrigin }) => ({
    pearlOrigin,
    middlewareOrigin,
    token,
  }),
  shutdownToken: token,
});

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
  createLaunchToken,
  createLaunchTokenUses,
  buildLaunchConfig,
  sendLaunchConfig,
};
