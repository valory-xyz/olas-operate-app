export type BackupWalletType = 'web3auth' | 'manual';

/**
 * Why the middleware refused a new Pearl Safe's backup wallet: `error_code` on
 * `POST /api/wallet/safe`, `POST /api/funding_run` and a funding run's `error`.
 */
export const BACKUP_OWNER_ERROR_CODES = [
  'BACKUP_OWNER_NOT_LINKED',
  'BACKUP_OWNER_CHECK_FAILED',
  'BACKUP_OWNER_CHANGED',
  'BACKUP_OWNER_INVALID',
] as const;

export type BackupOwnerErrorCode = (typeof BACKUP_OWNER_ERROR_CODES)[number];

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
