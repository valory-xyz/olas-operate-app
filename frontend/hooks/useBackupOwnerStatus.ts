import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import { FIVE_MINUTE_INTERVAL, REACT_QUERY_KEYS } from '@/constants';
import { OnlineStatusContext } from '@/context/OnlineStatusProvider';
import { BackupWalletService } from '@/service/BackupWalletService';

import { usePageState } from './usePageState';

const STALE_TIME = 30_000;

const withCause = (reason: string, error?: Error | null) =>
  error ? `${reason}: ${error.message}` : reason;

/** Why a read the backup wallet depends on can't be used, for Pearl's logs. */
export const getBackupOwnerStatusErrorReason = (error?: Error | null) =>
  withCause('Failed to read the linked backup wallet', error);
export const getWalletsReadErrorReason = (error?: Error | null) =>
  withCause('Failed to read the wallets', error);
export const getSafeOwnersReadErrorReason = (error?: Error | null) =>
  error?.message ?? 'Failed to read Safe owners';

/**
 * Status read before stays usable after a failed refetch; only a read that never
 * succeeded is `failed`. `unknown` covers loading and a disabled query.
 */
export const getBackupOwnerStatusReadState = (
  backupOwnerStatus: unknown,
  isError: boolean,
): 'loaded' | 'failed' | 'unknown' => {
  if (backupOwnerStatus !== undefined) return 'loaded';
  return isError ? 'failed' : 'unknown';
};

export const useBackupOwnerStatus = () => {
  const { isOnline } = useContext(OnlineStatusContext);
  const { isUserLoggedIn } = usePageState();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
    queryFn: BackupWalletService.getBackupOwnerStatus,
    enabled: isOnline && isUserLoggedIn,
    staleTime: STALE_TIME,
    refetchInterval: FIVE_MINUTE_INTERVAL,
  });

  return { backupOwnerStatus: data, isLoading, isError, error, refetch };
};
