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
  assertRetiredProgramsMatch,
  compareRetiredPrograms,
  parseMiddlewareStakingLists,
} from './retired_staking_programs';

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

try {
  const comparison = compareRetiredPrograms(
    readMiddlewareLists(),
    STAKING_PROGRAMS,
  );
  assertRetiredProgramsMatch(comparison);
  console.log(
    `All ${comparison.compared} shared staking programmes have matching retired flags.`,
  );
} catch (error) {
  console.error(`❌ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
