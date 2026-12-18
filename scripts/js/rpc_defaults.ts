import { CHAIN_CONFIG } from '../../frontend/config/chains';

/** Pearl's default RPC per middleware chain, for every chain it configures. */
export const appRpcDefaults = (): Record<string, string> =>
  Object.fromEntries(
    Object.values(CHAIN_CONFIG).map(({ middlewareChain, rpc }) => [
      middlewareChain,
      rpc,
    ]),
  );

/** One line per chain Pearl configures whose default RPC differs from the middleware's. */
export const compareRpcDefaults = (
  app: Record<string, string>,
  middleware: Record<string, string>,
): string[] =>
  Object.keys(app)
    .sort()
    .filter((chain) => app[chain] !== middleware[chain])
    .map(
      (chain) =>
        `${chain}: Pearl ${app[chain]} != middleware ${middleware[chain] ?? '(none)'}`,
    );

const isStringRecord = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((item) => typeof item === 'string');

/** Throws, naming what is wrong, unless `raw` is the print script's JSON chain-to-RPC object. */
export const parseMiddlewareRpcDefaults = (
  raw: string,
): Record<string, string> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error('print_middleware_rpc_defaults.py did not print JSON', {
      cause: error,
    });
  }
  if (!isStringRecord(parsed)) {
    throw new Error('The middleware default RPCs are not a name-to-URL object');
  }
  return parsed;
};
