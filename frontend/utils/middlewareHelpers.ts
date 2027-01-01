import { getNativeTokenSymbol, TokenSymbol } from '@/config/tokens';
import {
  EvmChainId,
  EvmChainName,
  isSupportedMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChain,
  SupportedMiddlewareChain,
} from '@/constants/chains';

/**
 * Converts middleware chain enums to chain ids
 * @param chain
 * @returns ChainId
 * @throws Error
 * @example asEvmChainId('ethereum') => 1
 */
export const asEvmChainId = (
  chain?: SupportedMiddlewareChain | string,
): EvmChainId => asEvmChainDetails(chain).chainId;

type EvmChainDetails = {
  name: string;
  displayName: string;
  symbol: TokenSymbol;
  chainId: EvmChainId;
};

export const asEvmChainDetails = (
  chain?: MiddlewareChain | string,
): EvmChainDetails => {
  if (isSupportedMiddlewareChain(chain)) {
    const chainId = MIDDLEWARE_CHAIN_IDS[chain];
    return {
      name: chain,
      displayName: EvmChainName[chainId],
      symbol: getNativeTokenSymbol(chainId),
      chainId,
    };
  }
  throw new Error(`Invalid middleware chain enum: ${chain}`);
};

/**
 * Converts chain ids to middleware chain enums
 * @example asMiddlewareChain(1) => 'ethereum'
 */
export const asMiddlewareChain = (chainId: EvmChainId) => {
  const chain = (
    Object.keys(MIDDLEWARE_CHAIN_IDS) as SupportedMiddlewareChain[]
  ).find(
    (middlewareChain) => MIDDLEWARE_CHAIN_IDS[middlewareChain] === chainId,
  );
  if (!chain) throw new Error(`Invalid chain id: ${chainId}`);
  return chain;
};
