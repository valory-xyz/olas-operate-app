import {
  StakingProgramConfig,
  StakingProgramMap,
} from '../../config/stakingPrograms';
import { ACHIEVEMENT_TYPE } from '../../constants/achievement';
import { AddressZero } from '../../constants/address';
import { AgentMap, AgentType } from '../../constants/agent';
import {
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChain,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
} from '../../constants/chains';
import {
  MiddlewareDeploymentStatus,
  MiddlewareDeploymentStatusMap,
} from '../../constants/deployment';
import { ERROR_CODE, InsufficientGasErrorBody } from '../../constants/errors';
import {
  STAKING_PROGRAM_IDS,
  StakingProgramId,
} from '../../constants/stakingProgram';
import {
  MasterEoa,
  MasterSafe,
  WALLET_OWNER,
  WALLET_TYPE,
} from '../../constants/wallet';
import type { BalanceStatus } from '../../hooks/useBalanceStatus';
import { MultisigOwners } from '../../hooks/useMultisig';
import { AchievementWithConfig } from '../../types/Achievement';
import { Address } from '../../types/Address';
import {
  ActivityGoal,
  AgentConfig,
  AgentIssue,
  AgentLiveness,
  PrestartCheckResult,
  ServiceDeployment,
} from '../../types/Agent';
import {
  ChatReply,
  FeedAgentMessageEntry,
  FeedEventEntry,
  FeedUserMessageEntry,
} from '../../types/AgentChat';
import {
  ServiceStakingDetails,
  StakingContractDetails,
  StakingRewardsInfo,
  StakingState,
} from '../../types/Autonolas';
import { WalletBalance } from '../../types/Balance';
import { ConnectChatLaunch } from '../../types/ConnectSession';
import { OnboardingSurveyState, PearlStore } from '../../types/ElectronApi';
import { FundingRun, FundingRunStep } from '../../types/FundingRun';
import {
  FundRequirements,
  MiddlewareServiceResponse,
  Service,
} from '../../types/Service';
import {
  AgentFundingEvent,
  AgentFundingEventHeaderV2,
  AgentFundingEventV2,
  AgentFundingLegV2,
  AgentTransactionHistoryResponseSqd,
  AgentTransactionHistoryResponseV2,
  BondMovementV2,
  FundsMovement,
  FundsMovementV2,
  IndexerStatus,
  MasterSafeEntity,
  ServiceRefV2,
  SubgraphMeta,
  TransactionHistoryResponse,
  TransactionHistoryResponseSqd,
  TransactionHistoryResponseV2,
} from '../../types/TransactionHistory';
import { TransferResult } from '../../types/Transfer';
import { TokenRequirement } from '../../types/Wallet';
import { LocalChatMessage } from '../../utils/agentChat';

export const INVALID_CHAIN_ID = 999 as EvmChainId;

export const UNKNOWN_TOKEN_ADDRESS: Address =
  '0x0000000000000000000000000000000000000001';

export const ALL_EVM_CHAIN_IDS: EvmChainId[] = [
  EvmChainIdMap.Gnosis,
  EvmChainIdMap.Base,
  EvmChainIdMap.Mode,
  EvmChainIdMap.Optimism,
  EvmChainIdMap.Polygon,
  EvmChainIdMap.Robinhood,
];

/** EIP-55 checksummed addresses — safe with `getAddress()` and `isAddress()` */
export const DEFAULT_EOA_ADDRESS: Address =
  '0x1234567890AbcdEF1234567890aBcdef12345678';
export const DEFAULT_SAFE_ADDRESS: Address =
  '0xABcdEFABcdEFabcdEfAbCdefabcdeFABcDEFabCD';
export const SECOND_SAFE_ADDRESS: Address =
  '0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE';
export const POLYGON_SAFE_ADDRESS: Address =
  '0x7a1B537D2F56bbAE9E57CA04bC0E2BfD2e176c2A';
export const BACKUP_SIGNER_ADDRESS: Address =
  '0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa';
export const BACKUP_SIGNER_ADDRESS_2: Address =
  '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB';
export const AGENT_KEY_ADDRESS: Address =
  '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC';

export const GNOSIS_SAFE_ADDRESS: Address =
  '0xE97C17124cd1CD95300E2bE3e207C4B8162A535C';
export const MOCK_BACKUP_OWNER: Address =
  '0x2455556c4bd75975ccFa293B87476Fb0d6CB5524';

export const MOCK_INSTANCE_ADDRESS: Address =
  '0x1111111111111111111111111111111111111111';
export const MOCK_MULTISIG_ADDRESS: Address =
  '0x2222222222222222222222222222222222222222';
export const DEFAULT_STAKING_CONTRACT_ADDRESS: Address =
  '0x3333333333333333333333333333333333333333';
export const SECOND_STAKING_CONTRACT_ADDRESS: Address =
  '0x4444444444444444444444444444444444444444';
export const THIRD_STAKING_CONTRACT_ADDRESS: Address =
  '0x5555555555555555555555555555555555555555';

export const DEFAULT_SERVICE_NFT_TOKEN_ID = 42;
export const DEFAULT_STAKING_PROGRAM_ID: StakingProgramId =
  STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3;
export const SECOND_STAKING_PROGRAM_ID: StakingProgramId =
  STAKING_PROGRAM_IDS.PearlBeta6;
export const DEFAULT_TS_CHECKPOINT = 1_710_000_000;
export const DEFAULT_LIVENESS_PERIOD_S = 86_400;

export const MOCK_TX_HASH_1: `0x${string}` =
  '0xabc123def456abc123def456abc123def456abc123def456abc123def456abc1';
export const MOCK_TX_HASH_2: `0x${string}` =
  '0xdef789abc012def789abc012def789abc012def789abc012def789abc012def7';
