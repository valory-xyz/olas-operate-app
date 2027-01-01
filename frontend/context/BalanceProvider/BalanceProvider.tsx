import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { compact, sum, toLower } from 'lodash';
import {
  createContext,
  Dispatch,
  PropsWithChildren,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { TokenSymbolMap } from '@/config/tokens';
import { EvmChainId, FIFTEEN_SECONDS_INTERVAL } from '@/constants';
import { usePageState } from '@/hooks/usePageState';
import { Address } from '@/types/Address';
import {
  ChainBalanceState,
  ChainReads,
  CrossChainStakedBalances,
  WalletBalance,
} from '@/types/Balance';
import { areAddressesEqual } from '@/utils';

import { MasterWalletContext } from '../MasterWalletProvider';
import { OnlineStatusContext } from '../OnlineStatusProvider';
import { ServicesContext } from '../ServicesProvider';
import { getCrossChainBalances, mergeChainRead } from './utils';

const NEVER_READ: ChainBalanceState = { status: 'never_read', readAt: null };

type BalancesData = {
  chainReads: ChainReads;
  /** Every chain was read or failed at least once with the current wallets */
  isComplete: boolean;
};

export const BalanceContext = createContext<{
  /** The first read of the current wallets is still running. */
  isLoading: boolean;
  /** @deprecated use isLoading instead */
  isLoaded: boolean;
  updateBalances: (options?: { throwOnError?: boolean }) => Promise<void>;
  /** Marks every balance read so far, or being read, as old. */
  expireBalances: () => void;
  setIsPaused: Dispatch<SetStateAction<boolean>>;
  /** A chain counts as never read for a wallet that its last read didn't cover. */
  getChainBalanceState: (
    chainId: EvmChainId,
    walletAddress?: Address,
  ) => ChainBalanceState;
  walletBalances?: WalletBalance[];
  stakedBalances?: CrossChainStakedBalances;
  totalOlasBalance?: number;
  totalEthBalance?: number;
  /**
   * Chain-wide staked OLAS aggregate. Sums every service on the selected
   * agent's home chain — NOT scoped to the selected service.
   * @deprecated For per-service displays (e.g. switch eligibility, withdraw
   * review), use {@link getStakedOlasBalanceByServiceConfigId} instead.
   * Retained for telemetry-only consumption in `useLogs`.
   */
  totalStakedOlasBalance?: number;
  /** Get staked olas balance of a specific agent wallet address */
  getStakedOlasBalanceOf: (walletAddress: Address) => number;
  /** Get staked olas balance of a specific service by service config id */
  getStakedOlasBalanceByServiceConfigId: (serviceConfigId?: string) => number;
  /** @deprecated not used */
  lowBalances?: {
    serviceConfigId: string;
    chainId: EvmChainId;
    walletAddress: Address;
    balance: number;
    expectedBalance: number;
  }[];
  /** @deprecated not used */
  isLowBalance?: boolean;
  isPaused: boolean;
}>({
  isLoading: false,
  isLoaded: false,
  updateBalances: async () => {},
  expireBalances: () => {},
  getChainBalanceState: () => NEVER_READ,
  getStakedOlasBalanceOf: () => 0,
  getStakedOlasBalanceByServiceConfigId: () => 0,
  isPaused: false,
  setIsPaused: () => {},
});

export const BalanceProvider = ({ children }: PropsWithChildren) => {
  const { isOnline } = useContext(OnlineStatusContext);
  const { isUserLoggedIn } = usePageState();
  const { masterWallets } = useContext(MasterWalletContext);
  const { services, serviceWallets, selectedAgentConfig } =
    useContext(ServicesContext);
  const [isPaused, setIsPaused] = useState(false);

  // Only in memory: a restart starts without balances.
  const chainReads = useRef<ChainReads>({});

  const readCount = useRef(0);
  const [lastExpiredRead, setLastExpiredRead] = useState(0);
  const expireBalances = useCallback(
    () => setLastExpiredRead(readCount.current),
    [],
  );

  // Reads pause while offline, which counts as a failed read.
  useEffect(() => {
    if (isOnline) return expireBalances;
  }, [expireBalances, isOnline]);

  const refetchInterval = useMemo(
    () => (isPaused ? false : FIFTEEN_SECONDS_INTERVAL),
    [isPaused],
  );

  const queryClient = useQueryClient();
  const queryKey = [
    'balances',
    masterWallets?.map((w) => w.address),
    services?.map((s) => s.service_config_id),
    serviceWallets?.map((sw) => sw.address),
  ];

  const { data, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey,
    queryFn: async (): Promise<BalancesData> => {
      if (!isOnline || !masterWallets?.length || !services) {
        throw new Error('Invalid state, should not be enabled');
      }

      readCount.current += 1;
      const readNumber = readCount.current;
      const wallets = [...masterWallets, ...(serviceWallets ?? [])].map(
        ({ address }) => address,
      );

      await getCrossChainBalances({
        services,
        masterWallets,
        serviceWallets,
        onChainSettled: (chainId, balances) => {
          chainReads.current = mergeChainRead(
            chainReads.current,
            chainId,
            balances,
            { wallets, readNumber, readAt: Date.now() },
          );
          // One chain that hangs must not hold up the others.
          queryClient.setQueryData<BalancesData>(queryKey, (previous) => ({
            chainReads: chainReads.current,
            isComplete: !!previous?.isComplete,
          }));
        },
      });

      return { chainReads: chainReads.current, isComplete: true };
    },
    placeholderData: keepPreviousData,
    // Coming back to earlier wallets must not bring back their older read.
    gcTime: 0,
    enabled:
      isOnline && isUserLoggedIn && !!masterWallets?.length && !!services,
    refetchInterval,
  });

  const isLoaded = !!data?.isComplete && !isPlaceholderData;

  const getChainBalanceState = useCallback(
    (chainId: EvmChainId, walletAddress?: Address): ChainBalanceState => {
      const read = data?.chainReads[chainId];
      if (!read) return NEVER_READ;
      if (walletAddress && !read.wallets.includes(toLower(walletAddress))) {
        return NEVER_READ;
      }

      const isOld =
        !isOnline || read.hasFailedSince || read.readNumber <= lastExpiredRead;
      return { status: isOld ? 'old' : 'fresh', readAt: read.readAt };
    },
    [data, isOnline, lastExpiredRead],
  );

  const reads = useMemo(
    () => compact(Object.values(data?.chainReads ?? {})),
    [data],
  );
  const walletBalances = useMemo(
    () => reads.flatMap((read) => read.walletBalances),
    [reads],
  );
  const stakedBalances = useMemo(
    () => reads.flatMap((read) => read.stakedBalances),
    [reads],
  );

  const totalEthBalance = useMemo(
    () =>
      walletBalances.reduce(
        (acc, { isNative, balance }) => (isNative ? acc + balance : acc),
        0,
      ),
    [walletBalances],
  );

  const totalOlasBalance = useMemo(
    () =>
      walletBalances.reduce(
        (acc, { symbol, balance }) =>
          symbol === TokenSymbolMap.OLAS ? acc + balance : acc,
        0,
      ),
    [walletBalances],
  );

  const getTotalStakedOlasBalanceOf = useCallback(
    (chainId: EvmChainId) => {
      return stakedBalances
        .filter(({ evmChainId }) => evmChainId === chainId)
        .reduce(
          (acc, balance) =>
            sum([acc, balance.olasBondBalance, balance.olasDepositBalance]),
          0,
        );
    },
    [stakedBalances],
  );

  const totalStakedOlasBalance = useMemo(
    () =>
      selectedAgentConfig?.evmHomeChainId
        ? getTotalStakedOlasBalanceOf(selectedAgentConfig.evmHomeChainId)
        : undefined,
    [selectedAgentConfig.evmHomeChainId, getTotalStakedOlasBalanceOf],
  );

  const getStakedOlasBalanceOf = useCallback(
    (walletAddress: Address) => {
      if (!walletAddress) return 0;

      const balances = stakedBalances.filter(
        ({ walletAddress: stakedWalletAddress }) =>
          areAddressesEqual(walletAddress, stakedWalletAddress),
      );
      return balances.reduce(
        (acc, balance) =>
          acc + balance.olasBondBalance + balance.olasDepositBalance,
        0,
      );
    },
    [stakedBalances],
  );

  // Filters by `serviceConfigId` only (no chain filter). Safe because
  // `service_config_id` is unique across all chains, so a single id can match
  // at most one entry in `stakedBalances`.
  const getStakedOlasBalanceByServiceConfigId = useCallback(
    (serviceConfigId?: string) => {
      if (!serviceConfigId) return 0;
      return stakedBalances
        .filter(({ serviceConfigId: id }) => id === serviceConfigId)
        .reduce((acc, b) => acc + b.olasBondBalance + b.olasDepositBalance, 0);
    },
    [stakedBalances],
  );

  const updateBalances = useCallback(
    async (options?: { throwOnError?: boolean }) => {
      await refetch(options);
    },
    [refetch],
  );

  return (
    <BalanceContext.Provider
      value={{
        isLoading: isFetching && !isLoaded,
        isLoaded,
        getChainBalanceState,
        walletBalances,
        totalOlasBalance,
        totalEthBalance,
        totalStakedOlasBalance,
        getStakedOlasBalanceOf,
        getStakedOlasBalanceByServiceConfigId,
        isPaused,
        setIsPaused,
        updateBalances,
        expireBalances,
      }}
    >
      {children}
    </BalanceContext.Provider>
  );
};
