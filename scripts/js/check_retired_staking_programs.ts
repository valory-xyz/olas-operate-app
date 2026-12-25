/**
 * Fails when a staking programme is retired in the frontend config or in the
 * middleware version pinned in `uv.lock`, but not in both.
 *
 * Usage (from `frontend/`): `npx tsx ../scripts/js/check_retired_staking_programs.ts`
 */
import { STAKING_PROGRAMS } from '../../frontend/config/stakingPrograms';
import { runMiddlewarePrinter } from './middleware_printer';
import {
  assertRetiredProgramsMatch,
  compareRetiredPrograms,
  parseMiddlewareStakingLists,
  STAKING_LISTS_PRINTER,
} from './retired_staking_programs';

const readMiddlewareLists = () =>
  parseMiddlewareStakingLists(runMiddlewarePrinter(STAKING_LISTS_PRINTER));

const main = () => {
  const comparison = compareRetiredPrograms(
    readMiddlewareLists(),
    STAKING_PROGRAMS,
  );
  assertRetiredProgramsMatch(comparison);
  console.log(
    `All ${comparison.compared} shared staking programmes have matching retired flags.`,
  );
};

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