export const MOCK_TX_HASH_3: `0x${string}` =
  '0x111222333444555666777888999aaabbbcccdddeeefff000111222333444555666';

export const DEFAULT_MULTICALL_ADDRESS =
  '0xcA11bde05977b3631167028862bE2a173976CA11';

export const TRADER_SERVICE_HASH =
  'bafybeib5hmzpf7cmxyfevq65tk22fjvlothjskw7nacgh4ervgs5mos7ra';
export const MODIUS_SERVICE_HASH =
  'bafybeicrpqmggwurhkxiakuxzuxhdzm2x5zqyfvwcned56eikomkufma4i';

export const TRADER_SERVICE_NAME = 'Trader Agent';
export const MODIUS_SERVICE_NAME = 'Optimus';

export const makeMasterEoa = (
  address: Address = DEFAULT_EOA_ADDRESS,
): MasterEoa => ({
  address,
  type: WALLET_TYPE.EOA,
  owner: WALLET_OWNER.Master,
});

export const makeMasterSafe = (
  evmChainId: EvmChainId,
  address: Address = DEFAULT_SAFE_ADDRESS,
): MasterSafe => ({
  address,
  evmChainId,
  type: WALLET_TYPE.Safe,
  owner: WALLET_OWNER.Master,
});

export const makeMultisigOwners = (
  evmChainId: EvmChainId,
  owners: Address[],
  safeAddress: Address = DEFAULT_SAFE_ADDRESS,
): MultisigOwners => ({
  safeAddress,
  evmChainId,
  owners,
});

export const DEFAULT_SERVICE_CONFIG_ID =
  'sc-aa001122-bb33-cc44-dd55-eeff66778899';
export const MOCK_SERVICE_CONFIG_ID_2 =
  'sc-aa001122-bb33-cc44-dd55-eeff66778890';
export const MOCK_SERVICE_CONFIG_ID_3 =
  'sc-11223344-5566-7788-99aa-bbccddeeff00';
export const MOCK_SERVICE_CONFIG_ID_4 =
  'sc-aabbccdd-eeff-0011-2233-445566778899';

export const SERVICE_PUBLIC_ID_MAP = {
  TRADER: 'valory/trader_pearl:0.1.0',
  OPTIMUS: 'valory/optimus:0.1.0',
  PETT_AI: 'pettaidev/pett_agent:0.1.0',
  MEMOOORR: 'dvilela/memeooorr:0.1.0',
  CONNECT: 'valory/connect:0.1.0',
};

/** A service's `agent_release`, overriding only the repository fields given. */
export const makeAgentRelease = (
  repository: Partial<Service['agent_release']['repository']> = {},
): Service['agent_release'] => ({
  is_aea: true,
  repository: {
    owner: 'valory-xyz',
    name: 'trader',
    version: 'v0.31.7-rc2',
    ...repository,
  },
});

export const makeService = (overrides: Partial<Service> = {}): Service => ({
  service_public_id: 'valory/trader:0.1.0',
  service_config_id: DEFAULT_SERVICE_CONFIG_ID,
  version: 1,
  name: 'Trader Agent',
  description: 'Trader agent for omen prediction markets',
  hash: 'bafybeib5hmzpf7cmxyfevq65tk22fjvlothjskw7nacgh4ervgs5mos7ra',
  hash_history: {},
  agent_release: makeAgentRelease(),
  home_chain: MiddlewareChainMap.GNOSIS,
  keys: [
    {
      address: AGENT_KEY_ADDRESS,
      private_key: 'key',
      ledger: MiddlewareChainMap.ETHEREUM,
    },
  ],
  chain_configs: {},
  env_variables: {},
  deploymentStatus: MiddlewareDeploymentStatusMap.DEPLOYED,
  ...overrides,
});

/** A Connect instance on Polygon with its deployment status, as `useServices` gives them. */
export const makeConnectDeployment = (
  serviceConfigId: string,
  status: MiddlewareDeploymentStatus | undefined,
) => ({
  services: [
    makeService({
      service_config_id: serviceConfigId,
      service_public_id: SERVICE_PUBLIC_ID_MAP.CONNECT,
      home_chain: 'polygon',
      deploymentStatus: status,
    }),
  ],
  allDeployments: { [serviceConfigId]: { status } },
});

/** Builds a chain_configs entry for a single chain. */
export const makeChainConfig = (
  chain: MiddlewareChain,
  overrides: {
    instances?: Address[] | undefined;
    multisig?: Address | undefined;
    token?: number;
    on_chain_state?: number;
    staked?: boolean;
    staking_program_id?: StakingProgramId;
    rpc?: string;
    fund_requirements?: FundRequirements;
  } = {},
) => ({
  [chain]: {
    ledger_config: { rpc: overrides.rpc ?? 'http://localhost', chain },
    chain_data: {
      instances:
        'instances' in overrides
          ? overrides.instances
          : [MOCK_INSTANCE_ADDRESS],
      multisig:
        'multisig' in overrides ? overrides.multisig : MOCK_MULTISIG_ADDRESS,
      token: overrides.token ?? DEFAULT_SERVICE_NFT_TOKEN_ID,
      on_chain_state: overrides.on_chain_state ?? 3,
      staked: overrides.staked ?? true,
      user_params: {
        agent_id: 14,
        cost_of_bond: '10000000000000000',
        fund_requirements: overrides.fund_requirements ?? {},
        nft: 'bafybeig64atqaladigoc3ds4arltdu63wkdrk3gesjfvnfdmz35amv7faq',
        staking_program_id:
          overrides.staking_program_id ?? DEFAULT_STAKING_PROGRAM_ID,
        threshold: 1,
        use_mech_marketplace: true,
        use_staking: true,
      },
    },
  },
});

