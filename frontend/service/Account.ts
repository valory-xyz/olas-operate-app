import { CONTENT_TYPE_JSON_UTF8 } from '@/constants/headers';
import { BACKEND_URL } from '@/constants/urls';
import { parseApiError, PasswordAttemptsState } from '@/utils/error';

/** The middleware refused the password itself, as opposed to a request that failed. */
export class LoginRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LoginRejectedError';
  }
}

/** The password limiter's state; `retry_after` is in seconds, `null` unless slowed. */
export type PasswordLimiterStatus = {
  state: 'open' | PasswordAttemptsState;
  retry_after: number | null;
};

/** `missing`: there is account data, but not the file with the account's details. */
const ACCOUNT_STATUSES = ['ready', 'missing', 'none'] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

const getAccount = (): Promise<{ is_setup: boolean; status: AccountStatus }> =>
  fetch(`${BACKEND_URL}/account`, {
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  }).then(async (res) => {
    if (!res.ok) throw new Error(`Failed to get account (HTTP ${res.status})`);
    const account = await res.json();
    if (!ACCOUNT_STATUSES.includes(account.status)) {
      throw new Error(`Unknown account status: ${account.status}`);
    }
    return account;
  });

/**
 * Creates a local user account
 */
const createAccount = (password: string) =>
  fetch(`${BACKEND_URL}/account`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({ password }),
  }).then((response) =>
    response.ok
      ? response.json()
      : parseApiError(response, 'Failed to create account'),
  );

/**
 * Updates user's password
 */
const updateAccount = (oldPassword: string, newPassword: string) =>
  fetch(`${BACKEND_URL}/account`, {
    method: 'PUT',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({
      old_password: oldPassword,
      new_password: newPassword,
    }),
  }).then((response) =>
    response.ok
      ? response.json()
      : parseApiError(response, 'Failed to update account'),
  );

/**
 * Logs in a user
 */
const loginAccount = (password: string) =>
  fetch(`${BACKEND_URL}/account/login`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({ password }),
  }).then((response) =>
    response.ok
      ? response.json()
      : parseApiError(response, 'Failed to login', (message) =>
          response.status === 401
            ? new LoginRejectedError(message)
            : new Error(message),
        ),
  );

/**
 * Resets user's password using the Secret Recovery Phrase (mnemonic)
 */
const resetAccountWithMnemonic = (mnemonic: string, newPassword: string) =>
  fetch(`${BACKEND_URL}/account`, {
    method: 'PUT',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({
      mnemonic,
      new_password: newPassword,
    }),
  }).then((response) =>
    response.ok
      ? response.json()
      : parseApiError(response, 'Failed to reset account password'),
  );

/** Needs no login, so Sign In can show the state before a try. */
const getPasswordLimiterStatus = (): Promise<PasswordLimiterStatus> =>
  fetch(`${BACKEND_URL}/account/password_limiter`, {
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  }).then((response) =>
    response.ok
      ? response.json()
      : parseApiError(response, 'Failed to get password limiter status'),
  );

export const AccountService = {
  getAccount,
  createAccount,
  updateAccount,
  loginAccount,
  resetAccountWithMnemonic,
  getPasswordLimiterStatus,
};
