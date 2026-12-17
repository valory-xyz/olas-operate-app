/** Checks that Pearl's default RPCs equal the pinned middleware's. */
import { execFileSync } from 'child_process';
import path from 'path';

import { withoutRpcVariables } from '../../electron/utils/childProcessEnv';

const REPO_ROOT = path.resolve(__dirname, '../..');
const PRINT_SCRIPT = path.join(
  REPO_ROOT,
  'scripts/print_middleware_rpc_defaults.py',
);

const readMiddlewareOutput = (): string =>
  execFileSync('uv', ['run', '--locked', 'python', PRINT_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: withoutRpcVariables(process.env),
    stdio: ['ignore', 'pipe', 'inherit'],
  });

const main = async () => {
  // Defaults only: neither side may read a `*_RPC` override.
  process.env = withoutRpcVariables(process.env);
  // Through the barrel, as the app loads it: `config/chains` first enters an import cycle from the wrong end.
  await import('../../frontend/constants');
  const { appRpcDefaults, compareRpcDefaults, parseMiddlewareRpcDefaults } =
    await import('./rpc_defaults');

  const differences = compareRpcDefaults(
    appRpcDefaults(),
    parseMiddlewareRpcDefaults(readMiddlewareOutput()),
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
