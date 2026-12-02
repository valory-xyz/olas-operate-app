import { TOKEN_CONFIG, TokenSymbol, TokenSymbolMap } from '@/config/tokens';
import { AddressZero } from '@/constants/address';
import {
  AgentEvmChainId,
  AgentMiddlewareChain,
  EvmChainId,
  EvmChainIdMap,
  isAgentEvmChainId,
  isSupportedMiddlewareChain,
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

/** `asEvmChainId` for an agent chain; throws if the two agent-chain rules disagree. */
export const asAgentEvmChainId = (
  chain: AgentMiddlewareChain,
): AgentEvmChainId => {
  const chainId = asEvmChainId(chain);
  if (!isAgentEvmChainId(chainId)) {
    throw new Error(`Not an agent chain: ${chain}`);
  }
  return chainId;
};

type EvmChainDetails = {
  name: string;
  displayName: string;
  symbol: TokenSymbol;
  chainId: EvmChainId;
};

/** Every supported chain's details; a chain without an entry does not compile. */
const EVM_CHAIN_DETAILS: Record<
  SupportedMiddlewareChain,
  Omit<EvmChainDetails, 'name'>
> = {
  [MiddlewareChainMap.ETHEREUM]: {
    displayName: 'Ethereum',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Ethereum,
  },
  [MiddlewareChainMap.GNOSIS]: {
    displayName: 'Gnosis',
    symbol: TokenSymbolMap.XDAI,
    chainId: EvmChainIdMap.Gnosis,
  },
  [MiddlewareChainMap.BASE]: {
    displayName: 'Base',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Base,
  },
  [MiddlewareChainMap.MODE]: {
    displayName: 'Mode',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Mode,
  },
  [MiddlewareChainMap.OPTIMISM]: {
    displayName: 'Optimism',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Optimism,
  },
  [MiddlewareChainMap.POLYGON]: {
    displayName: 'Polygon',
    symbol: TokenSymbolMap.POL,
    chainId: EvmChainIdMap.Polygon,
  },
  [MiddlewareChainMap.ROBINHOOD]: {
    displayName: 'Robinhood',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Robinhood,
  },
  [MiddlewareChainMap.ARBITRUM_ONE]: {
    displayName: 'Arbitrum',
    symbol: TokenSymbolMap.ETH,
    chainId: EvmChainIdMap.Arbitrum,
  },
  [MiddlewareChainMap.CELO]: {
    displayName: 'Celo',
    symbol: TokenSymbolMap.CELO,
    chainId: EvmChainIdMap.Celo,
  },
};

export const asEvmChainDetails = (
  chain?: MiddlewareChain | string,
): EvmChainDetails => {
  if (isSupportedMiddlewareChain(chain)) {
    return { name: chain, ...EVM_CHAIN_DETAILS[chain] };
  }
  throw new Error(`Invalid middleware chain enum: ${chain}`);
};

/**
 * Converts chain ids to middleware chain enums
 * @example asMiddlewareChain(1) => 'ethereum'
 */
export const asMiddlewareChain = (chainId?: EvmChainId) => {
  const chain = (
    Object.keys(EVM_CHAIN_DETAILS) as SupportedMiddlewareChain[]
  ).find(
    (middlewareChain) => EVM_CHAIN_DETAILS[middlewareChain].chainId === chainId,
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
