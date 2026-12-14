import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import { FIVE_MINUTE_INTERVAL, REACT_QUERY_KEYS } from '@/constants';
import { OnlineStatusContext } from '@/context/OnlineStatusProvider';
import { BackupWalletService } from '@/service/BackupWalletService';

import { usePageState } from './usePageState';

const STALE_TIME = 30_000;

/** Why the backup status can't be used, for Pearl's logs. */
export const getBackupOwnerStatusErrorReason = (error?: Error | null) =>
  `Failed to read the linked backup wallet${error ? `: ${error.message}` : ''}`;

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
