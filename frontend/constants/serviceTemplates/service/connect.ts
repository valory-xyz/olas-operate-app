import { ethers } from 'ethers';

import {
  ChainTokenConfig,
  ROBINHOOD_TOKEN_CONFIG,
  TOKEN_CONFIG,
  TokenConfig,
  TokenSymbol,
  TokenSymbolMap,
} from '@/config/tokens';
import { AgentMap, EnvProvisionMap as EnvProvisionType } from '@/constants';
import { ServiceTemplate } from '@/types';
import { Address } from '@/types/Address';
import { parseEther, parseUnits } from '@/utils';

import {
  AgentEvmChainId,
  EvmChainId,
  EvmChainIdMap,
  isAgentMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChain,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
} from '../../chains';
import { KPI_DESC_PREFIX } from '../constants';

/**
 * Fields shared by every chain's `configurations` entry — only
 * `fund_requirements` differs per chain.
 */
const COMMON_CONFIG = {
  staking_program_id: 'no_staking',
  nft: 'bafybeidldvcrd7exlqwutoa5fj7nh6mjrkh7w6tuuwofwdifavvezj6g2e',
  rpc: '', // overwritten
  agent_id: 116,
  cost_of_bond: '1', // Olas ServiceRegistry minting minimum (1 wei)
} as const;

const requiredToken = (
  tokens: ChainTokenConfig,
  symbol: TokenSymbol,
  chainId: EvmChainId,
): TokenConfig & { address: Address } => {
  const token = tokens[symbol];
  if (!token?.address) {
    throw new Error(`Connect: ${symbol} config not found on ${chainId}`);
  }
  return { ...token, address: token.address };
};

const ROBINHOOD_USDG = requiredToken(
  ROBINHOOD_TOKEN_CONFIG,
  TokenSymbolMap.USDG,
  EvmChainIdMap.Robinhood,
);

type NativeAndUsdcChain = { agent: number; safe: number };

/** Gnosis funds native only and Robinhood USDG: neither is a native-plus-USDC chain. */
type NativeAndUsdcMiddlewareChain = Exclude<
  SupportedMiddlewareChain,
  typeof MiddlewareChainMap.GNOSIS | typeof MiddlewareChainMap.ROBINHOOD
>;

const NATIVE_AND_USDC_CHAINS: [
  NativeAndUsdcMiddlewareChain,
  NativeAndUsdcChain,
][] = [
  [MiddlewareChainMap.POLYGON, { agent: 8, safe: 15 }],
  [MiddlewareChainMap.ETHEREUM, { agent: 0.0015, safe: 0.004 }],
  [MiddlewareChainMap.CELO, { agent: 6, safe: 15 }],
  [MiddlewareChainMap.ARBITRUM_ONE, { agent: 0.0002, safe: 0.0005 }],
  [MiddlewareChainMap.OPTIMISM, { agent: 0.0002, safe: 0.0005 }],
  [MiddlewareChainMap.BASE, { agent: 0.0002, safe: 0.0005 }],
];

export const CONNECT_USDC_CHAINS: NativeAndUsdcMiddlewareChain[] =
  NATIVE_AND_USDC_CHAINS.map(([chain]) => chain);

/** The native-plus-USDC chains Connect runs on: every one but a funding-only chain. */
export const CONNECT_USDC_AGENT_CHAIN_IDS: AgentEvmChainId[] =
  CONNECT_USDC_CHAINS.flatMap((chain) =>
    isAgentMiddlewareChain(chain) ? [MIDDLEWARE_CHAIN_IDS[chain]] : [],
  );

/** One value per native-plus-USDC chain, built from its amounts. */
const perNativeAndUsdcChain = <T>(
  build: (
    amounts: NativeAndUsdcChain,
    chain: NativeAndUsdcMiddlewareChain,
  ) => T,
): Partial<Record<NativeAndUsdcMiddlewareChain, T>> =>
  Object.fromEntries(
    NATIVE_AND_USDC_CHAINS.map(([chain, amounts]) => [
      chain,
      build(amounts, chain),
    ]),
  );

