const crypto = require('crypto');

const TOKEN_BYTES = 32;

/** A new URL-safe token for this launch. */
const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

/** @returns {{ token: string, allowed_origin: string }} */
const buildLaunchConfig = (token, allowedOrigin) => ({
  token,
  allowed_origin: allowedOrigin,
});

const writeLaunchConfig = (daemon, launchConfig) => {
  daemon.stdin.write(`${JSON.stringify(launchConfig)}\n`);
  daemon.stdin.end();
};

/** Writes the config line and ends stdin; a daemon that closed stdin first fails through `onFailure`. */
const sendLaunchConfig = (daemon, launchConfig, logger, onFailure) => {
  daemon.stdin.on('error', (error) => {
    const message = `Could not send the launch config (${error.code})`;
    logger.electron(message);
    onFailure(new Error(message));
  });
  writeLaunchConfig(daemon, launchConfig);
};

module.exports = {
  createLaunchToken,
  buildLaunchConfig,
  sendLaunchConfig,
};
