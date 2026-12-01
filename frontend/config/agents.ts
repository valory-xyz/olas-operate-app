import { formatUnits } from 'ethers/lib/utils';
import { entries } from 'lodash';

import {
  EvmChainIdMap,
  MiddlewareChainMap,
  NO_STAKING_PROGRAM_ID,
  STAKING_PROGRAM_IDS,
  SupportedMiddlewareChain,
} from '@/constants';
import { AgentMap, AgentType } from '@/constants/agent';
import {
  BASIUS_SERVICE_TEMPLATE,
  MODIUS_SERVICE_TEMPLATE,
  OPTIMUS_SERVICE_TEMPLATE,
} from '@/constants/serviceTemplates';
import { CONNECT_SERVICE_TEMPLATE } from '@/constants/serviceTemplates/service/connect';
import { PREDICT_POLYMARKET_SERVICE_TEMPLATE } from '@/constants/serviceTemplates/service/trader';
import { X402_ENABLED_FLAGS } from '@/constants/x402';
import { AgentsFunBaseService } from '@/service/agents/AgentsFunBase';
import { BasiusService } from '@/service/agents/Basius';
import { ConnectService } from '@/service/agents/Connect';
import { ModiusService } from '@/service/agents/Modius';
import { OptimismService } from '@/service/agents/Optimism';
import { PettAiService } from '@/service/agents/PettAi';
import { Polystrat } from '@/service/agents/Polystrat';
import { PredictTraderService } from '@/service/agents/PredictTrader';
import { Address } from '@/types/Address';
import { AgentConfig } from '@/types/Agent';

import {
  ARBITRUM_TOKEN_CONFIG,
  BASE_TOKEN_CONFIG,
  CELO_TOKEN_CONFIG,
  MODE_TOKEN_CONFIG,
  OPTIMISM_TOKEN_CONFIG,
  POLYGON_TOKEN_CONFIG,
  ROBINHOOD_TOKEN_CONFIG,
  TokenConfig,
  TokenSymbolMap,
} from './tokens';

const getModiusUsdcConfig = () => {
  const modiusFundRequirements =
    MODIUS_SERVICE_TEMPLATE.configurations[MiddlewareChainMap.MODE]
      ?.fund_requirements;
  const modiusUsdcConfig = MODE_TOKEN_CONFIG[TokenSymbolMap.USDC];

  if (!modiusUsdcConfig) {
    throw new Error('Modius USDC config not found');
  }

  const usdcSafeRequirement =
    modiusFundRequirements?.[modiusUsdcConfig.address as Address]?.safe || 0;
  return Number(formatUnits(usdcSafeRequirement, modiusUsdcConfig.decimals));
};

const getOptimusUsdcConfig = () => {
  const optimusFundRequirements =
    OPTIMUS_SERVICE_TEMPLATE.configurations[MiddlewareChainMap.OPTIMISM]
      ?.fund_requirements;
  const optimusUsdcConfig = OPTIMISM_TOKEN_CONFIG[TokenSymbolMap.USDC];

  if (!optimusUsdcConfig) {
    throw new Error('Optimus USDC config not found');
  }

  const usdcSafeRequirement =
    optimusFundRequirements?.[optimusUsdcConfig.address as Address]?.safe || 0;

  return Number(formatUnits(usdcSafeRequirement, optimusUsdcConfig.decimals));
};

const getBasiusUsdcConfig = () => {
  const basiusFundRequirements =
    BASIUS_SERVICE_TEMPLATE.configurations[MiddlewareChainMap.BASE]
      ?.fund_requirements;
  const basiusUsdcConfig = BASE_TOKEN_CONFIG[TokenSymbolMap.USDC];

  if (!basiusUsdcConfig) {
    throw new Error('Basius USDC config not found');
  }

  const usdcSafeRequirement =
    basiusFundRequirements?.[basiusUsdcConfig.address as Address]?.safe || 0;
  return Number(formatUnits(usdcSafeRequirement, basiusUsdcConfig.decimals));
};

const getPolystratPusdConfig = () => {
  const polystratFundRequirements =
    PREDICT_POLYMARKET_SERVICE_TEMPLATE.configurations[
      MiddlewareChainMap.POLYGON
    ]?.fund_requirements;
  const polystratPusdConfig = POLYGON_TOKEN_CONFIG[TokenSymbolMap.pUSD];

  if (!polystratPusdConfig) {
    throw new Error('Polystrat pUSD config not found');
  }

  const pusdSafeRequirement =
    polystratFundRequirements?.[polystratPusdConfig.address as Address]?.safe ||
    0;

  return Number(formatUnits(pusdSafeRequirement, polystratPusdConfig.decimals));
};

