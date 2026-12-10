/**
 * Fails when a staking programme is retired in the frontend config or in the
 * middleware version pinned in `uv.lock`, but not in both.
 *
 * Usage (from `frontend/`): `npx tsx ../scripts/js/check_retired_staking_programs.ts`
 */
import { execFileSync } from 'child_process';
import path from 'path';

import { STAKING_PROGRAMS } from '../../frontend/config/stakingPrograms';
import {
  compareRetiredPrograms,
  parseMiddlewareStakingLists,
} from './retiredStakingPrograms';

const REPO_ROOT = path.resolve(__dirname, '../..');
const PRINT_LISTS_SCRIPT = path.join(
  REPO_ROOT,
  'scripts/print_middleware_staking_lists.py',
);

const readMiddlewareLists = () =>
  parseMiddlewareStakingLists(
    execFileSync('uv', ['run', '--locked', 'python', PRINT_LISTS_SCRIPT], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    }),
  );

const main = () => {
  const { compared, mismatches } = compareRetiredPrograms(
    readMiddlewareLists(),
    STAKING_PROGRAMS,
  );

  if (compared === 0) {
    console.error(
      '❌ No staking programme is listed by both the frontend and the middleware.',
    );
    process.exit(1);
  }
  for (const {
    chain,
    programId,
    middlewareRetired,
    frontendRetired,
  } of mismatches) {
    console.error(
      `❌ ${chain} ${programId}: middleware retired=${middlewareRetired}, frontend retired=${frontendRetired}`,
    );
  }
  if (mismatches.length > 0) {
    console.error('\nRetired staking programme check failed.');
    process.exit(1);
  }
  console.log(
    `All ${compared} shared staking programmes have matching retired flags.`,
  );
};

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
