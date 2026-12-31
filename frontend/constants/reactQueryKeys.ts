import { AgentType, Safe } from '@/constants';
import { BridgeRefillRequirementsRequest } from '@/types/Bridge';
import { Maybe } from '@/types/Util';

import { SupportedMiddlewareChain } from './chains';

export const REACT_QUERY_KEYS = {
  // account
  PASSWORD_LIMITER_KEY: ['passwordLimiter'] as const,

  // device
  OS_INFO_KEY: ['osInfo'] as const,

  // services
  SERVICES_KEY: ['services'] as const,
  SERVICES_VALIDATION_STATUS_KEY: ['servicesValidationStatus'] as const,
  ALL_SERVICE_DEPLOYMENTS_KEY: ['allServiceDeployments'] as const,
  PRESTART_CHECK_KEY: (serviceConfigId: string) =>
    ['prestartCheck', serviceConfigId] as const,

  // staking programs
  STAKING_CONTRACT_DETAILS_BY_STAKING_PROGRAM_KEY: (
    chainId: number,
    serviceConfigId: number,
    activeStakingProgramId: string,
  ) =>
    [
      'stakingContractDetailsByStakingProgramId',
      chainId,
      serviceConfigId,
      activeStakingProgramId,
    ] as const,
  ALL_STAKING_CONTRACT_DETAILS: (chainId: number, stakingProgramId: string) =>
    ['allStakingContractDetails', chainId, stakingProgramId] as const,
  STAKING_PROGRAM_KEY: (chainId: number, serviceConfigId: number = 0) =>
    ['stakingProgram', chainId, serviceConfigId] as const,

  // wallets
  WALLETS_KEY: ['wallets'] as const,

  // epoch
  LATEST_EPOCH_TIME_KEY: (chainId: number, stakingProgramId: string) =>
    ['latestEpochTime', chainId, stakingProgramId] as const,

  // rewards
  REWARDS_KEY: (
    chainId: number,
    serviceConfigId: string,
    stakingProgramId: string,
    multisig: string,
    token: number,
  ) =>
    [
      'rewards',
      chainId,
      serviceConfigId,
      stakingProgramId,
      multisig,
      token,
    ] as const,
  AVAILABLE_REWARDS_FOR_EPOCH_KEY: (
    currentChainId: number,
    serviceConfigId: string,
    stakingProgramId: string,
  ) =>
    [
      'availableRewardsForEpoch',
      currentChainId,
      serviceConfigId,
      stakingProgramId,
    ] as const,
  REWARDS_HISTORY_KEY: (chainId: number, serviceId: number) =>
    ['rewardsHistory', chainId, serviceId] as const,

  // transaction history (pearl-transactions subgraph)
  TRANSACTION_HISTORY_KEY: (chainId: number, masterSafe: string) =>
    ['transactionHistory', chainId, masterSafe] as const,
  AGENT_TRANSACTION_HISTORY_KEY: (chainId: number, agentSafe: string) =>
    ['agentTransactionHistory', chainId, agentSafe] as const,

  // multisigs
  MULTISIG_CODEHASH_KEY: (chainId: number, multisig: string) =>
    ['multisig', 'codehash', chainId, multisig] as const,
  MULTISIG_GET_OWNERS_KEY: (multisig: Safe) =>
    ['multisig', 'getOwners', multisig.evmChainId, multisig.address] as const,
  MULTISIGS_GET_OWNERS_KEY: (multisigs: Safe[]) =>
    [
      'multisigs',
      'getOwners',
      multisigs.map((multisig) => multisig.address),
    ] as const,

  // agent activity
  AGENT_ACTIVITY: ['agentActivity'] as const,

  // agent performance
  AGENT_PERFORMANCE_KEY: (chainId: number, serviceConfigId: string) =>
    ['agentPerformance', chainId, serviceConfigId] as const,

  // agent chat
  AGENT_FEED_KEY: (serviceConfigId: Maybe<string>) =>
    ['agentFeed', serviceConfigId] as const,
  AGENT_FEED_LATEST_KEY: (serviceConfigId: Maybe<string>) =>
    ['agentFeedLatest', serviceConfigId] as const,
  AGENT_CHAT_SESSION_KEY: (serviceConfigId: Maybe<string>) =>
    ['agentChatSession', serviceConfigId] as const,

  // Connect
  CONNECT_SESSION_KEY: (serviceConfigId: Maybe<string>) =>
    ['connectSession', serviceConfigId] as const,
  CONNECT_OPENED_SESSION_KEY: (serviceConfigId: Maybe<string>) =>
    ['connectOpenedSession', serviceConfigId] as const,
  CONNECT_SETTINGS_KEY: (serviceConfigId: Maybe<string>) =>
    ['connectSettings', serviceConfigId] as const,
  CONNECT_LAUNCH_SUPPRESSED_KEY: (serviceConfigId: Maybe<string>) =>
    ['connectLaunchSuppressed', serviceConfigId] as const,

  // balances and funding requirements
  BALANCES_AND_REFILL_REQUIREMENTS_KEY: (serviceConfigId: string) =>
    ['balancesAndRefillRequirements', serviceConfigId] as const,

  ALL_BALANCES_AND_REFILL_REQUIREMENTS_KEY: (servicesConfigId: string[]) =>
    ['allChainBalancesAndRefillRequirements', ...servicesConfigId] as const,

  // bridge
  BRIDGE_REFILL_REQUIREMENTS_KEY: (
    params: BridgeRefillRequirementsRequest,
    type = 'default',
  ) => ['bridgeRefillRequirements', params, type] as const,
  BRIDGE_REFILL_REQUIREMENTS_KEY_ON_DEMAND: (
    params: BridgeRefillRequirementsRequest,
  ) => ['useBridgeRefillRequirementsOnDemand', params] as const,
  BRIDGE_STATUS_BY_QUOTE_ID_KEY: (quoteId: string) =>
    ['bridgeStatusByQuoteId', quoteId] as const,
  BRIDGE_EXECUTE_KEY: (quoteId: string) => ['bridgeExecute', quoteId] as const,

  // on ramp
  ON_RAMP_QUOTE_KEY: (
    chain: SupportedMiddlewareChain,
    amount: number | string,
  ) => ['onRampQuote', chain, amount] as const,

  // is outdated
  IS_PEARL_OUTDATED_KEY: ['isPearlOutdated'] as const,

  // latest release
  LATEST_RELEASE_TAG_KEY: ['latestReleaseTag'] as const,

  // settings drawer
  SETTINGS_KEY: ['settings'] as const,

  // recovery
  EXTENDED_WALLET_KEY: ['extendedWallet'] as const,
  RECOVERY_STATUS_KEY: ['recoveryStatus'] as const,
  RECOVERY_FUNDING_REQUIREMENTS_KEY: ['recoveryFundingRequirements'] as const,

  // geo eligibility
  GEO_ELIGIBILITY_KEY: (agentType?: AgentType) =>
    ['geoEligibility', agentType] as const,

  // achievements
  ACHIEVEMENTS_KEY: (serviceConfigId: Maybe<string>) =>
    ['achievements', serviceConfigId] as const,
  ACHIEVEMENT_PENDING_KEY: ['achievementPending'] as const,

  UPDATE_MODAL_PENDING_KEY: ['updateModalPending'] as const,

  // backup owner
  BACKUP_OWNER_STATUS_KEY: ['backupOwnerStatus'] as const,
  WEB3AUTH_STATUS_KEY: ['web3AuthStatus'] as const,

  FUNDING_RUN_ACTIVE_KEY: ['fundingRunActive'] as const,
  FUNDING_RUN_SOURCES_KEY: ['fundingRunSources'] as const,
  FUNDING_RUN_CREATE_KEY: ['fundingRunCreate'] as const,
  FUNDING_RUN_COMPLETED_ONBOARD_KEY: (serviceConfigIds: string[]) =>
    ['fundingRunCompletedOnboard', serviceConfigIds] as const,

  // agent wallet partial withdrawal
  SAFE_WITHDRAWABLE_BALANCE_KEY: (serviceConfigId: string) =>
    ['safeWithdrawableBalance', serviceConfigId] as const,
} as const;
