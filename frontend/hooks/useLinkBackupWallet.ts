import { getAddress } from 'ethers/lib/utils';
import { useCallback } from 'react';

import { BackupWalletError } from '@/service/BackupWalletService';
import { Address } from '@/types/Address';
import {
  BACKUP_WALLET_LINK_CHECK,
  BackupWalletLinkCheck,
  getBackupWalletLinkCheck,
} from '@/utils/safe';

import { useApplyBackupOwner } from './useApplyBackupOwner';
import {
  BACKUP_OWNER_STATUS_READ_STATE,
  getBackupOwnerStatusErrorReason,
  getBackupOwnerStatusReadState,
  getSafeOwnersReadErrorReason,
  getWalletsReadErrorReason,
  useBackupOwnerStatus,
} from './useBackupOwnerStatus';
import { useMultisigs } from './useMultisig';
import { useMasterWalletContext } from './useWallet';

/** Links a backup wallet with the password; one already linked counts as linked. */
export const useApplyBackupWalletLink = () => {
  const { mutateAsync: applyBackupOwner } = useApplyBackupOwner();

  return useCallback(
    async (address: Address, password: string) => {
      try {
        await applyBackupOwner({
          backup_owner: getAddress(address.toLowerCase()),
          password,
        });
      } catch (e) {
        if (e instanceof BackupWalletError && e.code === 'ALREADY_LINKED') {
          return;
        }
        throw e;
      }
    },
    [applyBackupOwner],
  );
};

/** The link check, with the failed read's reason (for Pearl's logs) when it is `Error`; `null` with no address. */
export type BackupWalletLinkCheckResult =
  | { linkCheck: typeof BACKUP_WALLET_LINK_CHECK.Error; reason: string }
  | {
      linkCheck: Exclude<
        BackupWalletLinkCheck,
        typeof BACKUP_WALLET_LINK_CHECK.Error
      > | null;
    };

/** Links `address` as the backup wallet, refusing whenever `linkCheck` is not `Allowed`. */
export const useLinkBackupWallet = (address?: Address) => {
  const {
    masterSafes,
    masterEoa,
    isError: isWalletsError,
    error: walletsError,
  } = useMasterWalletContext();
  const {
    masterSafesOwners,
    masterSafesOwnersIsError,
    masterSafesOwnersError,
  } = useMultisigs(masterSafes);
  const applyBackupWalletLink = useApplyBackupWalletLink();

  const linkCheck = address
    ? getBackupWalletLinkCheck({
        address,
        masterSafes,
        masterSafesOwners,
        isWalletsError: !!isWalletsError,
        isOwnersError: masterSafesOwnersIsError,
        masterEoa,
      })
    : null;

  const link = useCallback(
    async (password: string) => {
      if (!address || linkCheck !== BACKUP_WALLET_LINK_CHECK.Allowed) {
        throw new Error(`Backup wallet can't be linked: ${linkCheck}`);
      }
      await applyBackupWalletLink(address, password);
    },
    [address, linkCheck, applyBackupWalletLink],
  );

  const getCheckResult = (): BackupWalletLinkCheckResult => {
    if (linkCheck !== BACKUP_WALLET_LINK_CHECK.Error) return { linkCheck };
    // The read the check is stuck on.
    const reason =
      masterSafes === undefined
        ? getWalletsReadErrorReason(walletsError)
        : getSafeOwnersReadErrorReason(masterSafesOwnersError);
    return { linkCheck, reason };
  };

  return { ...getCheckResult(), link };
};

/** What to do about linking `address` before a new Pearl Safe is created with it. */
export type BackupWalletLinkAction =
  /** No address to link, or a backup wallet is already linked: go ahead. */
  | { action: 'proceed' }
  /** The linked status or the link check is still loading: wait. */
  | { action: 'pending' }
  /** A read the decision needs failed; `reason` is for Pearl's logs. */
  | { action: 'unreadable'; reason: string }
  /** Linking would change an existing Pearl Safe: link in Settings instead. */
  | { action: 'changesSafe' }
  /** Ask for the password, then `link`. */
  | { action: 'needsPassword' };

/** Decides whether `address` must be linked before a new Pearl Safe is created with it. */
export const useBackupWalletLinkAction = (address?: Address) => {
  const {
    backupOwnerStatus,
    isError: isStatusError,
    error: statusError,
    refetch: refetchStatus,
  } = useBackupOwnerStatus();
  const { link, ...check } = useLinkBackupWallet(address);

  const getLinkAction = (): BackupWalletLinkAction => {
    if (!address) return { action: 'proceed' };
    const readState = getBackupOwnerStatusReadState(
      backupOwnerStatus,
      isStatusError,
    );
    if (readState === BACKUP_OWNER_STATUS_READ_STATE.Failed) {
      return {
        action: 'unreadable',
        reason: getBackupOwnerStatusErrorReason(statusError),
      };
    }
    if (readState === BACKUP_OWNER_STATUS_READ_STATE.Unknown) {
      return { action: 'pending' };
    }
    // A linked wallet is the one Safe creation uses, so it is never relinked here.
    if (backupOwnerStatus?.canonical_backup_owner) return { action: 'proceed' };
    switch (check.linkCheck) {
      case BACKUP_WALLET_LINK_CHECK.Allowed:
        return { action: 'needsPassword' };
      case BACKUP_WALLET_LINK_CHECK.ChangesSafe:
        return { action: 'changesSafe' };
      case BACKUP_WALLET_LINK_CHECK.Error:
        return { action: 'unreadable', reason: check.reason };
      default:
        return { action: 'pending' };
    }
  };

  return {
    linkAction: getLinkAction(),
    linkedWallet: backupOwnerStatus?.canonical_backup_owner ?? null,
    link,
    refetchStatus,
  };
};
