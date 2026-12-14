import { getAddress } from 'ethers/lib/utils';
import { useCallback } from 'react';

import { BackupWalletError } from '@/service/BackupWalletService';
import { Address } from '@/types/Address';
import { getBackupWalletLinkCheck } from '@/utils/safe';

import { useApplyBackupOwner } from './useApplyBackupOwner';
import { useMultisigs } from './useMultisig';
import { useMasterWalletContext } from './useWallet';

/**
 * Links `address` as the backup wallet, with the account password, for a new Pearl Safe.
 * `linkCheck` says whether that leaves every existing Pearl Safe as it is; only then may
 * `link` run. A wallet already linked counts as linked.
 */
export const useLinkBackupWallet = (address?: Address) => {
  const { masterSafes, masterEoa } = useMasterWalletContext();
  const { masterSafesOwners, masterSafesOwnersIsError } =
    useMultisigs(masterSafes);
  const { mutateAsync: applyBackupOwner } = useApplyBackupOwner();

  const linkCheck = address
    ? getBackupWalletLinkCheck({
        address,
        masterSafes,
        masterSafesOwners,
        isOwnersError: masterSafesOwnersIsError,
        masterEoa,
      })
    : null;

  const link = useCallback(
    async (password: string) => {
      if (!address) throw new Error('No backup wallet to link');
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
    [address, applyBackupOwner],
  );

  return { linkCheck, link };
};
