import { getNativeTokenSymbol, TokenSymbol } from '@/config/tokens';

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

/** The chain each supported chain on-ramps on, buying that chain's native token (Gnosis: ETH on Base). */
export const ON_RAMP_CHAIN_MAP: Record<
  SupportedMiddlewareChain,
  OnRampChainId
> = {
  [SupportedMiddlewareChainMap.gnosis]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.optimism]: EvmChainIdMap.Optimism,
  [SupportedMiddlewareChainMap.base]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.mode]: EvmChainIdMap.Optimism,
  [SupportedMiddlewareChainMap.polygon]: EvmChainIdMap.Polygon,
  // Robinhood has no fiat ramp: like Gnosis and Mode, ETH is bought on an
  // on-ramp chain and bridged. The on-ramp only ever buys the native token,
  // so USDG (Transak lists it on Ethereum only) is a bridge-only asset.
  //
  // TODO(robinhood): this entry is inert while `IS_TRANSAK_UNAVAILABLE` is
  // true, and cannot be used as-is when Transak returns. Connect on Robinhood
  // needs 5 USDG, `BASE_TOKEN_CONFIG` has no USDG, so `getFromToken` throws
  // "Failed to get source token for the destination token": that source-token
  // gap has to be closed before re-enabling the ramp here.
  [SupportedMiddlewareChainMap.robinhood]: EvmChainIdMap.Base,
  [SupportedMiddlewareChainMap.ethereum]: EvmChainIdMap.Ethereum,
  [SupportedMiddlewareChainMap.arbitrum_one]: EvmChainIdMap.Arbitrum,
  [SupportedMiddlewareChainMap.celo]: EvmChainIdMap.Base,
};

/** What the on-ramp buys for a home chain: that on-ramp chain's native token, on its Transak network. */
export const onRampTargetOf = (
  homeChain: SupportedMiddlewareChain,
): {
  chainId: OnRampChainId;
  networkName: TransakNetwork;
  cryptoCurrencyCode: TokenSymbol;
} => {
  const chainId = ON_RAMP_CHAIN_MAP[homeChain];
  return {
    chainId,
    networkName: TRANSAK_NETWORKS[chainId],
    cryptoCurrencyCode: getNativeTokenSymbol(chainId),
  };
};
