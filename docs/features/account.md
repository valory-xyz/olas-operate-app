# Account

## Overview

Account management handles user identity: creating a password-protected local account, logging in, changing passwords, and recovering access when keys are lost. The account is the root of the wallet hierarchy — creating an account derives the mnemonic from which all wallets are generated.

```
Account (password-protected)
  └── Master EOA (derived from mnemonic)
        └── Master Safes (one per chain)
              └── Agent Wallets (per service)
```

## Source of truth

- `frontend/service/Account.ts` — account create, login, password update
- `frontend/service/Recovery.ts` — recovery status, preparation, completion
- `frontend/context/SetupProvider.tsx` — setup wizard state (current screen + backup signer)
- `frontend/hooks/useSetup.ts` — setup navigation + backup signer persistence to Electron store
- `frontend/hooks/useAccountCheck.ts` — the account check behind the first screen
- `frontend/hooks/useCreateFirstWallet.ts` — creates the first wallet, for sign up and for a sign in without one
- `frontend/components/SetupPage/SetupWelcome.tsx` — chooses the first screen
- `frontend/hooks/useValidatePassword.ts` — password validation via login attempt
- `frontend/hooks/usePasswordLimiter.ts` — too-many-attempts state shared by every password prompt
- `frontend/hooks/useMnemonicExists.ts` — mnemonic existence flag (Electron store)
- `frontend/hooks/useRecoveryPhraseBackup.ts` — recovery phrase backup flag (Electron store)
- `frontend/hooks/useBackupSigner.ts` — resolves the backup signer and its readiness (see `wallet.md`)
- `frontend/types/Recovery.ts` — recovery types (`RecoveryStatus`, `ExtendedWallet`, `RecoveryPrepareProcess`, etc.)

## Contract / schema

### Account API (`AccountService`)

