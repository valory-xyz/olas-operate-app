import { BACKUP_OWNER_ERROR_CODE, ERROR_CODE } from '@/constants/errors';
import { BackupOwnerErrorCode } from '@/types/BackupWallet';
import type { BlockingBackupSignerStatus } from '@/utils/safe';

export type ApiErrorResponse = {
  error?: string;
  message?: string;
  [key: string]: unknown;
};

export type PasswordAttemptsState = 'slowed' | 'locked';

/** The middleware refused a password try without checking it: too many wrong tries. */
export class PasswordAttemptsError extends Error {
  constructor(
    readonly state: PasswordAttemptsState,
    /** Seconds until the next try is checked; `null` when there is no wait to count down. */
    readonly retryAfter: number | null,
  ) {
    super('Too many attempts');
    this.name = 'PasswordAttemptsError';
  }
}

/** The refusal a 429 `too_many_attempts` response carries, else `null`. */
export const toPasswordAttemptsError = (
  status: number,
  errorDetails: ApiErrorResponse | null,
): PasswordAttemptsError | null => {
  if (status !== 429) return null;
  if (errorDetails?.error !== ERROR_CODE.TOO_MANY_ATTEMPTS) return null;
  const { state, retry_after } = errorDetails;
  if (state !== 'slowed' && state !== 'locked') return null;
  return new PasswordAttemptsError(
    state,
    typeof retry_after === 'number' ? retry_after : null,
  );
};

/** Parses the API error response; a 429 `too_many_attempts` with a known `state` throws `PasswordAttemptsError`. */
export const parseApiError = async (
  response: Response,
  fallbackMessage = 'Something went wrong',
  createError: (
    message: string,
    errorDetails: ApiErrorResponse | null,
  ) => Error = (message) => new Error(message),
): Promise<never> => {
  let errorDetails: ApiErrorResponse | null = null;

  try {
    errorDetails = (await response.json()) as ApiErrorResponse;
  } catch {
    // silently ignore parse failure
  }

  const passwordAttemptsError = toPasswordAttemptsError(
    response.status,
    errorDetails,
  );
  if (passwordAttemptsError) throw passwordAttemptsError;

  const apiError = errorDetails?.error || errorDetails?.message;
  throw createError(apiError || fallbackMessage, errorDetails);
};

/** A Safe-creating request failed; `code` carries the middleware's backup wallet `error_code`, if any. */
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
  Object.values<unknown>(BACKUP_OWNER_ERROR_CODE).includes(code);

/** The user must link, or pick, another backup wallet. */
export const isBackupWalletRefusalCode = (code?: BackupOwnerErrorCode) =>
  code === BACKUP_OWNER_ERROR_CODE.NOT_LINKED ||
  code === BACKUP_OWNER_ERROR_CODE.INVALID;

export const parseSafeCreationError = (
  response: Response,
  fallbackMessage: string,
): Promise<never> =>
  parseApiError(
    response,
    fallbackMessage,
    (message, errorDetails) =>
      new SafeCreationError(
        message,
        isBackupOwnerErrorCode(errorDetails?.error_code)
          ? errorDetails.error_code
          : undefined,
      ),
  );

export const isBackupWalletRefusal = (
  error: unknown,
): error is SafeCreationError =>
  error instanceof SafeCreationError && isBackupWalletRefusalCode(error.code);

/** The middleware couldn't read the Pearl Safe owners to check the backup wallet; retryable. */
export const isBackupWalletCheckFailure = (error: unknown) =>
  error instanceof SafeCreationError &&
  error.code === BACKUP_OWNER_ERROR_CODE.CHECK_FAILED;

/** Start stopped at the Safe step; `status` is the backup signer status that stopped it. */
export class SafeEligibilityError extends Error {
  constructor(readonly status: BlockingBackupSignerStatus) {
    super(`Safe eligibility failed: ${status}`);
    this.name = 'SafeEligibilityError';
  }
}

/** What an error says, for the log. */
export const toLogText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Gets a user-friendly error message from an error object.
 */
export const getErrorMessage = (
  e: unknown,
  fallbackMessage = 'Something went wrong',
): string => {
  const message = e instanceof Error ? e.message : fallbackMessage;
  console.error(e);
  return message;
};
