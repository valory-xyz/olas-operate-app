const RPC_VARIABLE = /_RPC$/i;

const pick = (env, keep) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => keep(name)));

/** `env` without any `*_RPC` variable. */
const withoutRpcVariables = (env) =>
  pick(env, (name) => !RPC_VARIABLE.test(name));

/** RPC overrides reach Pearl's processes only from the build's env file. */
const buildDaemonEnv = (env, buildEnv) => ({
  ...withoutRpcVariables(env),
  ...pick(buildEnv, (name) => RPC_VARIABLE.test(name)),
});

module.exports = { buildDaemonEnv, withoutRpcVariables };