/** Builds a MiddlewareServiceResponse for a given chain. */
export const makeMiddlewareService = (
  chain: SupportedMiddlewareChain = MiddlewareChainMap.GNOSIS,
  overrides: Partial<MiddlewareServiceResponse> = {},
): MiddlewareServiceResponse => ({
  service_public_id: SERVICE_PUBLIC_ID_MAP.TRADER,
  service_config_id: DEFAULT_SERVICE_CONFIG_ID,
  version: 1,
  name: 'Trader Agent',
  description: 'Trader agent for omen prediction markets',
  hash: 'bafybeib5hmzpf7cmxyfevq65tk22fjvlothjskw7nacgh4ervgs5mos7ra',
  hash_history: {},
  agent_release: {
    is_aea: true,
    repository: { owner: 'valory-xyz', name: 'trader', version: 'v0.31.7-rc2' },
  },
  home_chain: chain,
  keys: [],
  chain_configs: makeChainConfig(chain),
  env_variables: {},
  ...overrides,
});

/**
 * Builds a MiddlewareServiceResponse from an AgentConfig.
 * Callers pass `AGENT_CONFIG[AgentMap.X]` — factories.ts avoids importing
 * config/agents directly (it triggers parseEther via service templates).
 */
export const makeAgentService = (
  agentConfig: Pick<
    AgentConfig,
    'servicePublicId' | 'middlewareHomeChainId' | 'name' | 'description'
  >,
  overrides: Partial<MiddlewareServiceResponse> = {},
): MiddlewareServiceResponse =>
  makeMiddlewareService(agentConfig.middlewareHomeChainId, {
    service_public_id: agentConfig.servicePublicId,
    name: agentConfig.name,
    description: agentConfig.description,
    ...overrides,
  });

/** Public id used by the (multi-chain) Connect agent. */
export const CONNECT_SERVICE_PUBLIC_ID = 'valory/connect:0.1.0';

/**
 * Builds a Connect MiddlewareServiceResponse on a given chain. Connect runs one
 * instance per chain, all sharing the same `service_public_id`.
 */
export const makeConnectService = (
  chain: SupportedMiddlewareChain,
  overrides: Partial<MiddlewareServiceResponse> = {},
): MiddlewareServiceResponse =>
  makeMiddlewareService(chain, {
    service_public_id: CONNECT_SERVICE_PUBLIC_ID,
    name: 'Connect Agent',
    description: 'Connect agent',
    ...overrides,
  });

/** `STAKING_PROGRAMS` with no programme on any chain; spread it, then override a chain. */
export const makeEmptyStakingPrograms = (): Record<
  EvmChainId,
  StakingProgramMap
> =>
  Object.fromEntries(
    Object.values(EvmChainIdMap).map((chainId) => [chainId, {}]),
  ) as Record<EvmChainId, StakingProgramMap>;

/** Creates a StakingProgramConfig for tests (defaults based on PearlBetaMechMarketplace3). */
export const makeStakingProgramConfig = (
  overrides: Partial<StakingProgramConfig> = {},
): StakingProgramConfig =>
  ({
    chainId: EvmChainIdMap.Gnosis,
    name: 'Pearl Beta Mech Marketplace III',
    address: DEFAULT_STAKING_CONTRACT_ADDRESS,
    deprecated: false,
    agentsSupported: [AgentMap.PredictTrader],
    stakingRequirements: { OLAS: 40 },
    id: '0x0000000000000000000000003333333333333333333333333333333333333333',
    ...overrides,
  }) as StakingProgramConfig;

export const makeStakingContractDetails = (
  overrides: Partial<StakingContractDetails> = {},
): StakingContractDetails => ({
  availableRewards: 10,
  maxNumServices: 5,
  serviceIds: [DEFAULT_SERVICE_NFT_TOKEN_ID],
  minimumStakingDuration: DEFAULT_LIVENESS_PERIOD_S,
  minStakingDeposit: 100,
  apy: 12.5,
  olasStakeRequired: 100,
  rewardsPerWorkPeriod: 1,
  epochCounter: 7,
  livenessPeriod: DEFAULT_LIVENESS_PERIOD_S,
  ...overrides,
});

export const makeServiceStakingDetails = (
  overrides: Partial<ServiceStakingDetails> = {},
): ServiceStakingDetails => ({
  serviceStakingStartTime: DEFAULT_TS_CHECKPOINT,
  serviceStakingState: StakingState.Staked,
  ...overrides,
});

/**
 * Deployment payload as returned by the middleware's deployment endpoints.
 *
 * `agent_liveness` is optional there — older middleware builds omit it, and a
 * consumer must read that as "unknown", never as "not alive" — so it is left
 * off by default and passed explicitly by the cases that need it.
 */
export const makeServiceDeployment = (
  overrides: Partial<ServiceDeployment> = {},
): ServiceDeployment => ({
  status: MiddlewareDeploymentStatusMap.DEPLOYED,
  nodes: { agent: [], tendermint: [] },
  healthcheck: {
    agent_health: {},
    is_healthy: true,
    is_tm_healthy: true,
    is_transitioning_fast: false,
    period: 0,
    reset_pause_duration: 0,
    rounds: [],
    seconds_since_last_transition: 0,
  },
  ...overrides,
});

/** Unix seconds of a healthy probe: the agent has answered since this start. */
export const LAST_HEALTHY_AT = 1_760_000_100;

export const makeAgentLiveness = (
  overrides: Partial<AgentLiveness> = {},
): AgentLiveness => ({
  is_alive: true,
  reason: null,
  consecutive_failures: 0,
  last_healthy_at: LAST_HEALTHY_AT,
  restarts_since_last_healthy: 0,
  ...overrides,
});

/**
 * Lightweight BigNumber-like mock for agent service tests.
 * Mimics ethers.BigNumber arithmetic without pulling in the real library.
 */
