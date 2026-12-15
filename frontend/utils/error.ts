import { BACKUP_OWNER_ERROR_CODE } from '@/constants/errors';
import { BackupOwnerErrorCode } from '@/types/BackupWallet';

export type ApiErrorResponse = {
  error?: string;
  message?: string;
  [key: string]: unknown;
};

/**
 * Parses the API error response.
 */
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

  const apiError = errorDetails?.error || errorDetails?.message;
  throw createError(apiError || fallbackMessage, errorDetails);
};

/** The middleware refused the password itself, as opposed to a request that failed. */
export class LoginRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LoginRejectedError';
  }
}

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
  constructor(readonly status?: string) {
    super(`Safe eligibility failed${status ? `: ${status}` : ''}`);
    this.name = 'SafeEligibilityError';
  }
}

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
