/**
 * Verifies that the frontend's `retired` flags match the pinned middleware's
 * `RETIRED_STAKING_PROGRAMS` for every programme both sides list on a chain.
 *
 * The middleware refuses deploys into, and unstakes services from, retired
 * programmes; the frontend uses its flag for the retired alert, start gate and
 * selection lists. A programme retired on one side only shows Pearl users the
 * wrong state.
 *
 * Reads the middleware version installed from `uv.lock`, so run `uv sync --locked` first.
 * Usage (from `frontend/`): `npx tsx ../scripts/js/check_retired_staking_programs.ts`
 */
import { execFileSync } from "child_process";
import path from "path";

import { STAKING_PROGRAMS } from "../../frontend/config/stakingPrograms";
import {
  findRetiredMismatches,
  parseMiddlewareStakingLists,
} from "./retiredStakingPrograms";

const REPO_ROOT = path.resolve(__dirname, "../..");
const PRINT_LISTS_SCRIPT = path.join(
  REPO_ROOT,
  "scripts/print_middleware_staking_lists.py",
);

const readMiddlewareLists = () =>
  parseMiddlewareStakingLists(
    execFileSync("uv", ["run", "--locked", "python", PRINT_LISTS_SCRIPT], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }),
  );

const main = () => {
  const mismatches = findRetiredMismatches(
    readMiddlewareLists(),
    STAKING_PROGRAMS,
  );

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
    console.error("\nRetired staking programme check failed.");
    process.exit(1);
  }
  console.log(
    "All retired staking programme flags match the pinned middleware.",
  );
};

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
