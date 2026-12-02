import { Contract as MulticallContract } from 'ethers-multicall';

import {
  AgentEvmChainId,
  AgentType,
  EvmChainId,
  EvmChainIdMap,
  isAgentEvmChainId,
  StakingProgramId,
} from '@/constants';
import { Address, Nullable } from '@/types';

import { MechType } from '../mechs';
import { BASE_STAKING_PROGRAMS } from './base';
import { GNOSIS_STAKING_PROGRAMS } from './gnosis';
import { MODE_STAKING_PROGRAMS } from './mode';
import { OPTIMISM_STAKING_PROGRAMS } from './optimism';
import { POLYGON_STAKING_PROGRAMS } from './polygon';
import { ROBINHOOD_STAKING_PROGRAMS } from './robinhood';

/**
 * Single non-chain specific staking program configuration
 */
export type StakingProgramConfig = {
  chainId: AgentEvmChainId;
  deprecated?: boolean; // hides program from UI unless user is already staked in this program
  /** No longer staked on or run; must hold the same ids as the middleware's `RETIRED_STAKING_PROGRAMS`. */
  retired?: boolean;
  /**
   * The contract pins `service.multisig.codehash` to the PolySafe proxy
   * (`POLY_SAFE_PROXY_CODEHASH`), so only services deployed with a PolySafe can
   * stake there. Absent → the contract expects a standard Safe proxy.
   */
  requiresPolySafe?: boolean;
  /**
   * Off-chain per-epoch activity target (mech requests) for the decoupled-activity
   * staking regime (OPE-1803). Presence marks this program as "new regime": the
   * agent is "done for the epoch" when its on-chain activity count reaches this
   * target, rather than when the on-chain staking KPI is met (which is ~1 here).
   * Absent → legacy regime (eligibility == on-chain staking KPI). Must match the
   * agent's hardcoded `ACTIVITY_TARGET`.
   */
  activityTarget?: number;
  /**
   * Set on StakingToken v0.4 programmes, which also expose `rebaselinePending`
   * and `mapServiceIdBaselineMissing`. Absent → an older contract that lacks them.
   */
  stakingVersion?: '0.4';
  name: string;
  address: Address;
  agentsSupported: AgentType[];
  stakingRequirements: {
    [tokenSymbol: string]: number;
  };
  /** ethers-multicall contract instance for the staking contract */
  contract: MulticallContract;
  /** "agent" or "toolkit" — determines mech-based eligibility method */
  mechType?: MechType;
  /** mech contract for request counting */
  mech?: MulticallContract;
  /** contract for multisig nonce checking */
  activityChecker: MulticallContract;
  /** normalized address (padded to 64 hex chars) */
  id: string;
};

export type StakingProgramMap = {
  [stakingProgramId: string]: StakingProgramConfig;
};

export const STAKING_PROGRAMS: {
  [chainId in AgentEvmChainId]: StakingProgramMap;
} = {
  [EvmChainIdMap.Gnosis]: GNOSIS_STAKING_PROGRAMS,
  [EvmChainIdMap.Base]: BASE_STAKING_PROGRAMS,
  [EvmChainIdMap.Mode]: MODE_STAKING_PROGRAMS,
  [EvmChainIdMap.Optimism]: OPTIMISM_STAKING_PROGRAMS,
  [EvmChainIdMap.Polygon]: POLYGON_STAKING_PROGRAMS,
  [EvmChainIdMap.Robinhood]: ROBINHOOD_STAKING_PROGRAMS,
  [EvmChainIdMap.Arbitrum]: {},
  [EvmChainIdMap.Celo]: {},
};

export const isRetiredStakingProgram = (
  chainId: EvmChainId,
  programId: Nullable<StakingProgramId> | undefined,
): boolean =>
  !!programId &&
  !!(
    isAgentEvmChainId(chainId) &&
    STAKING_PROGRAMS[chainId]?.[programId]?.retired
  );