Methods: `getAccount`, `createAccount`, `updateAccount`, `loginAccount`, `resetAccountWithMnemonic`, `getPasswordLimiterStatus`. See [middleware API docs](https://github.com/valory-xyz/olas-operate-middleware/blob/main/docs/api.md) for endpoint details.

All use `CONTENT_TYPE_JSON_UTF8` headers. Non-ok responses throw via `parseApiError` (except `getAccount` which throws a generic error). `parseApiError` parses the response body as JSON and reads `error` or `message` (preferring `error`), falling back to its `fallbackMessage` argument if neither is present or if JSON parsing fails. Backend typically returns `{ "error": "..." }` with HTTP 400/401/404/409. A `429` whose `error` is `too_many_attempts` and whose `state` is `slowed` or `locked` throws `PasswordAttemptsError` (`state`, `retryAfter` in seconds or `null`) instead.

Example: `getAccount` response:
```json
{ "is_setup": true, "status": "ready" }
```

`status` is `ready`, `missing` (the account file is missing but other account data exists) or `none` (no account data at all). Only `none` may lead to sign up.

Example: `createAccount` with password too short (HTTP 400):
```json
{ "error": "Password must be at least 8 characters long" }
```

Example: `createAccount` when account already exists (HTTP 409):
```json
{ "error": "Account already exists" }
```

Example: `loginAccount` success (HTTP 200):
```json
{ "message": "Login successful" }
```

Example: `loginAccount` invalid password (HTTP 401):
```json
{ "error": "Invalid password" }
```

Example: `loginAccount` no account (HTTP 404):
```json
{ "error": "Account not found" }
```

Example: `updateAccount` request:
```json
{ "old_password": "currentpass", "new_password": "newpass123" }
```

Example: a password-checking route refusing a try (HTTP 429):
```json
{ "error": "too_many_attempts", "state": "slowed", "retry_after": 5 }
```

Example: `getPasswordLimiterStatus` response (`GET /account/password_limiter`, needs no login; `state` is `open`, `slowed` or `locked`, `retry_after` is `null` unless slowed):
```json
{ "state": "slowed", "retry_after": 5 }
```

### Recovery API (`RecoveryService`)

Methods: `getRecoveryStatus`, `getExtendedWallet`, `getRecoveryFundingRequirements`, `prepareRecovery`, `completeRecovery`. See [middleware API docs](https://github.com/valory-xyz/olas-operate-middleware/blob/main/docs/api.md) for endpoint details.

All accept optional `AbortSignal`. The backend response for `getRecoveryStatus` includes additional fields (`num_safes`, `num_safes_with_new_wallet`, `num_safes_with_old_wallet`, etc.) that the frontend does not type or consume.

Example: `getRecoveryStatus` response (only fields used by frontend `RecoveryStatus` type):
```json
{
  "prepared": true,
  "bundle_id": "recovery_bundle_7f3a2b",
  "has_swaps": false,
  "has_pending_swaps": true
}
```

Example: `prepareRecovery` request/response:

Request:
```json
{ "new_password": "newpass123" }
```

Response:
```json
{
  "id": "recovery_bundle_7f3a2b",
  "wallets": [{
    "current_wallet": {
      "address": "0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE",
      "safes": { "gnosis": "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C" },
      "safe_chains": ["gnosis"],
      "ledger_type": "ethereum",
      "safe_nonce": 8778523976991075659331170829352821736443506761734954639667311334066645078123
    },
    "new_wallet": {
      "address": "0x7A1b537d2F56bBaE9e57Ca04bC0E2BFd2E176C2a",
      "safes": { "gnosis": "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C" },
      "safe_chains": ["gnosis"],
      "ledger_type": "ethereum",
      "safe_nonce": 8778523976991075659331170829352821736443506761734954639667311334066645078123
    },
    "new_mnemonic": ["creek", "salute", "fury", "panel", "invest", "mixture", "filter", "bright", "smooth", "avocado", "grain", "exhibit"]
  }]
}
```

Example: `getRecoveryFundingRequirements` response:
```json
{
  "balances": {
    "gnosis": { "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C": { "0x0000000000000000000000000000000000000000": "1000000000000000000" } }
  },
  "total_requirements": {
    "gnosis": { "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C": { "0x0000000000000000000000000000000000000000": "500000000000000000" } }
  },
  "refill_requirements": {
    "gnosis": { "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C": { "0x0000000000000000000000000000000000000000": "0" } }
  },
  "is_refill_required": false,
  "pending_backup_owner_swaps": { "gnosis": [] }
}
```

Example: `getExtendedWallet` response:
```json
[{
  "address": "0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE",
  "safes": {
    "gnosis": {
      "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C": {
        "backup_owners": ["0x2455556c4bd75975ccFa293B87476Fb0d6CB5524"],
        "balances": { "0x0000000000000000000000000000000000000000": "1000000000000000000" }
      }
    }
  },
  "safe_chains": ["gnosis"],
  "ledger_type": "ethereum",
  "safe_nonce": 8778523976991075659331170829352821736443506761734954639667311334066645078123,
  "balances": {
    "gnosis": { "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C": { "0x0000000000000000000000000000000000000000": "1000000000000000000" } }
  },
  "extended_json": true,
  "consistent_safe_address": true,
  "consistent_backup_owner": true,
  "consistent_backup_owner_count": true
}]
```

### Recovery types

Defined in `frontend/types/Recovery.ts`: `RecoveryStatus`, `RecoveryPrepareProcess`, `RecoveryFundingRequirements`. Key field: `has_swaps` on `RecoveryStatus` — when true, login is blocked until recovery is completed.

### Setup state

Defined as `SetupObjectType` in `frontend/context/SetupProvider.tsx`. Tracks current screen, previous screen (for back navigation), and optional backup signer.

Initial state: `{ state: SETUP_SCREEN.Welcome, prevState: null, backupSigner: undefined }`.

## Runtime behavior

### Setup flow (`useSetup`)

- `goto(screen)` — updates setup state, preserving previous screen for back navigation
- `setBackupSigner({ address, type })` — persists to Electron store as `lastProvidedBackupWallet`
- **Sync effect:** On mount and when `storeState.lastProvidedBackupWallet` changes, syncs the stored value back into `setupObject.backupSigner`. Uses `Object.assign` (mutates in place, React won't necessarily re-render from this alone).

### Password validation (`useValidatePassword`)

Validates by attempting `AccountService.loginAccount(password)`. `checkPassword` returns:

| Result | When |
|---|---|
| `valid` | login succeeded |
| `invalid` | only a `401`, which `loginAccount` throws as `LoginRejectedError` |
| `refused` | a `PasswordAttemptsError`; recorded for every prompt via `useOnPasswordRefused` (see below), not logged |
| `failed` | any other failure, e.g. an unreachable middleware; logged with `logEvent` |

`validatePassword` is `checkPassword(...) === 'valid'`. The hook returns `isLoading` (the `useMutation` pending flag), `lastCheck` (the latest result, `null` before the first check and while one runs), `checkPassword` and `validatePassword`.

`BackupWalletPasswordModal` shows "Password is not valid" only for `invalid`; for `failed` it shows `BACKUP_WALLET_LINK_FAILED_MESSAGE`, the same copy as a failed link, since the user's next step is the same; for `refused` it shows the limiter message below.

### Password attempt limiter (`usePasswordLimiter`)

The middleware refuses password tries after too many wrong ones: `slowed` (wait `retry_after` seconds) or `locked` (until Pearl restarts, the password is reset with the recovery phrase, or a backup-wallet recovery completes). Every password prompt reads one shared React Query entry (`PASSWORD_LIMITER_KEY`):

- **Status read:** `getPasswordLimiterStatus` runs each time a prompt mounts (`refetchOnMount: 'always'`, no retry). A failed read is logged with `logEvent` and never blocks the prompt: the state an earlier read cached is ignored while the latest read has failed. A refusal recorded by `useOnPasswordRefused` (marked `refused` in the entry) survives a failed read: `locked` until a read succeeds or a reset (see **Reset**), `slowed` until its wait ends.
- **Refusal:** `useOnPasswordRefused` writes the refusal's `state` and `retry_after` into the entry, cancelling any status read in flight so it cannot overwrite it. A `slowed` refusal without a wait is stored as a one-second wait and the status is re-read.
- **Countdown:** the deadline is the entry's update time plus `retry_after`, so every open prompt shows the same remaining seconds. When it reaches zero the status is re-read.
- **Output:** `message` is `PASSWORD_ATTEMPTS_MESSAGE.locked` while locked, `PASSWORD_ATTEMPTS_MESSAGE.slowed(seconds)` while a wait remains, else `null`; `isBlocked` is `message !== null`; `isLocked` is whether the state is `locked`. The hook also returns `onRefused`.
- **Reset:** `useOnPasswordLimiterReset` sets the entry to `open`. It is called after either way the middleware clears its limiter: `SetNewPasswordViaSRP` after a recovery-phrase password reset succeeds, and `ApproveWithBackupWallet` after `RecoveryService.completeRecovery` (backup-wallet recovery) succeeds.

Prompts that use it show `message` in place of their own error, where the table below says, and disable submit while `isBlocked`:

| Prompt | Where the message shows |
|---|---|
| `SetupWelcomeLogin` (Sign In) | a persistent error toast, removed when the message clears; the recovery options stay available while it shows |
| `BackupWalletPasswordModal` | the modal's error alert; the modal mounts only while open, so the status is read on open |
| `EnterPasswordBeforeWithdrawal` | the error alert (a refusal from the withdrawal request itself returns to this prompt) |
| `RecoveryModal` (via `useRecoverySeedPhrase`) | the password step's error alert |
| `UpdatePasswordScreen` | the current-password field's error |

### First screen (`SetupWelcome`)

`useWelcomeScreen` takes the first row that matches:

| State | Screen |
|---|---|
| A recovery swap is unfinished | Recovery in progress |
| Recovery status loading, unless sign in already shows | Spinner |
| Account `missing` | "Couldn't Read Your Pearl Account": the file is missing |
| No account check worked for 30 seconds, or the Pearl store didn't load in them | "Couldn't Read Your Pearl Account": Pearl couldn't check |
| Account `ready` | Sign in |
| Account `none` and the store has loaded | Sign up; clears the store once |
| Anything else | Spinner |

- **Connection:** the account check runs again on every connection change and keeps its last answer, so an offline start needs no restart and a later failed check doesn't replace sign in.
- **After sign in:** routing waits for a selected agent, readable or not, or for both `services` and `unreadableAgents` to be empty. A selected agent that can't be read opens the main page, never the setup.

### Mnemonic existence flag (`useMnemonicExists`)

Reads `storeState.mnemonicExists` from Electron store. Exposes `setMnemonicExists(exists: boolean)` — a general-purpose setter that can write `true` or `false`.

### Recovery phrase backup flag (`useRecoveryPhraseBackup`)

Reads `storeState.recoveryPhraseBackedUp` from Electron store, coerced to boolean via `!!`. Exposes `markAsBackedUp()` — a one-way setter that only writes `true` and only when `isBackedUp` is currently `false`. There is no way to unmark the backup through this hook.

## Failure / guard behavior

| Condition | Behavior |
|---|---|
| `getAccount` returns non-ok | Throws `"Failed to get account (HTTP <status>)"`; `useAccountCheck` retries for 30 seconds, then the first screen says Pearl couldn't check the account |
| `getAccount` returns a `status` it doesn't know | Throws, and is handled the same way |
| Signing in finds no wallet (sign up stopped halfway) | Once the Pearl store has loaded, the wallet is created, then the setup goes on at the backup wallet step |
| In sign up, the login or the wallet creation fails after the account was created | The error shows and the first screen opens: signing in creates the wallet |
| The wallet can't be created | The middleware's error text shows ("Internal server error. Please check the logs." on a `500`), and the reason is in the middleware's own log; the user can try again |
| `createAccount` / `updateAccount` / `loginAccount` returns non-ok | `parseApiError` extracts error message from response body and throws (`loginAccount`: `LoginRejectedError` on `401`) |
| Recovery endpoints return non-ok | Each throws its own descriptive error string (e.g., `"Failed to fetch recovery status"`) |
| A password-checking route returns `429` `too_many_attempts` | `PasswordAttemptsError`; the prompt records it with `onRefused` and shows the limiter message with submit disabled |
| `getPasswordLimiterStatus` fails | Logged; the prompt is not blocked |
| `has_swaps` is `true` in recovery status | Login blocked until recovery is completed — enforced by `SharedProvider` (fetches recovery status) and `SetupWelcome` (redirects to recovery flow), not by `RecoveryService` itself |

## Test-relevant notes

- **`AccountService`** and **`RecoveryService`** are pure API clients — test by mocking `fetch`. Account service uses `parseApiError` for non-ok responses (except `getAccount`). Recovery service throws generic errors.
- **`useSetup`** sync effect uses `Object.assign` to mutate `prev` — this is an intentional pattern (mutate-in-place avoids a re-render cycle), but means the `setSetupObject` callback doesn't create a new reference.
- **`useValidatePassword`** wraps `loginAccount` in a mutation — test the `checkPassword` result (`valid` / `invalid` / `refused` / `failed`), `lastCheck` and `validatePassword`'s boolean, not the mutation internals.
- **`usePasswordLimiter`** state lives in the React Query cache: prompts rendered under one `QueryClient` share it, so use one wrapper per test to share a countdown. Its countdown runs on `Date.now()`; use fake timers.
- **`SetupProvider`** is trivial — just `useState` with initial values. No logic to test beyond state setting.
- **Electron store keys used:** `mnemonicExists`, `recoveryPhraseBackedUp`, `lastProvidedBackupWallet` (object with `address` and `type`).
