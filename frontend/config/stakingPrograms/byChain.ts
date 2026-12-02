import { EvmChainId, isAgentEvmChainId } from '@/constants';

import { STAKING_PROGRAMS, StakingProgramMap } from '.';

/** A chain's programmes; a funding-only chain has none. */
export const stakingProgramsOn = (
  chainId: EvmChainId,
): StakingProgramMap | undefined =>
  isAgentEvmChainId(chainId) ? STAKING_PROGRAMS[chainId] : undefined;
