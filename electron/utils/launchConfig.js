const crypto = require('crypto');

const TOKEN_BYTES = 32;

/** A new URL-safe token for this launch; kept in main-process memory only. */
const createLaunchToken = () =>
  crypto.randomBytes(TOKEN_BYTES).toString('base64url');

/** @returns {{ token: string, allowed_origin: string }} */
const buildLaunchConfig = (token, nextPort) => ({
  token,
  allowed_origin: `http://localhost:${nextPort}`,
});

/** Writes the launch config as one JSON line to the daemon's stdin, then closes it. */
const writeLaunchConfig = (daemon, launchConfig) => {
  daemon.stdin.write(`${JSON.stringify(launchConfig)}\n`);
  daemon.stdin.end();
};

module.exports = { createLaunchToken, buildLaunchConfig, writeLaunchConfig };
