import { ethers } from 'ethers';

import {
  ARBITRUM_TOKEN_CONFIG,
  BASE_TOKEN_CONFIG,
  CELO_TOKEN_CONFIG,
  ChainTokenConfig,
  ETHEREUM_TOKEN_CONFIG,
  OPTIMISM_TOKEN_CONFIG,
  POLYGON_TOKEN_CONFIG,
  ROBINHOOD_TOKEN_CONFIG,
  TokenSymbolMap,
} from '@/config/tokens';
import { AgentMap, EnvProvisionMap as EnvProvisionType } from '@/constants';
import { ServiceTemplate } from '@/types';
import { parseEther, parseUnits } from '@/utils';

import { MiddlewareChain, MiddlewareChainMap } from '../../chains';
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

const POLYGON_USDC = POLYGON_TOKEN_CONFIG[TokenSymbolMap.USDC];
const ROBINHOOD_USDG = ROBINHOOD_TOKEN_CONFIG[TokenSymbolMap.USDG];

/** The chain's USDC, which every chain added for D45 asks for. */
const usdcOf = (tokens: ChainTokenConfig) => {
  const usdc = tokens[TokenSymbolMap.USDC];
  if (!usdc?.address) throw new Error('Connect: USDC config not found');
  return usdc;
};

/** Agent EOA and Agent Safe amounts in the native token, plus 5 USDC on the safe. */
type NativeAndUsdcAmounts = { agent: number; safe: number };

/**
 * Chains where Connect asks for native gas plus 5 USDC (D45). Thresholds are
 * 1/5 of each amount, as on Polygon and Gnosis.
 */
const NATIVE_AND_USDC_CHAINS: Partial<
  Record<
    MiddlewareChain,
    { amounts: NativeAndUsdcAmounts; tokens: ChainTokenConfig }
  >
> = {
  [MiddlewareChainMap.ETHEREUM]: {
    amounts: { agent: 0.0015, safe: 0.004 },
    tokens: ETHEREUM_TOKEN_CONFIG,
  },
  [MiddlewareChainMap.CELO]: {
    amounts: { agent: 6, safe: 15 },
    tokens: CELO_TOKEN_CONFIG,
  },
  [MiddlewareChainMap.ARBITRUM_ONE]: {
    amounts: { agent: 0.0002, safe: 0.0005 },
    tokens: ARBITRUM_TOKEN_CONFIG,
  },
  [MiddlewareChainMap.OPTIMISM]: {
    amounts: { agent: 0.0002, safe: 0.0005 },
    tokens: OPTIMISM_TOKEN_CONFIG,
  },
  [MiddlewareChainMap.BASE]: {
    amounts: { agent: 0.0002, safe: 0.0005 },
    tokens: BASE_TOKEN_CONFIG,
  },
};

const LOW_BALANCE_FRACTION = BigInt(5);
const USDC_SAFE_AMOUNT = 5;

/** 1/5 of a wei amount, so the threshold is exact whatever the decimals. */
const lowBalanceThreshold = (topup: string) =>
  (BigInt(topup) / LOW_BALANCE_FRACTION).toString();

/**
 * One asset's entry in Connect's `FUND_REQUIREMENTS`, the `funds-manager`
 * shape: once the balance falls below `threshold`, the agent asks for
 * `topup - balance`. Amounts are wei, as decimal strings. Connect rejects an
 * entry with any other key at startup, so there is no optional field here.
 */
type ConnectFundRequirement = { threshold: string; topup: string };

