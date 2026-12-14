import { getAddress } from 'ethers/lib/utils';
import { useCallback } from 'react';

import { BackupWalletError } from '@/service/BackupWalletService';
import { Address } from '@/types/Address';
import {
  BACKUP_WALLET_LINK_CHECK,
  getBackupWalletLinkCheck,
} from '@/utils/safe';

import { useApplyBackupOwner } from './useApplyBackupOwner';
import {
  getSafeOwnersReadErrorReason,
  getWalletsReadErrorReason,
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

  // The read the check is stuck on; BackupSignerGate logs it.
  const getLinkCheckErrorReason = () => {
    if (linkCheck !== BACKUP_WALLET_LINK_CHECK.Error) return null;
    if (masterSafes === undefined)
      return getWalletsReadErrorReason(walletsError);
    return getSafeOwnersReadErrorReason(masterSafesOwnersError);
  };
  const linkCheckErrorReason = getLinkCheckErrorReason();

  return { linkCheck, linkCheckErrorReason, link };
};
