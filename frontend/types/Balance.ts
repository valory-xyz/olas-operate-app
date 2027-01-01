import { TokenSymbol } from '@/config/tokens';
import { EvmChainId } from '@/constants';
import { Address } from '@/types/Address';

export type WalletBalance = {
  walletAddress: Address;
  evmChainId: EvmChainId;
  symbol: TokenSymbol;
  isNative: boolean;
  /** @deprecated Use balanceString instead for accurate balance representation */
  balance: number;
  /**
   * Formatted balance but in string and NOT losing precision.
   * @example
   * Number(3.750000070429620336) = 3.7500000704296204
   * */
  balanceString?: string;
  isWrappedToken?: boolean;
};

export type CrossChainStakedBalances = Array<{
  serviceConfigId: string;
  evmChainId: number;
  olasBondBalance: number;
  olasDepositBalance: number;
  walletAddress: Address;
}>;

export type ChainBalances = {
  walletBalances: WalletBalance[];
  stakedBalances: CrossChainStakedBalances;
};

export type ChainRead = ChainBalances & {
  readAt: number;
  /** Counts up with every read Pearl starts */
  readNumber: number;
  /** A later read of the chain failed */
  hasFailedSince: boolean;
  /** Lowercase addresses the read covered */
  wallets: string[];
};

/** The last complete read of each chain. */
export type ChainReads = Partial<Record<EvmChainId, ChainRead>>;

export type ChainBalanceState = {
  status: 'never_read' | 'fresh' | 'old';
  /** When the chain was last read completely, in ms */
  readAt: number | null;
};
