/** Writes (`--write <path>`) or checks Pearl's service allowlist and default RPCs against the pinned middleware; see docs/agent-integration-checklist.md#agent-releases. */
import { execFileSync } from 'child_process';
import { writeFileSync } from 'fs';
import path from 'path';

import { withoutRpcVariables } from '../../electron/utils/daemonEnv';

const REPO_ROOT = path.resolve(__dirname, '../..');
const PRINT_SCRIPT = path.join(
  REPO_ROOT,
  'scripts/print_middleware_service_allowlist.py',
);

const readMiddleware = (): {
  allowlist: string;
  default_rpcs: Record<string, string>;
} =>
  JSON.parse(
    execFileSync('uv', ['run', '--locked', 'python', PRINT_SCRIPT], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: withoutRpcVariables(process.env),
      stdio: ['ignore', 'pipe', 'inherit'],
    }),
  );

const main = async () => {
  // Defaults only: neither side may read a `*_RPC` override.
  process.env = withoutRpcVariables(process.env);
  const { SERVICE_TEMPLATES } = await import(
    '../../frontend/constants/serviceTemplates'
  );
  const {
    appRpcDefaults,
    buildServiceAllowlist,
    compareRpcDefaults,
    diffServiceAllowlists,
    serializeServiceAllowlist,
  } = await import('./service_allowlist');

  const allowlist = buildServiceAllowlist(SERVICE_TEMPLATES);
  const serialized = serializeServiceAllowlist(allowlist);

  const writeIndex = process.argv.indexOf('--write');
  if (writeIndex !== -1) {
    const target = process.argv[writeIndex + 1];
    if (!target) throw new Error('--write needs a path');
    writeFileSync(target, serialized);
    console.log(`Wrote ${allowlist.services.length} entries to ${target}`);
    return;
  }

  const middleware = readMiddleware();
  const problems: string[] = [];
  if (middleware.allowlist !== serialized) {
    const differences = diffServiceAllowlists(
      allowlist,
      JSON.parse(middleware.allowlist),
    );
    problems.push(
      'The pinned middleware service allowlist differs from these templates:',
      ...(differences.length > 0
        ? differences
        : ['formatting only; regenerate it with --write']),
    );
  }
  const rpcDifferences = compareRpcDefaults(
    appRpcDefaults(),
    middleware.default_rpcs,
  );
  if (rpcDifferences.length > 0) {
    problems.push('Default RPCs differ:', ...rpcDifferences);
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log(
    `The pinned middleware lists all ${allowlist.services.length} template packages, and its default RPCs match.`,
  );
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
