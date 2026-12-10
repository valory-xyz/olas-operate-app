import { StakingProgramMap } from "../../frontend/config/stakingPrograms";
import {
  EvmChainId,
  MIDDLEWARE_CHAIN_IDS,
} from "../../frontend/constants/chains";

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

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** Throws unless `raw` is a non-empty `MiddlewareStakingLists` JSON document. */
export const parseMiddlewareStakingLists = (
  raw: string,
): MiddlewareStakingLists => {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Middleware staking lists are not a JSON object");
  }
  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    throw new Error("Middleware staking lists are empty");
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

/** Programmes both sides list on a chain whose retired state differs; a programme only one side lists is not compared. */
export const findRetiredMismatches = (
  middleware: MiddlewareStakingLists,
  frontend: Partial<Record<EvmChainId, StakingProgramMap>>,
): RetiredMismatch[] =>
  Object.entries(middleware).flatMap(([chain, { programs, retired }]) => {
    const chainId =
      MIDDLEWARE_CHAIN_IDS[chain as keyof typeof MIDDLEWARE_CHAIN_IDS];
    const frontendPrograms = (chainId && frontend[chainId]) || {};
    const retiredIds = new Set(retired);

    return programs.flatMap((programId) => {
      const frontendProgram = frontendPrograms[programId];
      if (!frontendProgram) return [];
      const middlewareRetired = retiredIds.has(programId);
      const frontendRetired = frontendProgram.retired === true;
      return middlewareRetired === frontendRetired
        ? []
        : [{ chain, programId, middlewareRetired, frontendRetired }];
    });
  });
