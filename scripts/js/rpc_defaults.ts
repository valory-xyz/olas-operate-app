import { CHAIN_CONFIG } from '../../frontend/config/chains';
import { parseMiddlewarePrinterJson } from './middleware_printer';

export const RPC_DEFAULTS_PRINTER = 'print_middleware_rpc_defaults.py';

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
  const parsed = parseMiddlewarePrinterJson(RPC_DEFAULTS_PRINTER, raw);
  if (!isStringRecord(parsed)) {
    throw new Error('The middleware default RPCs are not a name-to-URL object');
  }
  return parsed;
};
