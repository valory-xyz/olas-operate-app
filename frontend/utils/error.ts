import {
  BACKUP_OWNER_ERROR_CODES,
  BackupOwnerErrorCode,
  isBackupWalletRefusalCode,
} from '@/types/BackupWallet';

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
  BACKUP_OWNER_ERROR_CODES.includes(code as BackupOwnerErrorCode);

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

export const isBackupWalletRefusal = (error: unknown) =>
  error instanceof SafeCreationError && isBackupWalletRefusalCode(error.code);

/** The middleware couldn't read the Pearl Safe owners to check the backup wallet; retryable. */
export const isBackupWalletCheckFailure = (error: unknown) =>
  error instanceof SafeCreationError &&
  error.code === 'BACKUP_OWNER_CHECK_FAILED';

/** Start stopped at the Safe step; the user has already been shown why. */
export class SafeEligibilityError extends Error {
  constructor() {
    super('Safe eligibility failed');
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
