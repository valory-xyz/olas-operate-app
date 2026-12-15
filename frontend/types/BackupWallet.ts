import type { BACKUP_OWNER_ERROR_CODE } from '@/constants/errors';

export type BackupWalletType = 'web3auth' | 'manual';

export type BackupOwnerErrorCode =
  (typeof BACKUP_OWNER_ERROR_CODE)[keyof typeof BACKUP_OWNER_ERROR_CODE];

/** Response of `WEB3AUTH_STATUS_URL` */
export type Web3AuthStatusResponse = {
  enabled: boolean;
};

export type BackupOwnerStatusChain = {
  chain: string;
  safe: string;
  current_backup_owner: string | null;
  is_synced: boolean;
};

export type BackupOwnerStatus = {
  canonical_backup_owner: string | null;
  all_chains_synced: boolean;
  any_backup_missing: boolean;
  existing_backup_on_any_chain: boolean;
  chains: BackupOwnerStatusChain[];
  chains_without_safe: string[];
};
