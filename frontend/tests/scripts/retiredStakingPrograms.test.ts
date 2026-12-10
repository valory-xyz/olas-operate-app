import {
  compareRetiredPrograms,
  MiddlewareStakingLists,
  parseMiddlewareStakingLists,
} from '../../../scripts/js/retiredStakingPrograms';
import { EvmChainIdMap } from '../../constants/chains';
import { makeStakingProgramConfig } from '../helpers/factories';

const middlewareLists = (
  overrides: Partial<MiddlewareStakingLists> = {},
): MiddlewareStakingLists => ({
  base: {
    programs: ['agents_fun_1', 'meme_base_beta'],
    retired: ['agents_fun_1'],
  },
  ...overrides,
});

const baseProgram = (retired?: boolean) =>
  makeStakingProgramConfig({ chainId: EvmChainIdMap.Base, retired });

describe('compareRetiredPrograms', () => {
  it('passes when both sides agree on every shared program', () => {
    expect(
      compareRetiredPrograms(middlewareLists(), {
        [EvmChainIdMap.Base]: {
          agents_fun_1: baseProgram(true),
          meme_base_beta: baseProgram(),
        },
      }),
    ).toEqual({ compared: 2, mismatches: [] });
  });

  it.each([
    ['the middleware only', 'agents_fun_1', undefined, true, false],
    ['the frontend only', 'meme_base_beta', true, false, true],
  ] as const)(
    'names chain and id of a program retired by %s',
    (_, programId, frontendFlag, middlewareRetired, frontendRetired) => {
      expect(
        compareRetiredPrograms(middlewareLists(), {
          [EvmChainIdMap.Base]: { [programId]: baseProgram(frontendFlag) },
        }).mismatches,
      ).toEqual([
        { chain: 'base', programId, middlewareRetired, frontendRetired },
      ]);
    },
  );

  it('ignores a program only the middleware lists', () => {
    expect(
      compareRetiredPrograms(
        middlewareLists({
          gnosis: {
            programs: ['quickstart_beta_expert'],
            retired: ['quickstart_beta_expert'],
          },
        }),
        { [EvmChainIdMap.Base]: { agents_fun_1: baseProgram(true) } },
      ),
    ).toEqual({ compared: 1, mismatches: [] });
  });

  it('ignores a program only the frontend lists', () => {
    expect(
      compareRetiredPrograms(middlewareLists(), {
        [EvmChainIdMap.Base]: {
          agents_fun_1: baseProgram(true),
          frontend_only: baseProgram(true),
        },
      }),
    ).toEqual({ compared: 1, mismatches: [] });
  });

  it.each([
    ['a chain name the frontend does not know', 'base_mainnet', 'agents_fun_1'],
    ['program ids the frontend does not know', 'base', 'renamed_program'],
  ])('compares nothing when the middleware uses %s', (_, chain, programId) => {
    expect(
      compareRetiredPrograms(
        { [chain]: { programs: [programId], retired: [programId] } },
        { [EvmChainIdMap.Base]: { agents_fun_1: baseProgram(true) } },
      ),
    ).toEqual({ compared: 0, mismatches: [] });
  });
});

describe('parseMiddlewareStakingLists', () => {
  it('returns the lists from valid JSON', () => {
    expect(
      parseMiddlewareStakingLists(JSON.stringify(middlewareLists())),
    ).toEqual(middlewareLists());
  });

  it.each([
    ['empty output', ''],
    ['non-JSON output', 'Traceback (most recent call last):'],
    ['a JSON array', '[]'],
    ['an empty object', '{}'],
    ['a chain without retired', '{"base": {"programs": []}}'],
    ['non-string ids', '{"base": {"programs": [1], "retired": []}}'],
  ])('rejects %s', (_, raw) => {
    expect(() => parseMiddlewareStakingLists(raw)).toThrow();
  });
});
