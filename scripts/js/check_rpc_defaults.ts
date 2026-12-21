/** Checks that Pearl's default RPCs equal the pinned middleware's. */
import { withoutRpcVariables } from '../../electron/utils/childProcessEnv';
import { runMiddlewarePrinter } from './middleware_printer';

const main = async () => {
  // Defaults only: neither side may read a `*_RPC` override.
  process.env = withoutRpcVariables(process.env);
  // Through the barrel, as the app loads it: `config/chains` first enters an import cycle from the wrong end.
  await import('../../frontend/constants');
  const {
    appRpcDefaults,
    compareRpcDefaults,
    parseMiddlewareRpcDefaults,
    RPC_DEFAULTS_PRINTER,
  } = await import('./rpc_defaults');

  const differences = compareRpcDefaults(
    appRpcDefaults(),
    parseMiddlewareRpcDefaults(
      runMiddlewarePrinter(
        RPC_DEFAULTS_PRINTER,
        withoutRpcVariables(process.env),
      ),
    ),
  );
  if (differences.length > 0) {
    throw new Error(['Default RPCs differ:', ...differences].join('\n'));
  }
  console.log("The pinned middleware's default RPCs match Pearl's.");
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