type MockBN = {
  toNumber: () => number;
  mul: (other: MockBN | number) => MockBN;
  div: (other: MockBN | number) => MockBN;
  add: (other: MockBN | number) => MockBN;
  gt: (other: number) => boolean;
  toString: () => string;
};

const unwrap = (v: MockBN | number): number =>
  typeof v === 'number' ? v : v.toNumber();

export const makeBN = (val: number): MockBN => ({
  toNumber: () => val,
  mul: (other) => makeBN(val * unwrap(other)),
  div: (other) => makeBN(Math.floor(val / unwrap(other))),
  add: (other) => makeBN(val + unwrap(other)),
  gt: (other) => val > other,
  toString: () => `${val}`,
});

type RawBigNumber = {
  _isBigNumber: boolean;
  _hex: string;
};

const toHexBigNumber = (value: number | bigint): RawBigNumber => ({
  _isBigNumber: true,
  _hex: `0x${BigInt(value).toString(16)}`,
});

type RawStakingRewardsInfo = {
  serviceInfo: unknown[];
  livenessPeriod: RawBigNumber;
  livenessRatio: RawBigNumber;
  rewardsPerSecond: RawBigNumber;
  isEligibleForRewards: boolean;
  isAwaitingBaseline: boolean;
  activityThisEpoch: number;
  availableRewardsForEpoch: number;
  accruedServiceStakingRewards: number;
  minimumStakedAmount: number;
  tsCheckpoint: RawBigNumber;
};

export const makeRawStakingRewardsInfo = (
  overrides: Partial<RawStakingRewardsInfo> = {},
): RawStakingRewardsInfo => ({
  serviceInfo: [],
  livenessPeriod: toHexBigNumber(DEFAULT_LIVENESS_PERIOD_S),
  livenessRatio: toHexBigNumber(1),
  rewardsPerSecond: toHexBigNumber(1),
  isEligibleForRewards: true,
  isAwaitingBaseline: false,
  activityThisEpoch: 1,
  availableRewardsForEpoch: 1,
  accruedServiceStakingRewards: 0.5,
  minimumStakedAmount: 50,
  tsCheckpoint: toHexBigNumber(DEFAULT_TS_CHECKPOINT),
  ...overrides,
});

export const makeStakingRewardsInfo = (
  overrides: Partial<StakingRewardsInfo> = {},
): StakingRewardsInfo => ({
  serviceInfo: [],
  livenessPeriod: toHexBigNumber(DEFAULT_LIVENESS_PERIOD_S),
  livenessRatio: toHexBigNumber(1),
  rewardsPerSecond: toHexBigNumber(1),
  isEligibleForRewards: true,
  isAwaitingBaseline: false,
  activityThisEpoch: 1,
  availableRewardsForEpoch: 1,
  accruedServiceStakingRewards: 0.5,
  minimumStakedAmount: 50,
  tsCheckpoint: DEFAULT_TS_CHECKPOINT,
  ...overrides,
});

/**
 * Builds the `activity_goal` block an agent writes into `agent_performance.json`,
 * defaulting to the current epoch (`period_start = DEFAULT_TS_CHECKPOINT`), not met.
 */
export const makeActivityGoal = (
  overrides: Partial<ActivityGoal> = {},
): ActivityGoal => ({
  unit: 'trades',
  target: 8,
  progress: 3,
  is_met: false,
  period_start: DEFAULT_TS_CHECKPOINT,
  last_met_at: null,
  updated_at: DEFAULT_TS_CHECKPOINT + 60,
  ...overrides,
});

// Local type — not exported from source (GraphQL response shape)
type RewardsHistoryEntry = {
  id: string;
  epoch: string;
  contractAddress: string;
  rewardAmount: string;
  checkpointedAt: string | null;
  blockTimestamp: string;
  blockNumber: string;
  transactionHash: string;
  checkpoint: {
    epochLength: string;
    availableRewards: string;
  } | null;
};

export const makeRewardsHistoryEntry = (
  overrides: Partial<RewardsHistoryEntry> = {},
): RewardsHistoryEntry => ({
  id: 'checkpoint-1',
  epoch: '1',
  contractAddress: DEFAULT_STAKING_CONTRACT_ADDRESS,
  rewardAmount: '1000000000000000000',
  checkpointedAt: `${DEFAULT_TS_CHECKPOINT}`,
  blockTimestamp: `${DEFAULT_TS_CHECKPOINT + DEFAULT_LIVENESS_PERIOD_S}`,
  blockNumber: '100',
  transactionHash: MOCK_TX_HASH_1,
  checkpoint: {
    epochLength: `${DEFAULT_LIVENESS_PERIOD_S}`,
    availableRewards: '1000000000000000000',
  },
  ...overrides,
});

export const makeRewardsHistoryServiceResponse = ({
  latestStakingContract = DEFAULT_STAKING_CONTRACT_ADDRESS,
  rewardsHistory = [makeRewardsHistoryEntry()],
  serviceId = `${DEFAULT_SERVICE_NFT_TOKEN_ID}`,
}: {
  latestStakingContract?: string | null;
  rewardsHistory?: RewardsHistoryEntry[];
  serviceId?: string;
} = {}) => ({
  service: {
    id: serviceId,
    latestStakingContract,
    rewardsHistory,
  },
});

// --- Auto-run AgentMeta factory ---

/**
 * Builds an AgentMeta for auto-run tests.
 *
 * NOTE: `agentConfig` must be passed by the caller (e.g. `AGENT_CONFIG[agentType]`).
 * We cannot import AGENT_CONFIG here because it triggers `parseEther` and staking
 * program imports, creating circular dependencies in agent service tests.
 */
