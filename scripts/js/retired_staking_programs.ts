import { StakingProgramMap } from '../../frontend/config/stakingPrograms';
import {
  EvmChainId,
  isSupportedMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
} from '../../frontend/constants/chains';
import { parseMiddlewarePrinterJson } from './middleware_printer';

export const STAKING_LISTS_PRINTER = 'print_middleware_staking_lists.py';

/** The middleware's programmes and retired ids, keyed by middleware chain name, e.g. "base". */
export type MiddlewareStakingLists = Record<
  string,
  {
    programs: string[];
    retired: string[];
  }
>;

export type RetiredMismatch = {
  chain: string;
  programId: string;
  middlewareRetired: boolean;
  frontendRetired: boolean;
};

export type RetiredComparison = {
  /** Programmes both sides list; 0 means the two lists no longer line up at all. */
  compared: number;
  mismatches: RetiredMismatch[];
};

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** Throws unless `raw` is a non-empty `MiddlewareStakingLists` JSON document. */
export const parseMiddlewareStakingLists = (
  raw: string,
): MiddlewareStakingLists => {
  const parsed = parseMiddlewarePrinterJson(STAKING_LISTS_PRINTER, raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Middleware staking lists are not a JSON object');
  }
  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    throw new Error('Middleware staking lists are empty');
  }
  for (const [chain, lists] of entries) {
    if (!isStringArray(lists?.programs) || !isStringArray(lists?.retired)) {
      throw new Error(
        `Middleware staking lists for ${chain} lack programs or retired`,
      );
    }
  }
  return parsed as MiddlewareStakingLists;
};

/** Compares the retired state of every programme both sides list on a chain; a programme only one side lists is not compared. */
export const compareRetiredPrograms = (
  middleware: MiddlewareStakingLists,
  frontend: Partial<Record<EvmChainId, StakingProgramMap>>,
): RetiredComparison => {
  const comparison: RetiredComparison = { compared: 0, mismatches: [] };

  for (const [chain, { programs, retired }] of Object.entries(middleware)) {
    if (!isSupportedMiddlewareChain(chain)) continue;
    const frontendPrograms = frontend[MIDDLEWARE_CHAIN_IDS[chain]] ?? {};
    const retiredIds = new Set(retired);

    for (const programId of programs) {
      const frontendProgram = frontendPrograms[programId];
      if (!frontendProgram) continue;
      comparison.compared += 1;
      const middlewareRetired = retiredIds.has(programId);
      const frontendRetired = frontendProgram.retired === true;
      if (middlewareRetired !== frontendRetired) {
        comparison.mismatches.push({
          chain,
          programId,
          middlewareRetired,
          frontendRetired,
        });
      }
    }
  }
  return comparison;
};

export const assertRetiredProgramsMatch = ({
  compared,
  mismatches,
}: RetiredComparison): void => {
  if (compared === 0) {
    throw new Error(
      'No staking programme is listed by both the frontend and the middleware',
    );
  }
  if (mismatches.length > 0) {
    const lines = mismatches.map(
      ({ chain, programId, middlewareRetired, frontendRetired }) =>
        `${chain} ${programId}: middleware retired=${middlewareRetired}, frontend retired=${frontendRetired}`,
    );
    throw new Error(
      `Retired staking programme flags differ:\n${lines.join('\n')}`,
    );
  }
};
