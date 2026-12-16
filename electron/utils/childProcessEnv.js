const fs = require('fs');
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

/**
 * The non-blank `*_RPC` values of the build env file at `filePath`, never the shell's; none when the file is missing.
 * Any other read error throws, so a build cannot silently drop its RPC overrides.
 * `parse` is the caller's `dotenv.parse`: this module resolves packages from the repo root, which a frontend-only install lacks.
 * @param {string} filePath
 * @param {(text: string) => Record<string, string>} parse
 * @param {(filePath: string, encoding: 'utf8') => string} [readFile]
 */
const readBuildRpcOverrides = (filePath, parse, readFile = fs.readFileSync) => {
  try {
    return rpcOverrides(parse(readFile(filePath, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
};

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
  readBuildRpcOverrides,
  rpcOverrides,
  withoutRpcVariables,
};