export const makeAutoRunAgentMeta = (
  agentType: AgentType,
  agentConfig: AgentConfig,
  serviceConfigId: string = DEFAULT_SERVICE_CONFIG_ID,
) => ({
  agentType,
  agentConfig,
  service: makeService({ service_config_id: serviceConfigId }),
  serviceConfigId,
  chainId: agentConfig.evmHomeChainId,
  stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
  multisig: MOCK_MULTISIG_ADDRESS,
  serviceNftTokenId: DEFAULT_SERVICE_NFT_TOKEN_ID,
});

// --- Complete agent setup factories ---

export const makeOlasRequirement = (): TokenRequirement => ({
  symbol: 'OLAS',
  amount: 100,
  iconSrc: '/tokens/olas-icon.png',
});

export const makeUsdceRequirement = (): TokenRequirement => ({
  symbol: 'USDC.e',
  amount: 50,
  iconSrc: '/tokens/usdc-icon.png',
});

export const makeOlasBalance = (balance: number): WalletBalance => ({
  walletAddress: DEFAULT_EOA_ADDRESS,
  evmChainId: EvmChainIdMap.Polygon,
  symbol: 'OLAS',
  isNative: false,
  balance,
  balanceString: String(balance),
});

export const makeUsdceBalance = (balance: number): WalletBalance => ({
  walletAddress: DEFAULT_EOA_ADDRESS,
  evmChainId: EvmChainIdMap.Polygon,
  symbol: 'USDC.e',
  isNative: false,
  balance,
  balanceString: String(balance),
});

// --- Achievement factories ---

/** Bet ID: transaction hash + position suffix (Polymarket format) */
export const MOCK_BET_ID = `${MOCK_TX_HASH_1}f7080000` as `0x${string}`;

export const MOCK_MARKET_ID = '0x5Cd1f40b82F3e3b1DD1BCaF916245AbcDEF12345';

export const MOCK_ACHIEVEMENT_ID = 'ach-polystrat-payout-001';

/**
 * Realistic polystrat payout achievement based on a real Polymarket
 * USDC.e bet settlement (2.50 wagered → 5.32 payout ≈ 2.13× multiplier).
 * Achievements are shown when the multiplier exceeds 1.5×.
 */
export const makePolystratPayoutAchievement = (
  overrides: Partial<AchievementWithConfig> = {},
): AchievementWithConfig => ({
  achievement_id: MOCK_ACHIEVEMENT_ID,
  achievement_type: ACHIEVEMENT_TYPE.POLYSTRAT_PAYOUT,
  acknowledgement_timestamp: 0,
  acknowledged: false,
  title: '2.13× Payout',
  description: 'Your prediction paid off with a 2.13× return',
  timestamp: 1772668800,
  data: {
    id: MOCK_BET_ID,
    prediction_side: 'Yes',
    bet_amount: 2.5,
    status: 'settled',
    net_profit: 2.82,
    total_payout: 5.32,
    created_at: '2026-03-05T14:00:00Z',
    settled_at: '2026-03-07T09:31:17Z',
    transaction_hash: MOCK_TX_HASH_1,
    market: {
      id: MOCK_MARKET_ID,
      title: 'Will ETH hit $5,000 by March 2026?',
      external_url: `https://polymarket.com/event/${MOCK_MARKET_ID}`,
    },
  },
  serviceConfigId: DEFAULT_SERVICE_CONFIG_ID,
  ...overrides,
});

export const MOCK_OMENSTRAT_ACHIEVEMENT_ID = 'ach-omenstrat-payout-001';

/**
 * Omen bet ids are the transaction hash followed by a 4-byte log index.
 */
export const MOCK_OMEN_BET_ID = `${MOCK_TX_HASH_1}0000000f` as `0x${string}`;

export const makeOmenstratPayoutAchievement = (
  overrides: Partial<AchievementWithConfig> = {},
): AchievementWithConfig => {
  const { data } = makePolystratPayoutAchievement();
  return makePolystratPayoutAchievement({
    achievement_id: MOCK_OMENSTRAT_ACHIEVEMENT_ID,
    achievement_type: ACHIEVEMENT_TYPE.OMENSTRAT_PAYOUT,
    title: 'High ROI on bet!',
    description:
      'My Omenstrat agent just made 2.4× ROI on Omen Markets! 🚀\n\nCheck it out👇\n{achievement_url}',
    timestamp: 1790000000,
    data: {
      ...data,
      id: MOCK_OMEN_BET_ID,
      prediction_side: 'yes',
      bet_amount: 2,
      status: 'won',
      net_profit: 2.8,
      total_payout: 4.8,
      created_at: '2026-09-29T10:00:00Z',
      settled_at: '2026-09-30T08:00:00Z',
      market: {
        ...data.market,
        title: 'Does Google have the best AI model end of January?',
        external_url: `https://predict.olas.network/questions/${MOCK_MARKET_ID}`,
      },
    },
    ...overrides,
  });
};

export const makeInsufficientGasError = (
  overrides: Partial<InsufficientGasErrorBody> = {},
): InsufficientGasErrorBody => ({
  error_code: ERROR_CODE.INSUFFICIENT_SIGNER_GAS,
  chain: MiddlewareChainMap.GNOSIS,
  prefill_amount_wei: '750000000000000000',
  ...overrides,
});

/** The body of the four money routes. */
export const makeTransferResult = (
  overrides: Partial<TransferResult> = {},
): TransferResult => ({
  outcome: 'sent',
  error: null,
  transfers: [
    {
      chain: MiddlewareChainMap.GNOSIS,
      token: AddressZero,
      tx_hash: MOCK_TX_HASH_1,
    },
  ],
  ...overrides,
});

