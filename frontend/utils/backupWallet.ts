import { isAddress } from 'ethers/lib/utils';

import { Address } from '@/types/Address';
import { BackupOwnerStatus } from '@/types/BackupWallet';

/** A stored value that is not an address counts as none linked, so linking a wallet replaces it. */
export const toLinkedBackupOwner = (
  backupOwnerStatus: BackupOwnerStatus | undefined,
): Address | null | undefined => {
  if (backupOwnerStatus === undefined) return undefined;
  const linked = backupOwnerStatus.canonical_backup_owner;
  return linked && isAddress(linked) ? (linked as Address) : null;
};
