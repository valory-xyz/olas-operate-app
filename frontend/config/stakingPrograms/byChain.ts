import { EvmChainId, StakingProgramId } from '@/constants';
import { Nullable } from '@/types';

import { STAKING_PROGRAMS, StakingProgramMap } from '.';

/** A chain's programmes; `{}` for a table mocked without every chain, as the tests' are. */
export const stakingProgramsOn = (chainId: EvmChainId): StakingProgramMap =>
  STAKING_PROGRAMS[chainId] ?? {};

export const isRetiredStakingProgram = (
  chainId: EvmChainId,
  programId: Nullable<StakingProgramId> | undefined,
): boolean => !!programId && !!stakingProgramsOn(chainId)[programId]?.retired;
