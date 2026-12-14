export type BackupWalletType = 'web3auth' | 'manual';

/** Backup wallet `error_code`s the middleware returns on Safe creation and funding runs. */
export const BACKUP_OWNER_ERROR_CODES = [
  'BACKUP_OWNER_NOT_LINKED',
  'BACKUP_OWNER_CHECK_FAILED',
  'BACKUP_OWNER_CHANGED',
  'BACKUP_OWNER_INVALID',
] as const;

export type BackupOwnerErrorCode = (typeof BACKUP_OWNER_ERROR_CODES)[number];

/** The user must link, or pick, another backup wallet. */
export const isBackupWalletRefusalCode = (code?: BackupOwnerErrorCode) =>
  code === 'BACKUP_OWNER_NOT_LINKED' || code === 'BACKUP_OWNER_INVALID';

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