const LOW_BALANCE_DIVISOR = BigInt(5);
/** Every chain's stablecoin on the Safe: USDC, or Robinhood's USDG. */
const STABLECOIN_SAFE_AMOUNT = 5;

const GNOSIS_TOPUPS = { agent: parseEther(0.05), safe: parseEther(5) };
const ROBINHOOD_TOPUPS = {
  agent: parseEther(0.0002),
  safe: parseEther(0.0005),
  usdg: parseUnits(STABLECOIN_SAFE_AMOUNT, ROBINHOOD_USDG.decimals),
};

/**
 * One asset's entry in Connect's `FUND_REQUIREMENTS`, the `funds-manager`
 * shape: once the balance falls below `threshold`, the agent asks for
 * `topup - balance`. Amounts are wei, as decimal strings. Connect rejects an
 * entry with any other key at startup, so there is no optional field here.
 */
type ConnectFundRequirement = { threshold: string; topup: string };

type ConnectChainFundRequirements = Record<
  'agent' | 'safe',
  Record<string, ConnectFundRequirement>
>;

const lowBalanceRequirement = (topup: string): ConnectFundRequirement => ({
  // In wei, so the threshold is exact whatever the decimals.
  threshold: (BigInt(topup) / LOW_BALANCE_DIVISOR).toString(),
  topup,
});

const nativeAndUsdcTopups = (
  { agent, safe }: NativeAndUsdcChain,
  chain: NativeAndUsdcMiddlewareChain,
) => {
  const chainId = MIDDLEWARE_CHAIN_IDS[chain];
  const usdc = requiredToken(
    TOKEN_CONFIG[chainId],
    TokenSymbolMap.USDC,
    chainId,
  );
  return {
    agent: parseEther(agent),
    safe: parseEther(safe),
    usdcAddress: usdc.address,
    usdc: parseUnits(STABLECOIN_SAFE_AMOUNT, usdc.decimals),
  };
};

const nativeAndUsdcFundRequirements = (
  amounts: NativeAndUsdcChain,
  chain: NativeAndUsdcMiddlewareChain,
): ConnectChainFundRequirements => {
  const topups = nativeAndUsdcTopups(amounts, chain);
  return {
    agent: {
      [ethers.constants.AddressZero]: lowBalanceRequirement(topups.agent),
    },
    safe: {
      [ethers.constants.AddressZero]: lowBalanceRequirement(topups.safe),
      [topups.usdcAddress]: lowBalanceRequirement(topups.usdc),
    },
  };
};

const nativeAndUsdcConfiguration = (
  amounts: NativeAndUsdcChain,
  chain: NativeAndUsdcMiddlewareChain,
) => {
  const topups = nativeAndUsdcTopups(amounts, chain);
  return {
    ...COMMON_CONFIG,
    fund_requirements: {
      [ethers.constants.AddressZero]: {
        agent: topups.agent,
        safe: topups.safe,
      },
      [topups.usdcAddress]: { agent: '0', safe: topups.usdc },
    },
  };
};

/**
 * Low-funds rules, consumed by the agent's `/funds-status` endpoint and its
 * Agent Safe → Agent EOA native top-up through the `FUND_REQUIREMENTS` env var.
 *
 * Shape is `{ chain: { 'agent' | 'safe': { asset: { threshold, topup } } } }` —
 * roles, not addresses, since the template can't know the per-user EOA / safe
 * addresses; the agent resolves the roles against the running deployment.
 *
 * `topup` is the initial requirement in `configurations` below. Robinhood is
 * the exception to the `LOW_BALANCE_DIVISOR` threshold: only its agent EOA
 * carries a threshold, because that balance is gas and running out of it stops
 * the agent. Its safe thresholds are 0 — see the note on that entry.
 *
 * A 0 threshold disables the alert rather than leaving it unset: the agent
 * reports a deficit only while the balance is below the threshold, and a
 * balance can never be below 0.
 *
 * A Connect instance runs on exactly one chain, but the agent package declares
 * a default RPC for every chain — so the value handed to a deployment must be
 * narrowed to its own chain (see `useCreateConnectService`), otherwise the
 * agent reports a deficit for an unfunded EOA on chains it doesn't operate on.
 *
 * Connect v0.1.11 and earlier read a bare threshold per asset and fail to
 * start on this shape, so the version pin below moves with it.
 */