export const makeAgentIssue = (
  overrides: Partial<AgentIssue> = {},
): AgentIssue => ({
  code: 'polymarket_unreachable',
  title: "Can't reach Polymarket",
  description: 'Polystrat cannot connect to Polymarket from this network.',
  ...overrides,
});

export const makeFailedPrestartCheck = (
  issues: AgentIssue[] = [makeAgentIssue()],
): Extract<PrestartCheckResult, { status: 'failed' }> => ({
  status: 'failed',
  issues,
});

// --- Transaction history factories (VLOP-73) ---

export const MOCK_OLAS_TOKEN_ADDRESS: Address =
  '0xcE11e14225575945b8E6Dc0D4F2dD4C570f79d9f';
export const MOCK_USDC_E_TOKEN_ADDRESS: Address =
  '0x2a22f9c3b484c3629090FeED35F17Ff8F88f76F0';

export const makeFundsMovement = (
  overrides: Partial<FundsMovement> = {},
): FundsMovement => ({
  id: `${MOCK_TX_HASH_1}-0`,
  category: 'MASTER_FUNDING_IN',
  source: 'RAW_TRANSFER',
  token: null,
  amount: '1000000000000000000',
  from: DEFAULT_EOA_ADDRESS,
  to: DEFAULT_SAFE_ADDRESS,
  blockTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
  transactionHash: MOCK_TX_HASH_1,
  agentSafe: null,
  ...overrides,
});

export const makeAgentFundingEvent = (
  overrides: Partial<AgentFundingEvent> = {},
): AgentFundingEvent => {
  const txHash = overrides.txHash ?? MOCK_TX_HASH_2;
  return {
    id: `${txHash}-${DEFAULT_SAFE_ADDRESS}-42`.toLowerCase(),
    txHash,
    blockTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
    totalNativeAmount: '0',
    totalOlasAmount: '0',
    transfers: [
      makeFundsMovement({
        id: `${txHash}-0`,
        category: 'MASTER_TO_AGENT',
        token: MOCK_USDC_E_TOKEN_ADDRESS,
        amount: '5000000',
        from: DEFAULT_SAFE_ADDRESS,
        to: MOCK_MULTISIG_ADDRESS,
        transactionHash: txHash,
        agentSafe: {
          id: MOCK_MULTISIG_ADDRESS,
          service: { id: '42', agentIds: [25] },
        },
      }),
    ],
    ...overrides,
  };
};

export const makeMasterSafeEntity = (
  overrides: Partial<MasterSafeEntity> = {},
): MasterSafeEntity => ({
  id: DEFAULT_SAFE_ADDRESS,
  masterEoa: DEFAULT_EOA_ADDRESS,
  owners: [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS],
  threshold: '1',
  historyFloorBlock: '34999999',
  historyFloorTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
  ...overrides,
});

export const makeSubgraphMeta = (
  overrides: Partial<SubgraphMeta> = {},
): SubgraphMeta => ({
  block: { number: 35_000_000, timestamp: DEFAULT_TS_CHECKPOINT },
  hasIndexingErrors: false,
  ...overrides,
});

export const makeTransactionHistoryResponse = (
  overrides: Partial<TransactionHistoryResponse> = {},
): TransactionHistoryResponse => ({
  masterSafe: makeMasterSafeEntity(),
  fundsMovements: [],
  agentFundingEvents: [],
  _meta: makeSubgraphMeta(),
  ...overrides,
});

// --- v2 (subgraph v0.0.7) raw-response factories ----------------------------
// Field values mirror real Base deployment responses. NB: v2 Service.id is
// registry Bytes unrelated to the numeric id (deliberately mismatched here so
// code reading `.id` instead of `.serviceId` fails tests).
export const makeServiceRefV2 = (
  overrides: Partial<ServiceRefV2> = {},
): ServiceRefV2 => ({
  id: '0x7802',
  serviceId: '42',
  agentIds: [25],
  ...overrides,
});

export const makeFundsMovementV2 = (
  overrides: Partial<FundsMovementV2> = {},
): FundsMovementV2 => ({
  id: `${MOCK_TX_HASH_1}-0`,
  category: 'MASTER_FUNDING_IN',
  source: 'RAW_TRANSFER',
  token: null,
  amount: '1000000000000000000',
  from: DEFAULT_EOA_ADDRESS,
  to: DEFAULT_SAFE_ADDRESS,
  blockTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
  transactionHash: MOCK_TX_HASH_1,
  agentSafe: null,
  ...overrides,
});

export const makeBondMovementV2 = (
  overrides: Partial<BondMovementV2> = {},
): BondMovementV2 => ({
  ...makeFundsMovementV2({
    id: `${MOCK_TX_HASH_2}-0`,
    category: 'SERVICE_BOND_DEPOSIT',
    token: MOCK_OLAS_TOKEN_ADDRESS,
    amount: '2500000000000000000000',
    from: DEFAULT_SAFE_ADDRESS,
    transactionHash: MOCK_TX_HASH_2,
    service: makeServiceRefV2(),
  }),
  bondType: 'AGENT_BOND',
  ...overrides,
});

export const makeAgentFundingEventV2 = (
  overrides: Partial<AgentFundingEventV2> = {},
): AgentFundingEventV2 => {
  const txHash = overrides.txHash ?? MOCK_TX_HASH_2;
  return {
    id: `${txHash}-${DEFAULT_SAFE_ADDRESS}-42`.toLowerCase(),
    txHash,
    blockTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
    totalNativeAmount: '0',
    totalOlasAmount: '0',
    transfers: [
      makeFundsMovementV2({
        id: `${txHash}-0`,
        category: 'MASTER_TO_AGENT',
        token: MOCK_USDC_E_TOKEN_ADDRESS,
        amount: '5000000',
        from: DEFAULT_SAFE_ADDRESS,
        to: MOCK_MULTISIG_ADDRESS,
        transactionHash: txHash,
        agentSafe: {
          id: MOCK_MULTISIG_ADDRESS,
          service: makeServiceRefV2(),
        },
      }),
    ],
    ...overrides,
  };
};

