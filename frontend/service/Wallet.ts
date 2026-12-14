import {
  BACKEND_URL,
  CONTENT_TYPE_JSON_UTF8,
  MiddlewareChain,
} from '@/constants';
import { MiddlewareWalletResponse, SafeCreationResponse } from '@/types';
import {
  BACKUP_OWNER_ERROR_CODES,
  BackupOwnerErrorCode,
} from '@/types/BackupWallet';
import { parseApiError } from '@/utils';

/** A Safe-creating request (`createSafe`, funding-run create) failed; `code` is set for a backup wallet `error_code`. */
export class SafeCreationError extends Error {
  constructor(
    message: string,
    readonly code?: BackupOwnerErrorCode,
  ) {
    super(message);
    this.name = 'SafeCreationError';
  }
}

const isBackupOwnerErrorCode = (code: unknown): code is BackupOwnerErrorCode =>
  BACKUP_OWNER_ERROR_CODES.includes(code as BackupOwnerErrorCode);

/** Throws a `SafeCreationError` carrying the response's backup wallet `error_code`, if any. */
export const throwSafeCreationError = async (
  response: Response,
  fallbackMessage: string,
): Promise<never> => {
  const body: { error?: string; error_code?: unknown } = await response
    .json()
    .catch(() => ({}));
  throw new SafeCreationError(
    body.error || fallbackMessage,
    isBackupOwnerErrorCode(body.error_code) ? body.error_code : undefined,
  );
};

/** The backup wallet is not one the middleware accepts: the user must link or pick another. */
export const isBackupWalletRefusal = (error: unknown) =>
  error instanceof SafeCreationError &&
  (error.code === 'BACKUP_OWNER_NOT_LINKED' ||
    error.code === 'BACKUP_OWNER_INVALID');

/** The middleware couldn't read the Pearl Safe owners to check the backup wallet; retryable. */
export const isBackupWalletCheckFailure = (error: unknown) =>
  error instanceof SafeCreationError &&
  error.code === 'BACKUP_OWNER_CHECK_FAILED';

/**
 * Returns a list of available wallets
 */
const getWallets = async (
  signal: AbortSignal,
): Promise<MiddlewareWalletResponse[]> =>
  fetch(`${BACKEND_URL}/wallet`, {
    signal,
  }).then((res) => {
    if (res.ok) return res.json();
    throw new Error('Failed to fetch wallets');
  });

const createEoa = async () =>
  fetch(`${BACKEND_URL}/wallet`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({ ledger_type: 'ethereum' }),
  }).then((res) => {
    if (res.ok) return res.json();
    throw new Error('Failed to create EOA');
  });

/**
 * Creates a new safe (master safe) on the specified chain with an optional backup owner.
 */
const createSafe = async (
  chain: MiddlewareChain,
  backup_owner?: string,
): Promise<SafeCreationResponse> =>
  fetch(`${BACKEND_URL}/wallet/safe`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({
      chain,
      backup_owner,
      transfer_excess_assets: true,
    }),
  }).then((res) =>
    res.ok ? res.json() : throwSafeCreationError(res, 'Failed to create safe'),
  );

/**
 * API call to get recovery seed phrase
 */
const getRecoverySeedPhrase = async (
  password: string,
): Promise<{ mnemonic: string[] }> => {
  const response = await fetch(`${BACKEND_URL}/wallet/mnemonic`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({ ledger_type: 'ethereum', password }),
  });

  return response.ok
    ? response.json()
    : parseApiError(response, 'Failed to login');
};

export const WalletService = {
  getWallets,
  createEoa,
  createSafe,
  getRecoverySeedPhrase,
};
