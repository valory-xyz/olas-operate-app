import { TokenSymbol } from "@/config/tokens";
import { EvmChainId } from "@/constants";
import { Address } from "@/types/Address";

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

export type CrossChainBalances = {
  /** Chains of which every balance was read */
  readChains: EvmChainId[];
  walletBalances: WalletBalance[];
  stakedBalances: CrossChainStakedBalances;
};

/** The last complete read of each chain. */
export type ChainReads = Partial<
  Record<
    EvmChainId,
    {
      readAt: number;
      /** A later read of the chain failed */
      hasFailedSince: boolean;
      /** Lowercase addresses the read covered */
      wallets: string[];
      walletBalances: WalletBalance[];
      stakedBalances: CrossChainStakedBalances;
    }
  >
>;

export type ChainBalanceState = {
  status: "never_read" | "fresh" | "old";
  /** When the chain was last read completely, in ms */
  readAt: number | null;
};