/**
 * Connect's stablecoin safe requirement on a chain, read back from the
 * service template so the onboarding table and the template cannot drift.
 */
const getConnectStablecoinConfig = (
  middlewareChain: SupportedMiddlewareChain,
  tokenConfig: TokenConfig | undefined,
) => {
  const fundRequirements =
    CONNECT_SERVICE_TEMPLATE.configurations[middlewareChain]?.fund_requirements;

  if (!tokenConfig) {
    throw new Error(`Connect ${middlewareChain} stablecoin config not found`);
  }

  const safeRequirement =
    fundRequirements?.[tokenConfig.address as Address]?.safe || 0;
  return Number(formatUnits(safeRequirement, tokenConfig.decimals));
};

export const AGENT_CONFIG: {
  [_key in AgentType]: AgentConfig;
} = {
  [AgentMap.PredictTrader]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    hasAgentChat: true,
    canRunWhileEvicted: true,
    canReportNoMarketsLeft: true,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.PredictTrader],
    name: 'Predict Trader',
    evmHomeChainId: EvmChainIdMap.Gnosis,
    middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    agentIds: [14, 25],
    defaultStakingProgramId: STAKING_PROGRAM_IDS.OmenstratVIII,
    serviceApi: PredictTraderService,
    displayName: 'Omenstrat',
    description: 'Participates in prediction markets.',
    hasExternalFunds: true,
    doesChatUiRequireApiKey: true,
    category: 'Prediction Markets',
    defaultBehavior:
      'Adopting a conservative strategy with small, high-confidence trades.',
    servicePublicId: 'valory/trader_pearl:0.1.0',
    erc20Tokens: [TokenSymbolMap['USDC.e'], TokenSymbolMap.WXDAI],
  },
  [AgentMap.Polystrat]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    hasAgentChat: true,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.Polystrat],
    name: 'Polystrat',
    evmHomeChainId: EvmChainIdMap.Polygon,
    middlewareHomeChainId: MiddlewareChainMap.POLYGON,
    agentIds: [86],
    additionalRequirements: {
      [EvmChainIdMap.Polygon]: {
        [TokenSymbolMap.pUSD]: getPolystratPusdConfig(),
      },
    },
    defaultStakingProgramId: STAKING_PROGRAM_IDS.PolystratVII,
    serviceApi: Polystrat,
    displayName: 'Polystrat',
    description: 'Participates in prediction markets on Polymarket.',
    hasExternalFunds: true,
    doesChatUiRequireApiKey: true,
    category: 'Prediction Markets',
    defaultBehavior:
      'Trade sizes adapt to market conditions and agent confidence.',
    servicePublicId: 'valory/polymarket_trader:0.1.0',
    isGeoLocationRestricted: true,
    erc20Tokens: [TokenSymbolMap.USDC, TokenSymbolMap.pUSD],
  },
  [AgentMap.Optimus]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    hasAgentChat: true,
    isComingSoon: false,
    isAddingNewBlocked: true,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.Optimus],
    name: 'Optimus agent',
    evmHomeChainId: EvmChainIdMap.Optimism,
    middlewareHomeChainId: MiddlewareChainMap.OPTIMISM,
    agentIds: [40],
    additionalRequirements: {
      [EvmChainIdMap.Optimism]: {
        [TokenSymbolMap.USDC]: getOptimusUsdcConfig(),
      },
    },
    defaultStakingProgramId: STAKING_PROGRAM_IDS.OptimusIV,
    serviceApi: OptimismService,
    displayName: 'Optimus',
    description:
      'Invests crypto assets for you and grows your portfolio on Optimus network.',
    hasExternalFunds: true,
    doesChatUiRequireApiKey: true,
    category: 'DeFi',
    defaultBehavior:
      'Conservative volatile exposure across DEXs and lending markets with advanced functionalities enabled.',
    servicePublicId: 'valory/optimus:0.1.0',
    erc20Tokens: [TokenSymbolMap.USDC],
  },
  [AgentMap.Basius]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    hasAgentChat: true,
    isComingSoon: false,
    isAddingNewBlocked: false,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.Basius],
    name: 'Basius agent',
    evmHomeChainId: EvmChainIdMap.Base,
    middlewareHomeChainId: MiddlewareChainMap.BASE,
    // Olas Registry agent ID 115:
    // https://marketplace.olas.network/ethereum/ai-agents/115
    agentIds: [115],
    additionalRequirements: {
      [EvmChainIdMap.Base]: {
        [TokenSymbolMap.USDC]: getBasiusUsdcConfig(),
      },
    },
    defaultStakingProgramId: STAKING_PROGRAM_IDS.BasiusIV,
    serviceApi: BasiusService,
    displayName: 'Basius',
    description:
      'An autonomous AI agent that intelligently manages your DeFi assets on Base.',
    hasExternalFunds: true,
    doesChatUiRequireApiKey: true,
    category: 'DeFi',
    defaultBehavior:
      'Conservative volatile exposure across DEXs and lending markets with advanced functionalities enabled.',
    servicePublicId: 'valory/basius:0.1.0',
    erc20Tokens: [TokenSymbolMap.USDC],
  },
  [AgentMap.AgentsFun]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    isUnderConstruction: false,
    isComingSoon: false,
    isAddingNewBlocked: true,
    isPhasedOut: true,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.AgentsFun],
    name: 'Agents.fun',
    evmHomeChainId: EvmChainIdMap.Base,
    middlewareHomeChainId: MiddlewareChainMap.BASE,
    agentIds: [43],
    defaultStakingProgramId: STAKING_PROGRAM_IDS.AgentsFun1,
    serviceApi: AgentsFunBaseService,
    displayName: 'Agents.fun',
    description:
      'Autonomously posts to Twitter, creates and trades memecoins, and interacts with other agents. Agent is operating on Base chain.',
    hasExternalFunds: false,
    doesChatUiRequireApiKey: false,
    defaultBehavior: 'Autonomously posts to X based on the provided persona.',
    servicePublicId: 'dvilela/memeooorr:0.1.0',
    erc20Tokens: [TokenSymbolMap.USDC],
  },
  [AgentMap.Modius]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    isUnderConstruction: true,
    isComingSoon: false,
    requiresSetup: true,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.Modius],
    name: 'Modius agent',
    evmHomeChainId: EvmChainIdMap.Mode,
    agentIds: [40],
    middlewareHomeChainId: MiddlewareChainMap.MODE,
    defaultStakingProgramId: STAKING_PROGRAM_IDS.ModiusAlpha,
    additionalRequirements: {
      [EvmChainIdMap.Mode]: { [TokenSymbolMap.USDC]: getModiusUsdcConfig() },
    },
    serviceApi: ModiusService,
    displayName: 'Modius',
    description:
      'Invests crypto assets for you and grows your portfolio on Mode network.',
    hasExternalFunds: true,
    doesChatUiRequireApiKey: true,
    category: 'DeFi',
    defaultBehavior:
      'Conservative volatile exposure across DEXs and lending markets with advanced functionalities enabled.',
    servicePublicId: 'valory/optimus:0.1.0',
    erc20Tokens: [TokenSymbolMap.USDC],
  },
  [AgentMap.PettAi]: {
    isAgentEnabled: true,
    hasStaking: true,
    hasPerformance: true,
    isAddingNewBlocked: true,
    isPhasedOut: true,
    isFullyRetired: true,
    requiresSetup: false,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.PettAi],
    name: 'Pett.ai',
    evmHomeChainId: EvmChainIdMap.Base,
    agentIds: [80],
    middlewareHomeChainId: MiddlewareChainMap.BASE,
    defaultStakingProgramId: STAKING_PROGRAM_IDS.PettAiAgent3,
    serviceApi: PettAiService,
    displayName: 'PettBro by Pett.ai',
    description: 'Pett.ai autonomous agent service for virtual pet management.',
    hasExternalFunds: false,
    doesChatUiRequireApiKey: false,
    defaultBehavior:
      'Your agent nurtures your pet! Make sure you’re logged in to keep your pet safe.',
    servicePublicId: 'pettaidev/pett_agent:0.1.0',
    needsOpenProfileEachAgentRun: true,
    needsOpenProfileEachAgentRunAlert: {
      title: 'Log in to get your agent operating',
      message:
        'To operate, the agent must be linked to a pet. Link one in the Profile tab or press Connect below.',
    },
  },
  [AgentMap.Connect]: {
    isAgentEnabled: true,
    hasStaking: false,
    hasPerformance: false,
    hasAgentChat: true,
    isBeta: true,
    requiresSetup: false,
    isX402Enabled: X402_ENABLED_FLAGS[AgentMap.Connect],
    name: 'Connect',
    // Connect is multi-chain (one instance per chain). evmHomeChainId /
    // middlewareHomeChainId are a sensible default (Gnosis) for back-compat;
    // the real per-instance chain comes from `service.home_chain` and the
    // chain the user picks in the funding-requirements step.
    evmHomeChainId: EvmChainIdMap.Gnosis,
    middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    // Ethereum joins once a Connect release names a chat mech there (D60).
    supportedChains: [
      EvmChainIdMap.Polygon,
      EvmChainIdMap.Gnosis,
      EvmChainIdMap.Robinhood,
      EvmChainIdMap.Celo,
      EvmChainIdMap.Arbitrum,
      EvmChainIdMap.Optimism,
      EvmChainIdMap.Base,
    ],
    agentIds: [116],
    additionalRequirements: {
      [EvmChainIdMap.Celo]: {
        [TokenSymbolMap.USDC]: getConnectStablecoinConfig(
          MiddlewareChainMap.CELO,
          CELO_TOKEN_CONFIG[TokenSymbolMap.USDC],
        ),
      },
      [EvmChainIdMap.Arbitrum]: {
        [TokenSymbolMap.USDC]: getConnectStablecoinConfig(
          MiddlewareChainMap.ARBITRUM_ONE,
          ARBITRUM_TOKEN_CONFIG[TokenSymbolMap.USDC],
        ),
      },
      [EvmChainIdMap.Optimism]: {
        [TokenSymbolMap.USDC]: getConnectStablecoinConfig(
          MiddlewareChainMap.OPTIMISM,
          OPTIMISM_TOKEN_CONFIG[TokenSymbolMap.USDC],
        ),
      },
      [EvmChainIdMap.Base]: {
        [TokenSymbolMap.USDC]: getConnectStablecoinConfig(
          MiddlewareChainMap.BASE,
          BASE_TOKEN_CONFIG[TokenSymbolMap.USDC],
        ),
      },
      [EvmChainIdMap.Polygon]: {
        [TokenSymbolMap.USDC]: getConnectStablecoinConfig(
          MiddlewareChainMap.POLYGON,
          POLYGON_TOKEN_CONFIG[TokenSymbolMap.USDC],
        ),
      },
      [EvmChainIdMap.Robinhood]: {
        [TokenSymbolMap.USDG]: getConnectStablecoinConfig(
          MiddlewareChainMap.ROBINHOOD,
          ROBINHOOD_TOKEN_CONFIG[TokenSymbolMap.USDG],
        ),
      },
    },
    defaultStakingProgramId: NO_STAKING_PROGRAM_ID,
    stakingChains: [EvmChainIdMap.Gnosis, EvmChainIdMap.Robinhood],
    // The user's own session makes the epoch's request, not the run, and an
    // evicted Connect keeps working as a wallet.
    runsOnMinutesPerRun: true,
    canRunWhileEvicted: true,
    serviceApi: ConnectService,
    displayName: 'Connect',
    description: 'Connect agent powered by a local Claude Code session.',
    hasExternalFunds: false,
    doesChatUiRequireApiKey: false,
    // PLACEHOLDER: real public id lands with the minted Connect package (PR2).
    servicePublicId: 'valory/connect:0.1.0',
    // Per-chain: Connect uses USDC and pUSD on Polygon, USDG on Robinhood and
    // USDC on the native-plus-USDC chains. Gnosis runs on native xDAI, so no
    // ERC20 may appear in its agent wallet.
    erc20Tokens: {
      [EvmChainIdMap.Polygon]: [TokenSymbolMap.USDC, TokenSymbolMap.pUSD],
      [EvmChainIdMap.Robinhood]: [TokenSymbolMap.USDG],
      [EvmChainIdMap.Celo]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Arbitrum]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Optimism]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Base]: [TokenSymbolMap.USDC],
    },
  },
};

export const ACTIVE_AGENTS = entries(AGENT_CONFIG).filter(([, agentConfig]) => {
  return !!agentConfig.isAgentEnabled;
}) as [AgentType, AgentConfig][];

export const AVAILABLE_FOR_ADDING_AGENTS = ACTIVE_AGENTS.filter(
  ([, agentConfig]) =>
    !agentConfig.isUnderConstruction && !agentConfig.isFullyRetired,
);
