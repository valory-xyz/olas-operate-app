import { STAKING_PROGRAMS } from '../../../config/stakingPrograms';
import {
  isRetiredStakingProgram,
  stakingProgramsOn,
} from '../../../config/stakingPrograms/byChain';
import { EvmChainId, EvmChainIdMap } from '../../../constants/chains';
import { STAKING_PROGRAM_IDS } from '../../../constants/stakingProgram';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('ethers-multicall', () => ({
  ...require('../../mocks/ethersMulticall').ethersMulticallMock,
  Contract: jest.fn().mockImplementation((address: string) => ({ address })),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

describe('stakingProgramsOn', () => {
  it("returns an agent chain's programmes, and none for funding-only Ethereum", () => {
    expect(Object.keys(STAKING_PROGRAMS)).not.toContain(
      String(EvmChainIdMap.Ethereum),
    );
    expect(stakingProgramsOn(EvmChainIdMap.Gnosis)).toBe(
      STAKING_PROGRAMS[EvmChainIdMap.Gnosis],
    );
    expect(stakingProgramsOn(EvmChainIdMap.Ethereum)).toEqual({});
  });
});

describe('isRetiredStakingProgram', () => {
  it.each([
    [EvmChainIdMap.Gnosis, STAKING_PROGRAM_IDS.OmenstratVII, true],
    // A retired id on a chain it does not belong to.
    [EvmChainIdMap.Polygon, STAKING_PROGRAM_IDS.OmenstratVII, false],
    // A chain with no programs at all.
    [EvmChainIdMap.Robinhood, STAKING_PROGRAM_IDS.PolystratI, false],
    [999 as EvmChainId, STAKING_PROGRAM_IDS.PolystratI, false],
    [EvmChainIdMap.Gnosis, STAKING_PROGRAM_IDS.OmenstratVIII, false],
    [EvmChainIdMap.Polygon, STAKING_PROGRAM_IDS.PolystratI, true],
    [EvmChainIdMap.Base, STAKING_PROGRAM_IDS.AgentsFun1, false],
    [EvmChainIdMap.Base, STAKING_PROGRAM_IDS.MemeBaseBeta, false],
    [EvmChainIdMap.Gnosis, 'no_staking', false],
    [EvmChainIdMap.Gnosis, null, false],
    [EvmChainIdMap.Gnosis, undefined, false],
  ] as const)('%s / %s → %s', (chainId, programId, expected) => {
    expect(isRetiredStakingProgram(chainId, programId)).toBe(expected);
  });
});
