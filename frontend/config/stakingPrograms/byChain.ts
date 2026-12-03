import { EvmChainId, StakingProgramId } from '@/constants';
import { Nullable } from '@/types';

import { STAKING_PROGRAMS, StakingProgramMap } from '.';

/** A chain's programmes; none for a chain the table does not list. */
export const stakingProgramsOn = (chainId: EvmChainId): StakingProgramMap =>
  STAKING_PROGRAMS[chainId] ?? {};

export const isRetiredStakingProgram = (
  chainId: EvmChainId,
  programId: Nullable<StakingProgramId> | undefined,
): boolean => !!programId && !!stakingProgramsOn(chainId)[programId]?.retired;
