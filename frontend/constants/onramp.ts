import {
  EvmChainIdMap,
  SupportedMiddlewareChain,
  SupportedMiddlewareChainMap,
} from './chains';

/**
 * Minimum amount in USD required for on-ramping with credit/debit card
 */
export const MIN_ONRAMP_AMOUNT = 5;

/**
 * Transak on-ramp is temporarily unavailable.
 * Set to false to re-enable on-ramping when Transak is restored.
 */
export const IS_TRANSAK_UNAVAILABLE = true;

/** Transak's network name for each chain the on-ramp buys on. */
export const TRANSAK_NETWORKS = {
  [EvmChainIdMap.Ethereum]: 'ethereum',
  [EvmChainIdMap.Base]: 'base',
  [EvmChainIdMap.Optimism]: 'optimism',
  [EvmChainIdMap.Polygon]: 'polygon',
  [EvmChainIdMap.Arbitrum]: 'arbitrum',
} as const;

export type OnRampChainId = keyof typeof TRANSAK_NETWORKS;
export type TransakNetwork = (typeof TRANSAK_NETWORKS)[OnRampChainId];

/** The chain each supported chain on-ramps on (Gnosis: Base). */
export const ON_RAMP_CHAIN_MAP: Record<
  SupportedMiddlewareChain,
  OnRampChainId
> = {
  [SupportedMiddlewareChainMap.gnosis]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.optimism]: EvmChainIdMap.Optimism,
  [SupportedMiddlewareChainMap.base]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.mode]: EvmChainIdMap.Optimism,
  [SupportedMiddlewareChainMap.polygon]: EvmChainIdMap.Polygon,
  // TODO(robinhood): before Transak returns, give Base a USDG source token, or getFromToken throws for Connect's USDG requirement.
  [SupportedMiddlewareChainMap.robinhood]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.ethereum]: EvmChainIdMap.Ethereum,
  [SupportedMiddlewareChainMap.arbitrum_one]: EvmChainIdMap.Arbitrum,
  [SupportedMiddlewareChainMap.celo]: EvmChainIdMap.Base,
};