export const makeAgentFundingEventHeaderV2 = (
  overrides: Partial<AgentFundingEventHeaderV2> = {},
): AgentFundingEventHeaderV2 => {
  const { transfers: _transfers, ...header } =
    makeAgentFundingEventV2(overrides);
  return header;
};

export const makeAgentFundingLegV2 = (
  eventId: string,
  overrides: Partial<FundsMovementV2> = {},
): AgentFundingLegV2 => ({
  ...makeAgentFundingEventV2().transfers[0],
  ...overrides,
  agentFundingEvent: { id: eventId },
});

export const makeTransactionHistoryResponseV2 = (
  overrides: Partial<TransactionHistoryResponseV2> = {},
): TransactionHistoryResponseV2 => ({
  masterSafe: makeMasterSafeEntity(),
  fundsMovements: [],
  bondMovements: [],
  agentFundingEvents: [],
  agentFundingLegs: [],
  _meta: makeSubgraphMeta(),
  ...overrides,
});

export const makeAgentTransactionHistoryResponseV2 = (
  overrides: Partial<AgentTransactionHistoryResponseV2> = {},
): AgentTransactionHistoryResponseV2 => ({
  fundsMovements: [],
  _meta: makeSubgraphMeta(),
  ...overrides,
});

// --- sqd (SQD squid, OpenReader) raw-response factories ---------------------
// Rows reuse the v2 factories (the squid ships the v2 entity shape); only the
// wrapper's meta differs. Values mirror the live Polygon squid: BigInts are
// decimal strings. The defaults map onto makeSubgraphMeta() exactly.
export const makeIndexerStatus = (
  overrides: Partial<IndexerStatus> = {},
): IndexerStatus => ({
  blockNumber: '35000000',
  blockTimestamp: `${DEFAULT_TS_CHECKPOINT}`,
  ...overrides,
});

export const makeTransactionHistoryResponseSqd = (
  overrides: Partial<TransactionHistoryResponseSqd> = {},
): TransactionHistoryResponseSqd => ({
  masterSafe: makeMasterSafeEntity(),
  fundsMovements: [],
  bondMovements: [],
  agentFundingEvents: [],
  indexerStatus: makeIndexerStatus(),
  ...overrides,
});

export const makeAgentTransactionHistoryResponseSqd = (
  overrides: Partial<AgentTransactionHistoryResponseSqd> = {},
): AgentTransactionHistoryResponseSqd => ({
  fundsMovements: [],
  indexerStatus: makeIndexerStatus(),
  ...overrides,
});

/**
 * Post-setup questionnaire state (OPE-1899). Defaults to "never triggered" — the state a fresh
 * account is in — so a case only names the field it is actually about.
 */
export const makeOnboardingSurveyState = (
  overrides: Partial<OnboardingSurveyState> = {},
): OnboardingSurveyState => ({ ...overrides });

/**
 * A hydrated `PearlStore`. Passing `{}` matters: `StoreProvider` leaves `storeState` undefined
 * until hydration, and the survey must do nothing at all in that window.
 */
export const makePearlStore = (
  overrides: Partial<PearlStore> = {},
): PearlStore => ({ ...overrides });

/**
 * Stand-in for `window.electronAPI`. Covers every path ElectronApiProvider
 * resolves non-silently — omitting one makes the provider throw on render.
 */
export const makeElectronApiMock = () => ({
  getAppVersion: jest.fn(),
  getOsInfo: jest.fn(),
  setIsAppLoaded: jest.fn(),
  closeApp: jest.fn(),
  minimizeApp: jest.fn(),
  setTrayIcon: jest.fn(),
  ipcRenderer: {
    send: jest.fn(),
    on: jest.fn(),
    invoke: jest.fn(),
    removeListener: jest.fn(),
  },
  store: {
    store: jest.fn(),
    get: jest.fn(),
    set: jest.fn(),
    delete: jest.fn(),
    clear: jest.fn(),
  },
  showNotification: jest.fn(),
  saveLogs: jest.fn(),
  saveLogsForSupport: jest.fn(),
  cleanupSupportLogs: jest.fn(),
  readFile: jest.fn(),
  openPath: jest.fn(),
  web3AuthWindow: {
    show: jest.fn(),
    close: jest.fn(),
    authSuccess: jest.fn(),
  },
  connect: {
    startSession: jest.fn(),
    getSettings: jest.fn(),
  },
  agentUi: {
    setBounds: jest.fn(),
    close: jest.fn(),
  },
  web3AuthSwapOwnerWindow: {
    show: jest.fn(),
    close: jest.fn(),
    swapSuccess: jest.fn(),
    swapFailure: jest.fn(),
  },
  termsAndConditionsWindow: {
    show: jest.fn(),
  },
  logEvent: jest.fn(),
  nextLogError: jest.fn(),
});

// ---------------------------------------------------------------------------
// Funding run (shape of `FundingRunManager.run_json` in the middleware)
// ---------------------------------------------------------------------------

export const FUNDING_RUN_NATIVE: Address =
  '0x0000000000000000000000000000000000000000';
export const FUNDING_RUN_BASE_USDC: Address =
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const FUNDING_RUN_POLYGON_OLAS: Address =
  '0xFEF5d947472e72Efbb2E388c730B7428406F2F95';
export const FUNDING_RUN_POLYGON_PUSD: Address =
  '0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB';

export const makeFundingRunStep = (
  overrides: Partial<FundingRunStep> = {},
): FundingRunStep => ({
  id: 'receive',
  kind: 'RECEIVE',
  status: 'PENDING',
  token: FUNDING_RUN_BASE_USDC,
  amount: '15000000',
  explorer_link: null,
  started_at: null,
  finished_at: null,
  is_slow: false,
  visible: true,
  ...overrides,
});