export const CONNECT_FUND_REQUIREMENTS: Partial<
  Record<MiddlewareChain, ConnectChainFundRequirements>
> = {
  ...perNativeAndUsdcChain(nativeAndUsdcFundRequirements),
  [MiddlewareChainMap.GNOSIS]: {
    agent: {
      [ethers.constants.AddressZero]: lowBalanceRequirement(
        GNOSIS_TOPUPS.agent,
      ),
    },
    safe: {
      [ethers.constants.AddressZero]: lowBalanceRequirement(GNOSIS_TOPUPS.safe),
    },
  },
  [MiddlewareChainMap.ROBINHOOD]: {
    agent: {
      [ethers.constants.AddressZero]: lowBalanceRequirement(
        ROBINHOOD_TOPUPS.agent,
      ),
    },
    // Both safe thresholds are 0, and for the same reason: everything the
    // safe holds on Robinhood is there to be spent. USDG buys mech requests,
    // ETH is what Pons draws on. Alerting as either falls would report normal
    // operation as a fault.
    safe: {
      [ethers.constants.AddressZero]: {
        threshold: '0',
        topup: ROBINHOOD_TOPUPS.safe,
      },
      [ROBINHOOD_USDG.address]: {
        threshold: '0',
        topup: ROBINHOOD_TOPUPS.usdg,
      },
    },
  },
};

/**
 * `FUND_REQUIREMENTS` narrowed to the one chain an instance runs on.
 *
 * A Connect instance runs on exactly one chain, but this template carries the
 * requirements for all of them. Handing a deployment the unnarrowed map makes
 * the agent report a deficit for an unfunded EOA on chains it does not operate
 * on, so both the creation path (`useCreateConnectService`) and the restart
 * path (`updateServiceIfNeeded`, which re-pushes FIXED values that differ from
 * the template) must narrow it the same way.
 */
export const connectFundRequirementsFor = (chain: MiddlewareChain): string => {
  const requirements = CONNECT_FUND_REQUIREMENTS[chain];
  return JSON.stringify(requirements ? { [chain]: requirements } : {});
};

/**
 * Connect service template.
 *
 * One `configurations` block per chain Connect has amounts for, each created
 * with `staking_program_id: 'no_staking'`; on the chains in
 * `AgentConfig.stakingChains` the user may then stake it. The same `name` is shared across chains;
 * the chain is selected at setup time (see `SelectChain`).
 */
