const RPC_VARIABLE = /_RPC$/i;

const pick = (env, keep) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => keep(name)));

/**
 * The middleware daemon's environment: `env` without any `*_RPC` variable,
 * plus the `*_RPC` values the build ships in `buildEnv`, so an RPC override
 * can only come from the build.
 */
const buildDaemonEnv = (env, buildEnv) => ({
  ...pick(env, (name) => !RPC_VARIABLE.test(name)),
  ...pick(buildEnv, (name) => RPC_VARIABLE.test(name)),
});

module.exports = { buildDaemonEnv };
