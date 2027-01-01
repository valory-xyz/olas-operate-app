import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
import { getCrossChainBalances, mergeChainReads } from './utils';

const NEVER_READ: ChainBalanceState = { status: 'never_read', readAt: null };

export const BalanceContext = createContext<{
  /** The first read of the current wallets is running, also after an older one. */
  isLoading: boolean;
  /** @deprecated use isLoading instead */
  isLoaded: boolean;
  updateBalances: () => Promise<void>;
  setIsPaused: Dispatch<SetStateAction<boolean>>;
  /**
   * Whether the balances of a chain are current. With a wallet address, a chain
   * whose last complete read didn't cover that wallet counts as never read.
   */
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

  // Reads pause while offline, which counts as a failed read.
  const [lastOfflineAt, setLastOfflineAt] = useState(0);
  useEffect(() => {
    if (!isOnline) return;
    return () => setLastOfflineAt(Date.now());
  }, [isOnline]);

  const refetchInterval = useMemo(
    () => (isPaused ? false : FIFTEEN_SECONDS_INTERVAL),
    [isPaused],
  );

  const { data, isFetching, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: [
      'balances',
      masterWallets?.map((w) => w.address),
      services?.map((s) => s.service_config_id),
      serviceWallets?.map((sw) => sw.address),
    ],
    queryFn: async () => {
      if (!isOnline || !masterWallets?.length || !services) {
        throw new Error('Invalid state, should not be enabled');
      }

      const balances = await getCrossChainBalances({
        services,
        masterWallets,
        serviceWallets,
      });
      chainReads.current = mergeChainReads(chainReads.current, balances, {
        wallets: [...masterWallets, ...(serviceWallets ?? [])].map(
          ({ address }) => address,
        ),
        readAt: Date.now(),
      });

      const reads = compact(Object.values(chainReads.current));
      return {
        chainReads: chainReads.current,
        walletBalances: reads.flatMap((read) => read.walletBalances),
        stakedBalances: reads.flatMap((read) => read.stakedBalances),
      };
    },
    placeholderData: keepPreviousData,
    // Coming back to earlier wallets must not bring back their older read.
    gcTime: 0,
    enabled:
      isOnline && isUserLoggedIn && !!masterWallets?.length && !!services,
    refetchInterval,
  });

  const isFirstRead = isPending || isPlaceholderData;

  const getChainBalanceState = useCallback(
    (chainId: EvmChainId, walletAddress?: Address): ChainBalanceState => {
      const read = data?.chainReads[chainId];
      if (!read) return NEVER_READ;
      if (walletAddress && !read.wallets.includes(toLower(walletAddress))) {
        return NEVER_READ;
      }

      const isOld =
        !isOnline || read.hasFailedSince || read.readAt <= lastOfflineAt;
      return { status: isOld ? 'old' : 'fresh', readAt: read.readAt };
    },
    [data, isOnline, lastOfflineAt],
  );

  const walletBalances = useMemo(() => data?.walletBalances ?? [], [data]);
  const stakedBalances = useMemo(() => data?.stakedBalances ?? [], [data]);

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

  const updateBalances = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return (
    <BalanceContext.Provider
      value={{
        isLoading: isFetching && isFirstRead,
        isLoaded: !!data && !isPlaceholderData,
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
      }}
    >
      {children}
    </BalanceContext.Provider>
  );
};