/** A Polystrat onboarding run funded with USDC on Base, awaiting its deposit. */
export const makeFundingRun = (
  overrides: Partial<FundingRun> = {},
): FundingRun => ({
  id: 'fr-3f2a0000-0000-4000-8000-000000000000',
  mode: 'onboard',
  status: 'AWAITING_DEPOSIT',
  source: {
    chain: 'base',
    token: FUNDING_RUN_BASE_USDC,
    symbol: 'USDC',
    decimals: 6,
    deposit_address: DEFAULT_EOA_ADDRESS,
  },
  destination: { chain: 'polygon', wallet: 'master_safe' },
  // The middleware sends a service only for onboarding runs.
  service_config_id:
    (overrides.mode ?? 'onboard') === 'onboard' ? 'sc-1' : null,
  backup_owner: null,
  quote: {
    required_amount: '15000000',
    received_amount: '0',
    outstanding_amount: '15000000',
    quoted_at: 1790592071,
    next_refresh_at: 1790592251,
    leftover_symbol: 'POL',
    exact: false,
  },
  quote_message: null,
  to_receive: [
    {
      token: FUNDING_RUN_NATIVE,
      symbol: 'POL',
      amount: '6000000000000000000',
    },
    {
      token: FUNDING_RUN_POLYGON_OLAS,
      symbol: 'OLAS',
      amount: '40000000000000000000',
    },
    { token: FUNDING_RUN_POLYGON_PUSD, symbol: 'pUSD', amount: '10000000' },
  ],
  steps: [
    makeFundingRunStep(),
    makeFundingRunStep({
      id: 'bridge',
      kind: 'BRIDGE',
      token: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
      amount: '14800000',
    }),
    makeFundingRunStep({
      id: 'native',
      kind: 'NATIVE',
      token: FUNDING_RUN_NATIVE,
      amount: '6000000000000000000',
    }),
    makeFundingRunStep({
      id: `swap:${FUNDING_RUN_POLYGON_OLAS}`,
      kind: 'SWAP',
      token: FUNDING_RUN_POLYGON_OLAS,
      amount: '40000000000000000000',
    }),
    makeFundingRunStep({
      id: 'safe',
      kind: 'SAFE_AND_TRANSFER',
      token: null,
      amount: null,
      visible: false,
    }),
    makeFundingRunStep({
      id: 'clear_delegation',
      kind: 'CLEAR_DELEGATION',
      token: null,
      amount: null,
      visible: false,
    }),
  ],
  error: null,
  price_stop: null,
  ...overrides,
});

// ---------------------------------------------------------------------------
// Agent chat: feed.jsonl lines, chat replies and session messages
// ---------------------------------------------------------------------------

export const DEFAULT_CHAT_CLIENT_ID = 'client-1';

/** `ts` follows `id`, so entries made in id order are also in time order. */
export const makeFeedEvent = (
  id: number,
  overrides: Partial<FeedEventEntry> = {},
): FeedEventEntry => ({
  id,
  ts: 1_760_000_000 + id,
  kind: 'event',
  title: 'Placed a trade',
  fields: [],
  ...overrides,
});

export const makeFeedUserMessage = (
  id: number,
  overrides: Partial<FeedUserMessageEntry> = {},
): FeedUserMessageEntry => ({
  id,
  ts: 1_760_000_000 + id,
  kind: 'message',
  role: 'user',
  text: `message ${id}`,
  client_id: DEFAULT_CHAT_CLIENT_ID,
  ...overrides,
});

export const makeFeedAgentMessage = (
  id: number,
  overrides: Partial<FeedAgentMessageEntry> = {},
): FeedAgentMessageEntry => ({
  id,
  ts: 1_760_000_000 + id,
  kind: 'message',
  role: 'agent',
  text: `reply ${id}`,
  ...overrides,
});

/** A 200 from `POST /chat`: the user's line and the agent's answer to it. */
export const makeChatReply = (
  clientId: string = DEFAULT_CHAT_CLIENT_ID,
): ChatReply => ({
  message: makeFeedUserMessage(10, { text: 'Why?', client_id: clientId }),
  reply: makeFeedAgentMessage(11, { text: 'Because.', client_id: clientId }),
});

/** A chat hand-off's launch that opened Codex CLI, as Connect reports it. */
export const makeConnectChatLaunch = (
  overrides: Partial<ConnectChatLaunch> = {},
): ConnectChatLaunch => ({
  launched: true,
  harness: 'codex_cli',
  requested: 'codex_cli',
  ...overrides,
});

/** `makeChatReply` whose agent line carries `launch`, as served. */
export const makeChatReplyWithLaunch = (
  launch: unknown,
  clientId: string = DEFAULT_CHAT_CLIENT_ID,
): ChatReply => {
  const reply = makeChatReply(clientId);
  return {
    ...reply,
    reply: { ...reply.reply, launch } as ChatReply['reply'],
  };
};

export const makeLocalChatMessage = (
  overrides: Partial<LocalChatMessage> = {},
): LocalChatMessage => ({
  client_id: DEFAULT_CHAT_CLIENT_ID,
  text: 'Why?',
  ts: 1_760_000_100,
  sentAt: 1_760_000_100_000,
  state: 'pending',
  ...overrides,
});

/** Current balances on Gnosis, unless overridden. */
export const makeBalanceStatus = (
  overrides: Partial<BalanceStatus> = {},
): BalanceStatus => ({
  status: 'fresh',
  readAt: new Date(2026, 6, 7, 14, 2).getTime(),
  chainName: 'Gnosis',
  isLoading: false,
  ...overrides,
});
