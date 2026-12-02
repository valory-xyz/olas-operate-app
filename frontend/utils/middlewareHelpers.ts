import { TOKEN_CONFIG, TokenSymbol, TokenSymbolMap } from '@/config/tokens';
import { AddressZero } from '@/constants/address';
import {
  AgentEvmChainId,
  AgentMiddlewareChain,
  EvmChainId,
  EvmChainName,
  isSupportedMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChain,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
} from '@/constants/chains';
import { Address } from '@/types/Address';

import { areAddressesEqual } from './address';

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

/** `asEvmChainId` for an agent chain, typed by `MIDDLEWARE_CHAIN_IDS`. */
export const asAgentEvmChainId = (
  chain: AgentMiddlewareChain,
): AgentEvmChainId => MIDDLEWARE_CHAIN_IDS[chain];

type EvmChainDetails = {
  name: string;
  displayName: string;
  symbol: TokenSymbol;
  chainId: EvmChainId;
};

const NATIVE_SYMBOLS: Record<SupportedMiddlewareChain, TokenSymbol> = {
  [MiddlewareChainMap.ETHEREUM]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.GNOSIS]: TokenSymbolMap.XDAI,
  [MiddlewareChainMap.BASE]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.MODE]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.OPTIMISM]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.POLYGON]: TokenSymbolMap.POL,
  [MiddlewareChainMap.ROBINHOOD]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.ARBITRUM_ONE]: TokenSymbolMap.ETH,
  [MiddlewareChainMap.CELO]: TokenSymbolMap.CELO,
};

export const asEvmChainDetails = (
  chain?: MiddlewareChain | string,
): EvmChainDetails => {
  if (isSupportedMiddlewareChain(chain)) {
    const chainId = MIDDLEWARE_CHAIN_IDS[chain];
    return {
      name: chain,
      displayName: EvmChainName[chainId],
      symbol: NATIVE_SYMBOLS[chain],
      chainId,
    };
  }
  throw new Error(`Invalid middleware chain enum: ${chain}`);
};

/**
 * Converts chain ids to middleware chain enums
 * @example asMiddlewareChain(1) => 'ethereum'
 */
export const asMiddlewareChain = (chainId?: EvmChainId) => {
  const chain = (
    Object.keys(MIDDLEWARE_CHAIN_IDS) as SupportedMiddlewareChain[]
  ).find(
    (middlewareChain) => MIDDLEWARE_CHAIN_IDS[middlewareChain] === chainId,
  );
  if (!chain) throw new Error(`Invalid chain id: ${chainId}`);
  return chain;
};

/**
 * To get token details based on the provided token address.
 *
 * For example, if the chain is Gnosis and the token address is AddressZero (native token),
 * it will return the details of the XDAI token such as symbol, decimals, and address.
 */
export const getTokenDetailsFromAddress = (
  chainId: MiddlewareChain,
  tokenAddress: Address,
) => {
  const chainConfigs = TOKEN_CONFIG[asEvmChainId(chainId)];
  const details = Object.values(chainConfigs).find((tokenInfo) => {
    if (tokenAddress === AddressZero && !tokenInfo.address) return true;
    return areAddressesEqual(tokenInfo.address, tokenAddress);
  });

  if (!details) {
    throw new Error(`Token details not found for address: ${tokenAddress}`);
  }

  return details;
};
