import { TokenSymbol } from '@/config/tokens';
import { SupportedMiddlewareChain } from '@/constants';

import { Address, TxnHash } from './Address';

export const TRANSFER_OUTCOMES = ['sent', 'not_sent', 'unknown'] as const;

export type TransferOutcome = (typeof TRANSFER_OUTCOMES)[number];

/** One entry per chain and token that was due. */
export type TransferEntry = {
  chain: SupportedMiddlewareChain;
  /** `AddressZero` is the native coin. */
  token: Address;
  /** `null` unless the token's full amount went out in a known transaction. */
  tx_hash: TxnHash | null;
};

/** What every money route of the middleware answers with, on success and on error. */
export type TransferResult = {
  outcome: TransferOutcome;
  error: string | null;
  transfers: TransferEntry[];
  error_code?: string;
  chain?: string;
  prefill_amount_wei?: string;
};

/** A transfer as the user confirmed it, to name it in the result window. */
export type RequestedTransfer = {
  chain: SupportedMiddlewareChain;
  token: Address;
  symbol: TokenSymbol;
  /** In whole tokens; left out when Pearl doesn't know it. */
  amount?: string;
};
