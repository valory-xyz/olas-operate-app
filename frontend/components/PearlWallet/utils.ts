import { entries, find, findKey } from 'lodash';

import { CHAIN_CONFIG } from '@/config/chains';
import { TOKEN_CONFIG, TokenSymbol, TokenType } from '@/config/tokens';
import { AddressZero, EvmChainId, SupportedMiddlewareChain } from '@/constants';
import {
  Address,
  AddressBalanceRecord,
  AvailableAsset,
  Maybe,
  Nullable,
  Optional,
  TokenAmounts,
  TokenBalanceRecord,
} from '@/types';
import {
  areAddressesEqual,
  formatUnitsToNumber,
  numberToPlainString,
  parseUnits,
} from '@/utils';

import { ReviewedTransfer } from './types';

const getAddressBalance = (
  data: AddressBalanceRecord,
  address: string,
): Optional<TokenBalanceRecord> => {
  const matchedKey = findKey(data, (_, key) => areAddressesEqual(key, address));

  return matchedKey
    ? data[matchedKey as keyof AddressBalanceRecord]
    : undefined;
};

/**
 * Get the initial deposit values required for a master safe on a specific chain.
 *
 * @example
 * Given:
 * chainId: 100
 * masterSafeRefillRequirement: {
 *   "0x0000000000000000000000000000000000000000": "1000000000000000000", // 1 XDAI
 *   "0xcE11e14225575945b8E6Dc0D4F2dD4C570f79d9f": "500000000000000000000" // 500 OLAS
 * }
 * nativeTokenSymbol: "XDAI"
 *
 * Returns:
 * { XDAI: 1, OLAS: 500 }
 */
const getInitialDepositValues = (
  chainId: EvmChainId,
  masterSafeRefillRequirement: TokenBalanceRecord,
) => {
  const chainConfig = TOKEN_CONFIG[chainId];
  return entries(masterSafeRefillRequirement).reduce(
    (acc, [untypedAddress, amountInWei]) => {
      const tokenAddress = untypedAddress as Address;

      const tokenDetails = find(chainConfig, (config) => {
        const isNative = config?.tokenType === TokenType.NativeGas;
        const address = isNative ? AddressZero : config?.address;
        return areAddressesEqual(address, tokenAddress);
      });
      if (!tokenDetails) return acc;

      const amount = formatUnitsToNumber(
        numberToPlainString(amountInWei),
        tokenDetails.decimals,
        6,
      );
      if (!amount) return acc;

      acc[tokenDetails.symbol] = { ...acc[tokenDetails.symbol], amount };

      return acc;
    },
    {} as TokenAmounts,
  );
};

/**
 * Get the initial deposit amounts required for a
 * given master safe address on a specific wallet chain.
 */
export const getInitialDepositForMasterSafe = (
  walletChainId: EvmChainId,
  masterSafeAddress: Nullable<Address>,
  serviceConfigIds: string[],
  getRefillRequirementsOf: (
    chainId: EvmChainId,
    serviceConfigId?: string,
  ) => Maybe<AddressBalanceRecord>,
) => {
  if (!masterSafeAddress) return;

  // Get the refill requirements for the current chain
  const refillRequirements = serviceConfigIds.map((serviceConfigId) =>
    getRefillRequirementsOf(walletChainId, serviceConfigId),
  );
  if (!refillRequirements) return;

  // Total of refill requirements across all the services on the chain
  const masterSafeRefillRequirement = refillRequirements.reduce(
    (acc, refillRequirementForService) => {
      if (!refillRequirementForService) return acc;
      const masterSafeRequirementForService = getAddressBalance(
        refillRequirementForService,
        masterSafeAddress,
      );
      if (!masterSafeRequirementForService) return acc;

      for (const [untypedTokenAddress, amount] of entries(
        masterSafeRequirementForService,
      )) {
        const tokenAddress = untypedTokenAddress as Address;
        acc[tokenAddress] = (
          BigInt(acc[tokenAddress] || 0) + BigInt(amount)
        ).toString();
      }
      return acc;
    },
    {} as TokenBalanceRecord,
  );

  if (!masterSafeRefillRequirement) return;

  return getInitialDepositValues(walletChainId, masterSafeRefillRequirement);
};

/** Fixes the amounts to withdraw, "100%" included, from the balances of this moment. */
export const getReviewedTransfers = (
  amountsToWithdraw: TokenAmounts,
  availableAssets: AvailableAsset[],
  chainId: EvmChainId,
): ReviewedTransfer[] =>
  entries(amountsToWithdraw).flatMap(([untypedSymbol, details]) => {
    const symbol = untypedSymbol as TokenSymbol;
    const tokenConfig = TOKEN_CONFIG[chainId][symbol];
    if (!tokenConfig || details.amount <= 0) return [];

    const asset = availableAssets.find((asset) => asset.symbol === symbol);
    const amount = details.withdrawAll
      ? (asset?.amountInStr ?? '0')
      : `${details.amount}`;

    return {
      chain: CHAIN_CONFIG[chainId].middlewareChain as SupportedMiddlewareChain,
      token: tokenConfig.address ?? AddressZero,
      symbol,
      amount,
      baseUnits: parseUnits(amount, tokenConfig.decimals),
    };
  });
