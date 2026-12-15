const path = require('path');

const RPC_VARIABLE = /_RPC$/i;

const pick = (env, keep) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => keep(name)));

const withoutRpcVariables = (env) =>
  pick(env, (name) => !RPC_VARIABLE.test(name));

/** The build's env file: packaged beside the app, or the repo-root `.env` in development. */
const buildEnvFilePath = (isPackaged, resourcesPath) =>
  isPackaged
    ? path.join(resourcesPath, '.env')
    : path.resolve(__dirname, '../../.env');

/** RPC overrides reach Pearl's child processes only from the build's env file. */
const buildChildProcessEnv = (env, buildEnv) => ({
  ...withoutRpcVariables(env),
  ...pick(buildEnv, (name) => RPC_VARIABLE.test(name)),
});

module.exports = {
  buildChildProcessEnv,
  buildEnvFilePath,
  withoutRpcVariables,
};
