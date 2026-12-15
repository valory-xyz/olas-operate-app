/**
 * Chain configurations
 * - add new chains to the CHAIN_CONFIGS object
 */
import {
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChain,
  MiddlewareChainMap,
} from '@/constants/chains';
import { parseEther } from '@/utils';

import { TOKEN_CONFIG, TokenConfig, TokenSymbolMap } from './tokens';

type HttpUrl = `http${'s' | ''}://${string}`;

/** The middleware's default Mode RPC; Mode has no route on Pearl's gateway. */
const MODE_DEFAULT_RPC = 'https://mainnet.mode.network';

/** Falls back to Pearl's route on the shared RPC gateway, so its usage is attributed to Pearl. */
const pearlRpc = (envRpc: string | undefined, route: string) =>
  (envRpc || `https://proxy.autonolas.tech/pearl/${route}`) as HttpUrl;

export type ChainConfig = {
  name: string;
  nativeToken: TokenConfig;
  evmChainId: EvmChainId;
  middlewareChain: MiddlewareChain;
  rpc?: HttpUrl;
  /**
   * Least amount of native token required to create a Safe in wei
   * @example for gnosis chain, 1.5 XDAI is required to create a Safe.
   * Must equal the middleware's `DEFAULT_EOA_TOPUPS_WITHOUT_SAFE` for the
   * chain (`operate/ledger/profiles.py`), otherwise the onboarding estimate
   * and the funding screen show different totals.
   */
  safeCreationThreshold: bigint;
};

const GNOSIS_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Gnosis,
  name: 'Gnosis',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Gnosis][
    TokenSymbolMap.XDAI
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.GNOSIS,
  rpc: pearlRpc(process.env.GNOSIS_RPC, 'gnosis-rpc'),
  safeCreationThreshold: BigInt(parseEther(1.5)),
} as const;

const BASE_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Base,
  name: 'Base',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Base][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.BASE,
  rpc: pearlRpc(process.env.BASE_RPC, 'base-rpc'),
  safeCreationThreshold: BigInt(parseEther(0.005)),
} as const;

const MODE_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Mode,
  name: 'Mode',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Mode][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.MODE,
  rpc: (process.env.MODE_RPC || MODE_DEFAULT_RPC) as HttpUrl,
  safeCreationThreshold: BigInt(parseEther(0.0005)),
} as const;

const OPTIMISM_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Optimism,
  name: 'Optimism',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Optimism][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.OPTIMISM,
  rpc: pearlRpc(process.env.OPTIMISM_RPC, 'optimism-rpc'),
  safeCreationThreshold: BigInt(parseEther(0.005)),
} as const;

const POLYGON_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Polygon,
  name: 'Polygon',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Polygon][
    TokenSymbolMap.POL
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.POLYGON,
  rpc: pearlRpc(process.env.POLYGON_RPC, 'polygon-rpc'),
  safeCreationThreshold: BigInt(parseEther(16)),
} as const;

const ROBINHOOD_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Robinhood,
  name: 'Robinhood',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Robinhood][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.ROBINHOOD,
  rpc: pearlRpc(process.env.ROBINHOOD_RPC, 'robinhood-rpc'),
  safeCreationThreshold: BigInt(parseEther(0.005)),
} as const;

const ETHEREUM_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Ethereum,
  name: 'Ethereum',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Ethereum][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.ETHEREUM,
  rpc: pearlRpc(process.env.ETHEREUM_RPC, 'ethereum-rpc'),
  safeCreationThreshold: BigInt(parseEther(0.02)),
} as const;

const ARBITRUM_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Arbitrum,
  name: 'Arbitrum',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Arbitrum][
    TokenSymbolMap.ETH
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.ARBITRUM_ONE,
  rpc: pearlRpc(process.env.ARBITRUM_ONE_RPC, 'arbitrum-rpc'),
  safeCreationThreshold: BigInt(parseEther(0.005)),
} as const;

const CELO_CHAIN_CONFIG: ChainConfig = {
  evmChainId: EvmChainIdMap.Celo,
  name: 'Celo',
  nativeToken: TOKEN_CONFIG[EvmChainIdMap.Celo][
    TokenSymbolMap.CELO
  ] as TokenConfig,
  middlewareChain: MiddlewareChainMap.CELO,
  rpc: pearlRpc(process.env.CELO_RPC, 'celo-rpc'),
  safeCreationThreshold: BigInt(parseEther(1.5)),
} as const;

export const CHAIN_CONFIG: {
  [evmChainId in EvmChainId]: ChainConfig;
} = {
  [EvmChainIdMap.Base]: BASE_CHAIN_CONFIG,
  [EvmChainIdMap.Gnosis]: GNOSIS_CHAIN_CONFIG,
  [EvmChainIdMap.Mode]: MODE_CHAIN_CONFIG,
  [EvmChainIdMap.Optimism]: OPTIMISM_CHAIN_CONFIG,
  [EvmChainIdMap.Polygon]: POLYGON_CHAIN_CONFIG,
  [EvmChainIdMap.Robinhood]: ROBINHOOD_CHAIN_CONFIG,
  [EvmChainIdMap.Ethereum]: ETHEREUM_CHAIN_CONFIG,
  [EvmChainIdMap.Arbitrum]: ARBITRUM_CHAIN_CONFIG,
  [EvmChainIdMap.Celo]: CELO_CHAIN_CONFIG,
} as const;
