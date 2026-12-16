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

/** RPC overrides reach Pearl's child processes only from the build's env file; a blank one is left unset, so the default applies. */
const buildChildProcessEnv = (env, buildEnv) => ({
  ...withoutRpcVariables(env),
  ...pick(buildEnv, (name) => RPC_VARIABLE.test(name) && buildEnv[name] !== ''),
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
  withoutRpcVariables,
};
