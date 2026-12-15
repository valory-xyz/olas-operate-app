import { useQuery } from '@tanstack/react-query';
import { isAddress } from 'ethers/lib/utils';
import { useContext } from 'react';

import {
  FIVE_MINUTE_INTERVAL,
  FIVE_SECONDS_INTERVAL,
  REACT_QUERY_KEYS,
} from '@/constants';
import { OnlineStatusContext } from '@/context/OnlineStatusProvider';
import { BackupWalletService } from '@/service/BackupWalletService';
import { Address, BackupOwnerStatus } from '@/types';

import { usePageState } from './usePageState';

const STALE_TIME = 30_000;

const withCause = (reason: string, error?: Error | null) =>
  error ? `${reason}: ${error.message}` : reason;

// Why a read the backup wallet depends on can't be used, for Pearl's logs.
export const getBackupOwnerStatusErrorReason = (error?: Error | null) =>
  withCause('Failed to read the linked backup wallet', error);
export const getWalletsReadErrorReason = (error?: Error | null) =>
  withCause('Failed to read the wallets', error);
export const getSafeOwnersReadErrorReason = (error?: Error | null) =>
  error?.message ?? 'Failed to read Safe owners';

export const BACKUP_OWNER_STATUS_READ_STATE = {
  Loaded: 'loaded',
  Failed: 'failed',
  /** Loading, or the query is disabled. */
  Unknown: 'unknown',
} as const;

export type BackupOwnerStatusReadState =
  (typeof BACKUP_OWNER_STATUS_READ_STATE)[keyof typeof BACKUP_OWNER_STATUS_READ_STATE];

/** Status read before survives a failed refetch; only a read that never succeeded is `Failed`. */
export const getBackupOwnerStatusReadState = (
  backupOwnerStatus: BackupOwnerStatus | undefined,
  isError: boolean,
): BackupOwnerStatusReadState => {
  if (backupOwnerStatus !== undefined) {
    return BACKUP_OWNER_STATUS_READ_STATE.Loaded;
  }
  return isError
    ? BACKUP_OWNER_STATUS_READ_STATE.Failed
    : BACKUP_OWNER_STATUS_READ_STATE.Unknown;
};

/**
 * The linked wallet in a status read, `undefined` before one; a stored value that is not an
 * address counts as none linked, so linking a wallet replaces it.
 */
export const toLinkedBackupOwner = (
  backupOwnerStatus: BackupOwnerStatus | undefined,
): Address | null | undefined => {
  if (backupOwnerStatus === undefined) return undefined;
  const linked = backupOwnerStatus.canonical_backup_owner;
  return linked && isAddress(linked) ? (linked as Address) : null;
};

/**
 * A failed read is never settled, so a new Safe never takes a stale linked wallet; a refetch
 * in flight changes nothing, since a link replaces the cached value.
 */
export const getLinkedBackupOwnerRead = (
  backupOwnerStatus: BackupOwnerStatus | undefined,
  { isError }: { isError: boolean },
): {
  linkedBackupOwner?: Address | null;
  linkedBackupOwnerReadFailed: boolean;
} => {
  if (isError) return { linkedBackupOwnerReadFailed: true };
  return {
    linkedBackupOwner: toLinkedBackupOwner(backupOwnerStatus),
    linkedBackupOwnerReadFailed: false,
  };
};

export const useBackupOwnerStatus = () => {
  const { isOnline } = useContext(OnlineStatusContext);
  const { isUserLoggedIn } = usePageState();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
    queryFn: BackupWalletService.getBackupOwnerStatus,
    enabled: isOnline && isUserLoggedIn,
    staleTime: STALE_TIME,
    // A failed read blocks new Safes, so retry it quickly.
    refetchInterval: (query) =>
      query.state.status === 'error'
        ? FIVE_SECONDS_INTERVAL
        : FIVE_MINUTE_INTERVAL,
    // Start and Auto-Run wait on a failed read, so it must recover with Pearl in the tray.
    refetchIntervalInBackground: true,
  });

  return {
    backupOwnerStatus: data,
    isLoading,
    isError,
    error,
    refetch,
  };
};

export const useLinkedBackupOwnerRead = () => {
  const { backupOwnerStatus, isError } = useBackupOwnerStatus();
  return getLinkedBackupOwnerRead(backupOwnerStatus, { isError });
};
