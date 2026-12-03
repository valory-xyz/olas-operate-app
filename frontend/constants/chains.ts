import { ValueOf } from '@/types/Util';

export const EvmChainIdMap = {
  Gnosis: 100,
  Base: 8453,
  Mode: 34443,
  Optimism: 10,
  Polygon: 137,
  Robinhood: 4663,
  Ethereum: 1,
  Arbitrum: 42161,
  Celo: 42220,
} as const;
export type EvmChainId = (typeof EvmChainIdMap)[keyof typeof EvmChainIdMap];

export const EvmChainName = {
  [EvmChainIdMap.Gnosis]: 'Gnosis',
  [EvmChainIdMap.Base]: 'Base',
  [EvmChainIdMap.Mode]: 'Mode',
  [EvmChainIdMap.Optimism]: 'Optimism',
  [EvmChainIdMap.Polygon]: 'Polygon',
  [EvmChainIdMap.Robinhood]: 'Robinhood',
  [EvmChainIdMap.Ethereum]: 'Ethereum',
  [EvmChainIdMap.Arbitrum]: 'Arbitrum',
  [EvmChainIdMap.Celo]: 'Celo',
} as const;
export type EvmChainName = ValueOf<typeof EvmChainName>;

/**
 * @note Use this enum to infer all the middleware chains existing in the system
 * else use the SupportedMiddlewareChain enum for the chains Pearl supports, to be strictly typed.
 *
 * @warning The value doesn’t actually represent the real chain name;
 * it reflects the open-autonomy internal name instead.
 */
export const MiddlewareChainMap = {
  ETHEREUM: 'ethereum',
  GOERLI: 'goerli',
  GNOSIS: 'gnosis',
  SOLANA: 'solana',
  OPTIMISM: 'optimism',
  BASE: 'base',
  MODE: 'mode',
  POLYGON: 'polygon',
  ROBINHOOD: 'robinhood',
  ARBITRUM_ONE: 'arbitrum_one',
  CELO: 'celo',
} as const;
export type MiddlewareChain = ValueOf<typeof MiddlewareChainMap>;

export const SupportedMiddlewareChainMap = {
  gnosis: MiddlewareChainMap.GNOSIS,
  optimism: MiddlewareChainMap.OPTIMISM,
  base: MiddlewareChainMap.BASE,
  mode: MiddlewareChainMap.MODE,
  polygon: MiddlewareChainMap.POLYGON,
  robinhood: MiddlewareChainMap.ROBINHOOD,
  ethereum: MiddlewareChainMap.ETHEREUM,
  arbitrum_one: MiddlewareChainMap.ARBITRUM_ONE,
  celo: MiddlewareChainMap.CELO,
} as const;
export type SupportedMiddlewareChain = ValueOf<
  typeof SupportedMiddlewareChainMap
>;

export const MIDDLEWARE_CHAIN_IDS = {
  [MiddlewareChainMap.ETHEREUM]: EvmChainIdMap.Ethereum,
  [MiddlewareChainMap.GNOSIS]: EvmChainIdMap.Gnosis,
  [MiddlewareChainMap.BASE]: EvmChainIdMap.Base,
  [MiddlewareChainMap.MODE]: EvmChainIdMap.Mode,
  [MiddlewareChainMap.OPTIMISM]: EvmChainIdMap.Optimism,
  [MiddlewareChainMap.POLYGON]: EvmChainIdMap.Polygon,
  [MiddlewareChainMap.ROBINHOOD]: EvmChainIdMap.Robinhood,
  [MiddlewareChainMap.ARBITRUM_ONE]: EvmChainIdMap.Arbitrum,
  [MiddlewareChainMap.CELO]: EvmChainIdMap.Celo,
} as const satisfies Record<SupportedMiddlewareChain, EvmChainId>;

/** The chain Pearl's bridge always bridges from: nothing is bridged into it. */
export const BRIDGE_SOURCE_CHAIN = MiddlewareChainMap.ETHEREUM;
export const BRIDGE_SOURCE_CHAIN_ID = MIDDLEWARE_CHAIN_IDS[BRIDGE_SOURCE_CHAIN];

const SUPPORTED_MIDDLEWARE_CHAINS: readonly unknown[] = Object.values(
  SupportedMiddlewareChainMap,
);

export const isSupportedMiddlewareChain = (
  value: unknown,
): value is SupportedMiddlewareChain =>
  SUPPORTED_MIDDLEWARE_CHAINS.includes(value);

export const CHAIN_IMAGE_MAP = {
  [EvmChainIdMap.Ethereum]: '/chains/ethereum-chain.png',
  [EvmChainIdMap.Gnosis]: '/chains/gnosis-chain.png',
  [EvmChainIdMap.Base]: '/chains/base-chain.png',
  [EvmChainIdMap.Mode]: '/chains/mode-chain.png',
  [EvmChainIdMap.Optimism]: '/chains/optimism-chain.png',
  [EvmChainIdMap.Polygon]: '/chains/polygon-chain.png',
  [EvmChainIdMap.Robinhood]: '/chains/robinhood-chain.png',
  [EvmChainIdMap.Arbitrum]: '/chains/arbitrum-chain.png',
  [EvmChainIdMap.Celo]: '/chains/celo-chain.png',
} as const;

export type ChainImage = ValueOf<typeof CHAIN_IMAGE_MAP>;
