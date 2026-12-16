const path = require('path');

const RPC_VARIABLE = /_RPC$/i;

const pick = (env, keep) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => keep(name)));

const withoutRpcVariables = (env) =>
  pick(env, (name) => !RPC_VARIABLE.test(name));

/** The build's env file: in the packaged resources directory, or the repo-root `.env` in development. */
const buildEnvFilePath = (isPackaged, resourcesPath) =>
  isPackaged
    ? path.join(resourcesPath, '.env')
    : path.resolve(__dirname, '../../.env');

/** The build env file's non-blank `*_RPC` values: the only RPC overrides the middleware and the frontend build take. */
const rpcOverrides = (buildEnv) =>
  pick(buildEnv, (name) => RPC_VARIABLE.test(name) && buildEnv[name] !== '');

/** RPC overrides reach Pearl's child processes only from the build's env file. */
const buildChildProcessEnv = (env, buildEnv) => ({
  ...withoutRpcVariables(env),
  ...rpcOverrides(buildEnv),
});

/**
 * `env` without its own `*_RPC`, plus those in a `dotenv.config` result; reports any read error but a missing file.
 * @param {Record<string, string | undefined>} env
 * @param {{ parsed?: Record<string, string>, error?: Error & { code?: string } }} result
 * @param {(error: Error) => void} reportError
 */
const childProcessEnvFrom = (env, { parsed, error }, reportError) => {
  if (error && error.code !== 'ENOENT') reportError(error);
  return buildChildProcessEnv(env, parsed ?? {});
};

module.exports = {
  buildChildProcessEnv,
  childProcessEnvFrom,
  buildEnvFilePath,
  rpcOverrides,
  withoutRpcVariables,
};