export const CONNECT_SERVICE_TEMPLATE: ServiceTemplate = {
  agentType: AgentMap.Connect,
  name: 'Connect', // should be unique across all services and not be updated
  description: `${KPI_DESC_PREFIX} An agent that provides on-chain wallet and agent capabilities for your AI agent`,
  image:
    'https://gateway.autonolas.tech/ipfs/bafybeidldvcrd7exlqwutoa5fj7nh6mjrkh7w6tuuwofwdifavvezj6g2e',
  hash: 'bafybeid2cbheg4esc4bz4w57l3ruxtdmxdfacormrt3sdx5rgjshyeyms4',
  service_version: 'v0.1.22',
  agent_release: {
    is_aea: false,
    repository: {
      owner: 'valory-xyz',
      name: 'connect',
      version: 'v0.1.22',
    },
  },
  home_chain: MiddlewareChainMap.GNOSIS,
  configurations: {
    ...perNativeAndUsdcChain(nativeAndUsdcConfiguration),
    [MiddlewareChainMap.GNOSIS]: {
      ...COMMON_CONFIG,
      fund_requirements: {
        [ethers.constants.AddressZero]: GNOSIS_TOPUPS,
      },
    },
    [MiddlewareChainMap.ROBINHOOD]: {
      ...COMMON_CONFIG,
      fund_requirements: {
        [ethers.constants.AddressZero]: {
          agent: ROBINHOOD_TOPUPS.agent,
          safe: ROBINHOOD_TOPUPS.safe,
        },
        [ROBINHOOD_USDG.address]: {
          agent: '0',
          safe: ROBINHOOD_TOPUPS.usdg,
        },
      },
    },
  },
  env_variables: {
    SAFE_CONTRACT_ADDRESSES: {
      name: 'Safe contract addresses',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    FUND_REQUIREMENTS: {
      name: 'Fund requirements',
      description: '',
      value: JSON.stringify(CONNECT_FUND_REQUIREMENTS),
      provision_type: EnvProvisionType.FIXED,
    },
    POLYGON_LEDGER_RPC: {
      name: 'Polygon ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    GNOSIS_LEDGER_RPC: {
      name: 'Gnosis ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    ROBINHOOD_LEDGER_RPC: {
      name: 'Robinhood ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    ETHEREUM_LEDGER_RPC: {
      name: 'Ethereum ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    CELO_LEDGER_RPC: {
      name: 'Celo ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    ARBITRUM_ONE_LEDGER_RPC: {
      name: 'Arbitrum ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    OPTIMISM_LEDGER_RPC: {
      name: 'Optimism ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    BASE_LEDGER_RPC: {
      name: 'Base ledger RPC',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    // Set by the middleware per chain; zero address while no_staking.
    STAKING_CONTRACT_ADDRESS: {
      name: 'Staking contract address',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    ACTIVITY_CHECKER_CONTRACT_ADDRESS: {
      name: 'Activity checker contract address',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    SERVICE_ID: {
      name: 'Service ID',
      description: '',
      value: '',
      provision_type: EnvProvisionType.COMPUTED,
    },
    STORE_PATH: {
      name: 'Store path',
      description: '',
      value: 'persistent_data/',
      provision_type: EnvProvisionType.COMPUTED,
    },
    MECHX_MARKETPLACE_POLYGON_SQUID_URL: {
      name: 'Polygon mech marketplace squid URL',
      description: '',
      value:
        'https://subgraph.autonolas.tech/squid/marketplace-polygon/graphql',
      provision_type: EnvProvisionType.FIXED,
    },
    MECHX_REGISTRY_POLYGON_SQUID_URL: {
      name: 'Polygon service registry squid URL',
      description: '',
      value:
        'https://subgraph.autonolas.tech/squid/service-registry-polygon/graphql',
      provision_type: EnvProvisionType.FIXED,
    },
    MECHX_MARKETPLACE_BASE_SQUID_URL: {
      name: 'Base mech marketplace squid URL',
      description: '',
      value: 'https://subgraph.autonolas.tech/squid/marketplace-base/graphql',
      provision_type: EnvProvisionType.FIXED,
    },
    MECHX_REGISTRY_BASE_SQUID_URL: {
      name: 'Base service registry squid URL',
      description: '',
      value:
        'https://subgraph.autonolas.tech/squid/service-registry-base/graphql',
      provision_type: EnvProvisionType.FIXED,
    },
    // Seconds a delivered mech request may stay unsettled before the nonce
    // queue retries at the chain nonce; stays below the 21600s
    // MECH_HARD_CANCEL_AFTER.
    MECH_SETTLE_TIMEOUT: {
      name: 'Mech settle timeout (s)',
      description: '',
      value: '300',
      provision_type: EnvProvisionType.FIXED,
    },
  },
} as const;
