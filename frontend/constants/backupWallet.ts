import { FormItemProps } from 'antd';

export const BACKUP_WALLET_INVALID_ADDRESS_MESSAGE =
  'Please input a valid backup wallet address!';

export const BACKUP_WALLET_FIELD_RULES: FormItemProps['rules'] = [
  {
    required: true,
    pattern: /^0x[a-fA-F0-9]{40}$/,
    type: 'string',
    message: BACKUP_WALLET_INVALID_ADDRESS_MESSAGE,
  },
];

/** Onboarding refused to create the Pearl Safe: a new backup wallet must be chosen. */
export const BACKUP_SIGNER_NOT_SET_MESSAGE =
  'The backup wallet is not set. Set a backup wallet, then try again.';

/** Onboarding refused to create the Pearl Safe: the backup wallet is still being checked. */
export const BACKUP_SIGNER_CHECKING_MESSAGE =
  'Still checking your backup wallet. Try again in a moment.';

/** Onboarding: the middleware refused the setup backup wallet, so the user confirms one at the backup step. */
export const CONFIRM_BACKUP_WALLET_MESSAGE =
  'Please confirm your backup wallet to continue.';

/** The password modal couldn't link: the password check itself failed, or the link did after a valid password. */
export const BACKUP_WALLET_LINK_FAILED_MESSAGE =
  "Couldn't link your backup wallet. Please try again.";

/** A backup-wallet check (linked status or Safe owners) failed; the user retries. */
export const BACKUP_WALLET_CHECK_FAILED_MESSAGE =
  "Couldn't check your backup wallet. Please try again.";

/** The backup wallet can't be checked (a read keeps failing); shown at login, on setup screens and on refusal. */
export const BACKUP_SIGNER_UNAVAILABLE_MESSAGE =
  "Couldn't check your backup wallet. Pearl keeps retrying — check your connection.";