/**
 * Low-funds rules, consumed by the agent's `/funds-status` endpoint and its
 * Agent Safe → Agent EOA native top-up through the `FUND_REQUIREMENTS` env var.
 *
 * Shape is `{ chain: { 'agent' | 'safe': { asset: { threshold, topup } } } }` —
 * roles, not addresses, since the template can't know the per-user EOA / safe
 * addresses; the agent resolves the roles against the running deployment.
 *
 * `topup` is the initial requirement in `configurations` below. Thresholds are
 * 1/5 of it (product: POL 15/3, USDC 5/1, xDAI 5/1), and the agent-EOA gas
 * budget keeps the same ratio. Robinhood is the exception: only its agent EOA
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
type ConnectChainFundRequirements = Record<
  'agent' | 'safe',
  Record<string, ConnectFundRequirement>
>;

const nativeAndUsdcFundRequirements = ({
  amounts,
  tokens,
}: {
  amounts: NativeAndUsdcAmounts;
  tokens: ChainTokenConfig;
}): ConnectChainFundRequirements => {
  const usdc = usdcOf(tokens);
  const requirement = (topup: string): ConnectFundRequirement => ({
    threshold: lowBalanceThreshold(topup),
    topup,
  });
  return {
    agent: {
      [ethers.constants.AddressZero]: requirement(parseEther(amounts.agent)),
    },
    safe: {
      [ethers.constants.AddressZero]: requirement(parseEther(amounts.safe)),
      [usdc.address as string]: requirement(
        parseUnits(USDC_SAFE_AMOUNT, usdc.decimals),
      ),
    },
  };
};

const nativeAndUsdcConfiguration = ({
  amounts,
  tokens,
}: {
  amounts: NativeAndUsdcAmounts;
  tokens: ChainTokenConfig;
}) => {
  const usdc = usdcOf(tokens);
  return {
    ...COMMON_CONFIG,
    fund_requirements: {
      [ethers.constants.AddressZero]: {
        agent: parseEther(amounts.agent),
        safe: parseEther(amounts.safe),
      },
      [usdc.address as string]: {
        agent: '0',
        safe: parseUnits(USDC_SAFE_AMOUNT, usdc.decimals),
      },
    },
  };
};

const mapNativeAndUsdcChains = <T>(
  build: (chain: {
    amounts: NativeAndUsdcAmounts;
    tokens: ChainTokenConfig;
  }) => T,
): Partial<Record<MiddlewareChain, T>> =>
  Object.fromEntries(
    Object.entries(NATIVE_AND_USDC_CHAINS).map(([chain, config]) => [
      chain,
      build(config),
    ]),
  );

export const CONNECT_FUND_REQUIREMENTS: Partial<
  Record<MiddlewareChain, ConnectChainFundRequirements>
> = {
  ...mapNativeAndUsdcChains(nativeAndUsdcFundRequirements),
  [MiddlewareChainMap.POLYGON]: {
    agent: {
      [ethers.constants.AddressZero]: {
        threshold: parseEther(1.6),
        topup: parseEther(8),
      },
    },
    safe: {
      [ethers.constants.AddressZero]: {
        threshold: parseEther(3),
        topup: parseEther(15),
      },
      [POLYGON_USDC?.address as string]: {
        threshold: parseUnits(1, POLYGON_USDC?.decimals),
        topup: parseUnits(5, POLYGON_USDC?.decimals),
      },
    },
  },
  [MiddlewareChainMap.GNOSIS]: {
    agent: {
      [ethers.constants.AddressZero]: {
        threshold: parseEther(0.01),
        topup: parseEther(0.05),
      },
    },
    safe: {
      [ethers.constants.AddressZero]: {
        threshold: parseEther(1),
        topup: parseEther(5),
      },
    },
  },
  [MiddlewareChainMap.ROBINHOOD]: {
    agent: {
      [ethers.constants.AddressZero]: {
        threshold: parseEther(0.00004),
        topup: parseEther(0.0002),
      },
    },
    // Both safe thresholds are 0, and for the same reason: everything the
    // safe holds on Robinhood is there to be spent. USDG buys mech requests,
    // ETH is what Pons draws on. Alerting as either falls would report normal
    // operation as a fault.
    safe: {
      [ethers.constants.AddressZero]: {
        threshold: '0',
        topup: parseEther(0.0005),
      },
      [ROBINHOOD_USDG?.address as string]: {
        threshold: '0',
        topup: parseUnits(5, ROBINHOOD_USDG?.decimals),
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
 * One `configurations` block per chain Connect can be set up on,
 * each created with `staking_program_id: 'no_staking'`; on the chains in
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
    ...mapNativeAndUsdcChains(nativeAndUsdcConfiguration),
    [MiddlewareChainMap.POLYGON]: {
      ...COMMON_CONFIG,
      fund_requirements: {
        [ethers.constants.AddressZero]: {
          agent: parseEther(8),
          safe: parseEther(15),
        },
        [POLYGON_USDC?.address as string]: {
          agent: '0',
          safe: parseUnits(5, POLYGON_USDC?.decimals),
        },
      },
    },
    [MiddlewareChainMap.GNOSIS]: {
      ...COMMON_CONFIG,
      fund_requirements: {
        [ethers.constants.AddressZero]: {
          agent: parseEther(0.05),
          safe: parseEther(5),
        },
      },
    },
    [MiddlewareChainMap.ROBINHOOD]: {
      ...COMMON_CONFIG,
      fund_requirements: {
        [ethers.constants.AddressZero]: {
          agent: parseEther(0.0002),
          safe: parseEther(0.0005),
        },
        [ROBINHOOD_USDG?.address as string]: {
          agent: '0',
          safe: parseUnits(5, ROBINHOOD_USDG?.decimals),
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
