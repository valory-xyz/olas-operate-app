import { CHAIN_CONFIG } from '@/config/chains';
import { TOKEN_CONFIG, TokenSymbol } from '@/config/tokens';
import {
  AddressZero,
  EvmChainId,
  EXPLORER_URL_BY_MIDDLEWARE_CHAIN,
  SupportedMiddlewareChain,
} from '@/constants';
import { RequestedTransfer, TransferEntry, TransferResult } from '@/types';
import {
  areAddressesEqual,
  asEvmChainId,
  formatTokenAmount,
  getTokenDetails,
} from '@/utils';

export type TransferRow = {
  key: string;
  symbol: TokenSymbol | null;
  /** E.g. "1,240.56 OLAS"; only the symbol when the amount isn't known. */
  label: string;
  transactionUrl: string | null;
};

export const getTransactionUrl = ({ chain, tx_hash }: TransferEntry) =>
  tx_hash ? `${EXPLORER_URL_BY_MIDDLEWARE_CHAIN[chain]}/tx/${tx_hash}` : null;

/** One row per token that was due, named with what the user confirmed. */
export const getTransferRows = (
  { transfers }: TransferResult,
  requested: RequestedTransfer[],
): TransferRow[] => {
  const entries =
    transfers.length > 0
      ? transfers
      : requested.map((transfer) => ({ ...transfer, tx_hash: null }));

  return entries.map((entry) => {
    const { chain, token } = entry;
    const match = requested.find(
      (transfer) =>
        transfer.chain === chain && areAddressesEqual(transfer.token, token),
    );
    const symbol =
      match?.symbol ??
      getTokenDetails(token, TOKEN_CONFIG[asEvmChainId(chain)])?.symbol ??
      null;
    const name = symbol ?? token;

    return {
      key: `${chain}-${token}`,
      symbol,
      label: match?.amount
        ? `${formatTokenAmount(match.amount)} ${name}`
        : name,
      transactionUrl: getTransactionUrl(entry),
    };
  });
};

/** Names the transfers of a request, leaving out the tokens that send nothing. */
export const getRequestedTransfers = (
  chainId: EvmChainId,
  amounts: { symbol: TokenSymbol; amount: number }[],
): RequestedTransfer[] =>
  amounts.flatMap(({ symbol, amount }) => {
    const tokenConfig = TOKEN_CONFIG[chainId][symbol];
    if (!tokenConfig || amount <= 0) return [];
    return {
      chain: CHAIN_CONFIG[chainId].middlewareChain as SupportedMiddlewareChain,
      token: tokenConfig.address ?? AddressZero,
      symbol,
      amount: `${amount}`,
    };
  });
