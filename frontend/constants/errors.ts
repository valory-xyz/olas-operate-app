export const ERROR_CODE = {
  INSUFFICIENT_SIGNER_GAS: 'INSUFFICIENT_SIGNER_GAS',
  SERVICE_PACKAGE_DOWNLOAD_FAILED: 'SERVICE_PACKAGE_DOWNLOAD_FAILED',
  // The `error` of a 429 from a password-checking route.
  TOO_MANY_ATTEMPTS: 'too_many_attempts',
  // Substrings of the wrapped backend error returned from PUT /api/account.
  // Middleware emits "Failed to update password: <literal>", so checks
  // should use Error#message.includes(...) — not equality.
  MSG_INVALID_PASSWORD: 'Password is not valid.',
  MSG_INVALID_MNEMONIC: 'Seed phrase is not valid.',
} as const;

/** Shown in a password prompt while the middleware refuses password tries. */
export const PASSWORD_ATTEMPTS_MESSAGE = {
  slowed: (seconds: number) =>
    `Too many attempts. Try again in ${seconds} seconds.`,
  locked: 'Too many attempts. Restart Pearl to try again.',
  /** Sign In also offers recovery, which clears the lock. */
  lockedSignIn:
    'Too many attempts. Restart Pearl, or use the recovery options below.',
} as const;

export const INCORRECT_PASSWORD_MESSAGE =
  'Incorrect password. Please try again.';

/** Backup wallet `error_code`s the middleware returns on Safe creation and funding runs. */
export const BACKUP_OWNER_ERROR_CODE = {
  NOT_LINKED: 'BACKUP_OWNER_NOT_LINKED',
  CHECK_FAILED: 'BACKUP_OWNER_CHECK_FAILED',
  CHANGED: 'BACKUP_OWNER_CHANGED',
  INVALID: 'BACKUP_OWNER_INVALID',
} as const;

export type InsufficientGasErrorBody = {
  error_code: typeof ERROR_CODE.INSUFFICIENT_SIGNER_GAS;
  chain: string;
  // Always a decimal string — backend serialises this way to preserve
  // precision beyond Number.MAX_SAFE_INTEGER (e.g. Polygon's 8×10^18 wei).
  // Accepting a JSON number here would already have lost precision at
  // JSON.parse time, so we reject non-string values defensively.
  prefill_amount_wei: string;
};

export const isInsufficientGasError = (
  value: unknown,
): value is InsufficientGasErrorBody => {
  if (!value || typeof value !== 'object') return false;
  const maybe = value as Record<string, unknown>;
  return (
    maybe.error_code === ERROR_CODE.INSUFFICIENT_SIGNER_GAS &&
    typeof maybe.chain === 'string' &&
    typeof maybe.prefill_amount_wei === 'string'
  );
};

export type ServicePackageDownloadErrorBody = {
  error_code: typeof ERROR_CODE.SERVICE_PACKAGE_DOWNLOAD_FAILED;
};

export const isServicePackageDownloadError = (
  value: unknown,
): value is ServicePackageDownloadErrorBody => {
  if (!value || typeof value !== 'object') return false;
  const maybe = value as Record<string, unknown>;
  return maybe.error_code === ERROR_CODE.SERVICE_PACKAGE_DOWNLOAD_FAILED;
};
