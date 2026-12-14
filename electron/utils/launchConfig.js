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

/**
 * Hands the daemon its launch config. A daemon that exits, or closes stdin
 * before reading it, fails the launch.
 */
const sendLaunchConfig = (daemon, launchConfig, logger, onExit) => {
  daemon.stdin.on('error', (error) => {
    logger.electron(`Could not send the launch config (${error.code})`);
    onExit(new Error(`Could not send the launch config (${error.code})`));
  });
  writeLaunchConfig(daemon, launchConfig);
  daemon.on('exit', (code, signal) => {
    logger.electron(`Middleware exited (code ${code}, signal ${signal})`);
    onExit(new Error(`Middleware exited with code ${code}`));
  });
};

module.exports = {
  createLaunchToken,
  buildLaunchConfig,
  writeLaunchConfig,
  sendLaunchConfig,
};
