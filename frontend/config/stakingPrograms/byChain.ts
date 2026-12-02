import { EvmChainId, isAgentEvmChainId, StakingProgramId } from '@/constants';
import { Nullable } from '@/types';

import { STAKING_PROGRAMS, StakingProgramMap } from '.';

/** A chain's programmes; a funding-only chain has none. */
export const stakingProgramsOn = (chainId: EvmChainId): StakingProgramMap =>
  (isAgentEvmChainId(chainId) && STAKING_PROGRAMS[chainId]) || {};

export const isRetiredStakingProgram = (
  chainId: EvmChainId,
  programId: Nullable<StakingProgramId> | undefined,
): boolean => !!programId && !!stakingProgramsOn(chainId)[programId]?.retired;
