# Wallet

## Overview

Wallet management handles the full wallet hierarchy: fetching wallets from the middleware, creating EOAs and multisig Safes, resolving backup signers, querying on-chain multisig owners, and managing the Pearl Wallet UI state for deposits and withdrawals. All agent operations depend on wallets — services are deployed to agent wallets funded from master wallets.

```
Master EOA (single, derived from mnemonic)
  └── Master Safes (one per chain, multisig with backup signer)
        └── Agent Wallets (created per service deployment)
```

## Source of truth

- `frontend/service/Wallet.ts` — wallet fetch, EOA/Safe creation, mnemonic retrieval
- `frontend/utils/error.ts` — `SafeCreationError` (carries any backup wallet `error_code`), `isBackupWalletRefusal` (`NOT_LINKED`/`INVALID`), `isBackupWalletCheckFailure` (`CHECK_FAILED`)
- `frontend/hooks/useLinkBackupWallet.ts` — exposes `linkCheck` (`getBackupWalletLinkCheck` in `utils/safe.ts`: allowed only with no Pearl Safe, or when the wallet is already the only backup owner on every one) and a `link(password)` that refuses unless it is `Allowed`; `useApplyBackupWalletLink` is the shared link step (ALREADY_LINKED counts as linked), also used by `useApplyBackupDuringSetup`
- `frontend/hooks/useSendToLinkBackupWallet.ts` — after a refusal: the confirm-wallet message, then the backup step during onboarding, else Settings
- `frontend/components/ui/BackupWalletPasswordModal.tsx` — the account-password modal shown before the backup wallet changes (title defaults to "Authorize Backup Wallet Setup"; Settings' Update flow passes "Authorize Wallet Update"), shared by Settings' Add and Update flows, `BackupSignerGate` (the onboarding funding screens) and a funding run's Retry
- `frontend/context/MasterWalletProvider.tsx` — master wallet state (EOA + Safes from API, polling)
- `frontend/hooks/useMoneyAction.ts` / `frontend/components/MoneyAction/` — sending money and showing what happened to it (see *Money requests*)
- `frontend/utils/moneyRequest.ts` / `frontend/types/Transfer.ts` — the request itself and its `TransferResult`
- `frontend/utils/amountInput.ts` — how typed and pasted amounts are read
- `frontend/context/PearlWalletProvider.tsx` — wallet chain/deposit/withdraw state for the Pearl Wallet UI
- `frontend/hooks/useWallet.ts` — context accessor for `MasterWalletProvider`
- `frontend/hooks/useBackupSigner.ts` — resolves the backup signer (linked backup wallet → setup context → on-chain fallback; a Google/Apple pick is ignored while Web3Auth is off) and its readiness
- `frontend/hooks/useMultisig.ts` — multisig owners via on-chain calls (single and batch)
- `frontend/hooks/useMasterSafeCreationAndTransfer.ts` — safe creation + asset transfer mutation
- `frontend/utils/wallet.ts` — token resolution helpers (`getTokenDetails`, `getFromToken`, `tokenBalancesToSentence`)
- `frontend/constants/wallet.ts` — wallet type hierarchy (`MasterEoa`, `MasterSafe`, `MasterWallet`, etc.)
- `frontend/types/Wallet.ts` — middleware response types, `SafeCreationResponse`, `SafeCreationStatus`

## Contract / schema

### Wallet API (`WalletService`)

Methods: `getWallets`, `createEoa`, `createSafe`, `getRecoverySeedPhrase`. See [middleware API docs](https://github.com/valory-xyz/olas-operate-middleware/blob/main/docs/api.md) for endpoint details.

`getWallets` accepts an `AbortSignal` for cancellation (used by React Query). `getRecoverySeedPhrase` uses `parseApiError` on failure (note: the error message is `"Failed to login"` — a copy-paste artifact). `createSafe` throws `SafeCreationError` with the body's `error` or `message` (fallback `"Failed to create safe"`) and `code` for any backup wallet `error_code`, including `BACKUP_OWNER_CHECK_FAILED`. `createEoa` throws a generic error. Backend errors use the format `{ "error": "message" }`.

### Example: `getWallets` response

```json
[
  {
    "address": "0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE",
    "safes": {
      "polygon": "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C"
    },
    "safe_chains": ["polygon"],
    "ledger_type": "ethereum",
    "safe_nonce": 8778523976991075659331170829352821736443506761734954639667311334066645078123
  }
]
```

Note: The backend returns `ledger_type` as a string (`"ethereum"`), but the frontend `MiddlewareWalletResponse` type defines it as `MiddlewareLedger` (a numeric enum: `ETHEREUM = 0, SOLANA = 1`). The frontend does not use this field in any logic — it's passed through without conversion.

### Example: `createSafe` request/response

Request:
```json
{
  "chain": "polygon",
  "backup_owner": "0x2455556c4bd75975ccFa293B87476Fb0d6CB5524",
  "transfer_excess_assets": true
}
```

Response:
```json
{
  "status": "SAFE_CREATED_TRANSFER_COMPLETED",
  "safe": "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C",
  "create_tx": "0x0a816f81ec273f8ab6f44dc699dac5bd202ca55f79148e62e4de653e3be3cc0c",
  "transfer_txs": {
    "0xFEF5d947472e72Efbb2E388c730B7428406F2F95": "0x2f8bc8393f78d0205c79c3451b44e011d8c2bd51a3ed8d563b74b889b721770e",
    "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174": "0xe307bd68fd8611231c20439c79fa57d4036d321e2af98f482f61aec7bbe15b4a",
    "0x0000000000000000000000000000000000000000": "0x52d032905469208eb8f79da769fc78b34a9ef57161c7695b6e56568e08965867"
  },
  "transfer_errors": {},
  "message": "Safe created and funded successfully."
}
```

`transfer_txs` is keyed by token address — `0x000...000` is the native gas token. `transfer_errors` uses the same key structure for failed transfers.

### Example: `createEoa` request/response

Request:
```json
{ "ledger_type": "ethereum" }
```

Response (first creation — includes mnemonic):
```json
{
  "wallet": { "address": "0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE", "ledger_type": "ethereum", "safe_chains": [], "safes": {} },
  "mnemonic": ["creek", "salute", "fury", "panel", "invest", "mixture", "filter", "bright", "smooth", "avocado", "grain", "exhibit"]
}
```

Response (wallet already exists — mnemonic is null):
```json
{
  "wallet": { "address": "0xC581D42746dfBf60E9F1beA5BeeF2ED4619CCfEE", "ledger_type": "ethereum", "safe_chains": ["polygon"], "safes": { "polygon": "0xE97C17124cd1CD95300E2bE3e207C4B8162A535C" } },
  "mnemonic": null
}
```

### Example: `getRecoverySeedPhrase` request/response

Request:
```json
{ "ledger_type": "ethereum", "password": "mypassword" }
```

Response:
```json
{ "mnemonic": ["creek", "salute", "fury", "panel", "invest", "mixture", "filter", "bright", "smooth", "avocado", "grain", "exhibit"] }
```

### SafeCreationResponse status values

| Status | Meaning |
|---|---|
| `SAFE_CREATION_FAILED` | Safe creation itself failed |
| `SAFE_CREATED_TRANSFER_FAILED` | Safe created but asset transfer failed |
| `SAFE_EXISTS_TRANSFER_FAILED` | Safe already existed, transfer failed |
| `SAFE_CREATED_TRANSFER_COMPLETED` | Safe created and assets transferred |
| `SAFE_EXISTS_ALREADY_FUNDED` | Safe already existed and was already funded |

### Wallet type hierarchy

Defined in `frontend/constants/wallet.ts`: `Eoa`, `Safe`, `MasterEoa`, `MasterSafe`, `MasterWallet`, `AgentEoa`, `AgentSafe`, `AgentWallet`. Base types are discriminated by `type` (`'eoa'` | `'multisig'`), then extended with `owner` (`'master'` | `'agent'`).

## Runtime behavior

### MasterWalletProvider

Polls `WalletService.getWallets` every 5 seconds (when online). The raw `MiddlewareWalletResponse[]` is transformed via `transformMiddlewareWalletResponse`:

1. Each response's `address` becomes a `MasterEoa` (after `getAddress` validation)
2. Each entry in `response.safes` (keyed by middleware chain like `"polygon"`) becomes a `MasterSafe` with `evmChainId` converted via `asEvmChainId`
3. Results are filtered to only `WALLET_OWNER.Master` with valid addresses (`isAddress`)

Derived values:
- `masterEoa` — first wallet matching `type: EOA, owner: Master`
- `masterSafes` — all wallets matching `type: Safe, owner: Master`
- `getMasterSafeOf(chainId)` — find master safe for a specific chain

### Backup signer resolution (`useBackupSignerState`)

`useBackupSignerState` returns `{ state: 'pending' | 'error' | 'needsNewBackup' | 'ready', backupSignerAddress? }`. A linked backup wallet (`canonical_backup_owner`) is always `ready` with that wallet; it is `pending` while the backup status loads. In Safe-creation mode it is also `pending` while the status is unknown (e.g. the query is disabled while offline), and `error` when the status can't be read. Once the status has loaded with nothing linked (or, in routing mode, whatever the status), it reads the stored pick from the setup context or, until that is restored, the pearl store (`pending` until the store loads).

It has two modes. **Routing** (the default; `SetupWelcome`) never waits on the wallets or the Safe owners unless a Google/Apple pick is being ignored. **Safe creation** (`{ forSafeCreation: true }`; `BackupSignerGate` and `useMasterSafeCreationAndTransfer`) also waits for the wallets and, when the agent's home chain has no Pearl Safe yet (so one will be created), for the Safe owners before any on-chain fallback.

- Normally (an address pick, no pick, or Web3Auth enabled): `ready` with the pick's address. Without one it falls back to `allBackupAddresses[0]` from `useMultisigs` — live in routing mode; in Safe-creation mode only once the reads above are in (`pending` while they load, `error` while one keeps failing), and `needsNewBackup` when it would create a Safe and there is no on-chain backup owner either. During setup the user-chosen signer is used; post-setup it reads actual on-chain owners.
- A stored Google/Apple (`web3auth`) pick while pearl-api reports Web3Auth off is ignored: `pending` while the status or wallets load, `error` while the wallets read keeps failing, then `needsNewBackup` when there is no Pearl Safe yet. With a Safe it is `ready` with the on-chain backup owner, after the owners wait in Safe-creation mode. With no on-chain backup owner, routing is still `ready` with none (Settings' Add/Update covers it), but Safe-creation mode is `needsNewBackup` when it would create a Safe, so no Safe is created without one. Readiness keys off wallet and owner *data*, not query flags: a failed refresh keeps what was read before.
- `useBackupSignerGuard`, through `BackupSignerGate` (wrapping `FundYourAgent`), waits for `ready`, redirects to `SetupBackupSigner` on `needsNewBackup`, and keeps its first `ready` decision and address for the screen's lifetime. With no backup wallet linked, the gate then opens the password modal and links that address before rendering the screen (dismissing runs the screen's Back; a failed link keeps the modal open). It links only when `linkCheck` is `Allowed` (see `useLinkBackupWallet` above), and with no address to link it renders the screen. When linking would change an existing Pearl Safe (`ChangesSafe`) it shows an error and opens Settings, and while the wallets, the Safe owners or the backup status can't be read it shows the retrying error view and logs why (`useLogBackupSignerError`, `while linking during setup`). The modal can't be dismissed while the link is in flight. On `error` (its `reason` names the failed read, and for owners the chain) it logs once to Pearl's logs (`logEvent`), and the gate's error view keeps the screen's Back. `SetupWelcome` doesn't route while `pending`/`error`, and shows a retrying message on `error`. `BackupSignerGate` shares the latched decision through `LatchedBackupSignerContext`; `useMasterSafeCreationAndTransfer` reads it (else the live state) and refuses to create the Safe unless `ready`.

### Linking the setup pick (`useApplyBackupDuringSetup`)

Right after the user picks a backup wallet during onboarding, `useApplyBackupDuringSetup` links it with `PUT /api/wallet/safe` (`chain: "all"`), which with no Safes only stores `canonical_backup_owner`: no gas, no funds. Settings then shows the wallet before any Safe exists. It needs the account password: `SetupPassword` (new account) keeps it in SetupContext after login, and `SetupWelcomeLogin` does too, but only when it routes to the backup step to replace an ignored Google/Apple pick. The hook clears it on success; the backup step clears it when a failed link won't be retried. With no password it does nothing, and `BackupSignerGate` links the stored pick before any Safe is created.

### Linked wallet for Safe creation (`useLinkedBackupOwnerRead`)

Start (`useServiceDeployment`) and Auto-Run (`useSafeEligibility`) read the linked wallet through `useLinkedBackupOwnerRead`, which `getSafeEligibility` takes before any owner from other chains. A cached wallet stays usable during a background refetch, because a link writes the new wallet into the cache at once (or drops the cache if the link may have half-applied). A failed read is never used: it gives `LinkedWalletUnreadable` (Start shows "Couldn't check…", Auto-Run skips the turn) and is retried every 5 seconds, also with Pearl in the tray, instead of every 5 minutes. A stored value that is not an address counts as no linked wallet.

### Multisig owners (`useMultisig` / `useMultisigs`)

**`useMultisig(safe)`** — queries a single safe's owners via `ethers.Contract.getOwners()`. Disabled when `safe` is nil. Derives `backupOwners` by filtering out `masterEoa.address` (case-insensitive comparison via `toLowerCase`).

**`useMultisigs(safes)`** — queries multiple safes across chains using `ethers-multicall`:
1. Groups safes by `evmChainId`
2. Creates `MulticallContract` calls for each safe's `getOwners()`
3. Executes batched calls per chain via `multicallProvider.all()`
4. Derives `allBackupAddresses` (deduped via `Set`, excluding master EOA with strict `!==` comparison) and `allBackupAddressesByChainId`

Both poll every 5 seconds.

### Safe creation (`useMasterSafeCreationAndTransfer`)

Takes `tokenSymbols` to track per-token transfer status. Calls `WalletService.createSafe(chain, backupSignerAddress)` and maps the response into:
- `safeCreationDetails` — `{ isSafeCreated, txnLink, status }` where `isSafeCreated` is `false` only for `SAFE_CREATION_FAILED`
- `transferDetails` — `{ isTransferComplete, transfers }` where:
  - `isTransferComplete` — `true` when status is `SAFE_CREATED_TRANSFER_COMPLETED` or `SAFE_EXISTS_ALREADY_FUNDED`
  - `transfers` — per-token `{ symbol, status, txnLink }` where status is:
    - `'error'` — token address found in `transfer_errors`
    - `'finish'` — token address found in `transfer_txs`
    - `'wait'` — token address in neither (transfer pending/not attempted)

Native gas tokens are looked up via `AddressZero` (`0x000...000`). On success, refetches balance/refill requirements. On error, shows toast.

### Pearl Wallet UI state (`PearlWalletProvider`)

Manages the chain-aware wallet UI for viewing balances, depositing, and withdrawing. Key state:

- `walletChainId` — which chain's wallet to display. Initialized to `selectedAgentConfig.evmHomeChainId`, auto-synced when the selected agent changes — **except** when the user is on `PAGES.PearlWallet` or `PAGES.FundPearlWallet` (prevents auto-run agent rotation from switching the tab under the user).
- `walletStep` — current step in the wallet flow (`PEARL_WALLET_SCREEN`, `DEPOSIT`, `WITHDRAW`, etc.)
- `amountsToWithdraw` / `amountsToDeposit` — per-token amounts (`TokenAmounts` = `Record<TokenSymbol, { amount, withdrawAll? }>`)
- `defaultRequirementDepositValues` — pre-filled deposit amounts from refill requirements (via `getInitialDepositForMasterSafe`)
- `chains` — unique list of chains derived from services via `getChainList` (matches services to `ACTIVE_AGENTS` configs), in sidebar order via `sortServicesAsSidebar`; chains with only archived instances come last
- `stakedAssets` — OLAS staked per service on the current chain, with agent name and icon
- `availableAssets` — available master wallet assets on the current chain (via `useAvailableAssets`; excludes master EOA assets during deposit on staking pages)

The Pearl Wallet chain switcher shows icon + name tabs while they fit on one row; otherwise icon-only tabs with the chain name in a tooltip.

`onReset` clears all amounts (`amountsToWithdraw`, `amountsToDeposit`, `defaultDepositValues`) and optionally resets `walletStep` to `PEARL_WALLET_SCREEN` when `canNavigateOnReset` is `true`. It does not navigate pages — actual page navigation is handled by `gotoPearlWallet()`, which calls `goto(PAGES.PearlWallet)` and resets the step. `onWalletChainChange` calls `onReset` then switches chain.

`isLoading` is a composite: `isServicesLoading || !isLoaded || isBalanceLoading || isAvailableAssetsLoading`.

### Money requests

Pearl Wallet withdrawal, Agent Wallet withdrawal (full and partial) and Fund Agent share one path: `useMoneyAction` → `sendMoneyRequest` → `MoneyActionWindow`.

- **One request.** `run` ignores a second call while one is running. It is not a React Query mutation: those are held back while offline and sent later by themselves.
- **No time limit.** One transaction can take the middleware 10 minutes.
- **Three outcomes**, from the middleware's `TransferResult`. A lost connection or an unreadable answer is `unknown`, never a failure:

| Outcome | Window | Buttons |
|---|---|---|
| `sent` | "Withdrawal Complete!" / "Transfer Complete!" | Close, or the screen's next step |
| `not_sent` | "… Failed" (or the signer gas modal) | Try Again, Contact Support |
| `unknown` | "Couldn’t Confirm …", one row per token with its transaction or "Not confirmed" | Back to the balances, Contact Support. No Try Again, since the money may be gone |

- **After any outcome** balances and funding requirements are read again.
- **Auto-run** waits while money leaves an agent ([autorun.md](autorun.md) §4.1).

### Amounts and addresses

- A decimal comma is read as a point, in typed and pasted text. Pasted text that could mean two amounts (`1,234`) leaves the field as it was and says so.
- `getAddressRefusal` (`utils/address.ts`) checks the destination of a Pearl Wallet withdrawal and of a fund recovery before the password step: format, checksum, the zero address and the user's own Pearl Safes. `AddressRefusalMessage` holds the texts.

### Wallet token utilities (`utils/wallet.ts`)

Pure functions for token resolution:

- **`tokenBalancesToSentence(tokenAmounts)`** — formats `{ ETH: { amount: 0.5 }, DAI: { amount: 100 } }` into `"0.5 ETH and 100 DAI"`. Filters out zero amounts. Handles 0 (empty string), 1 (single), 2 (`"X and Y"`), and 3+ (`"X, Y and Z"`) tokens.
- **`getTokenDetails(tokenAddress, chainConfig)`** — resolves a token address to its symbol and decimals. `AddressZero` maps to the chain's native gas token (defaults to `ETH`/18 if no native token found). Other addresses are matched by `areAddressesEqual`.
- **`getTokenDecimal(tokenAddress, chainConfig)`** — shorthand for `getTokenDetails(...).decimals`.

## Failure / guard behavior

| Condition | Behavior |
|---|---|
| `getWallets` returns non-ok | Throws `"Failed to fetch wallets"` |
| `createEoa` returns non-ok | Throws `"Failed to create EOA"` |
| `createSafe` returns non-ok | Throws `SafeCreationError` as described above |
| `createSafe` / funding-run create refused with `error_code` | Throws `SafeCreationError` with `code`. `BACKUP_OWNER_NOT_LINKED` / `BACKUP_OWNER_INVALID`: through `sendToLinkBackupWallet`, both show "Please confirm your backup wallet to continue."; onboarding then returns to `SetupBackupSigner` and other paths open Settings. Auto-Run shows no such message: it skips the agent with the missing-backup-signer notice. `BACKUP_OWNER_CHECK_FAILED`: temporary error (Auto-Run skips this turn only) |
| Funding run `FAILED` with `error.error_code` | See [funding-and-refill.md](funding-and-refill.md) step 4 (Progress) |
| `getRecoverySeedPhrase` returns non-ok | `parseApiError` with message `"Failed to login"` (copy-paste artifact) |
| `getAddress` throws for invalid address in wallet response | Error propagates from `transformMiddlewareWalletResponse` — the transform doesn't catch |
| `useMultisig` with `safe` = nil | Query disabled, returns `undefined` owners |
| `useMultisigs` with no multicall provider for a chain | `console.error`, skips that chain (continues with others) |
| Token config not found during safe creation transfer mapping | Throws `"Token config not found for symbol: {symbol} on chain: {chain}"` |
| `useMasterSafeCreationAndTransfer` refuses: backup signer not `ready` | Throws `BackupWalletError`: `SIGNER_PENDING` (`pending`; "Still checking your backup wallet…"), `SIGNER_UNAVAILABLE` (`error`; "Couldn't check your backup wallet…", reason logged via `logEvent`) or `SIGNER_NEEDS_NEW_BACKUP` ("The backup wallet is not set…", and routes to `SetupBackupSigner`). `onError` branches on the code |
| `useMasterSafeCreationAndTransfer` — `BACKUP_OWNER_CHECK_FAILED` | `message.error(BACKUP_WALLET_CHECK_FAILED_MESSAGE)`, as `useServiceDeployment` shows |
| `useMasterSafeCreationAndTransfer` — any other mutation error | `console.error` + `message.error('Failed to create master safe.')` |
| `useMultisigs` owners read fails (`provider.all` rejects) | Logs the first chain whose owners read fails, then the query errors (`masterSafesOwnersIsError`) and the remaining chains are skipped; earlier owner data is kept |
| `usePearlWallet` outside `PearlWalletProvider` | Returns the context default (no-op stubs) — the guard in the source (`if (!context)`) is unreachable because `createContext` provides a non-null default object |
| `getFromToken` — token symbol not found on destination chain | Throws `"Failed to get token symbol for the destination token: {address}"` |
| `getFromToken` — source token not found on source chain | Throws `"Failed to get source token for the destination token: {address}"` |

## Test-relevant notes

- **`WalletService`** is a pure API client — test by mocking `fetch`. Most methods throw generic errors on non-ok responses; `getRecoverySeedPhrase` is the exception (uses `parseApiError`).
- **`MasterWalletProvider`** — `transformMiddlewareWalletResponse` is not exported but contains the core logic. Test through the provider by mocking `WalletService.getWallets` and verifying `masterEoa`, `masterSafes`, `getMasterSafeOf` derivations. The `getAddress` call will throw for truly invalid addresses — not just return false.
- **`useMultisig`** depends on `ethers.Contract` — needs mocking of the Contract constructor and `getOwners`. `useMultisig` uses case-insensitive `toLowerCase` to filter backup owners; `useMultisigs` uses strict `!==` — this difference matters for test fixtures.
- **`useMultisigs`** additionally depends on `ethers-multicall` `MulticallContract` and `multicallProvider.all()`.
- **`useMasterSafeCreationAndTransfer`** depends on `useBackupSignerState`, `useLatchedBackupSigner` (`LatchedBackupSignerContext`), `useElectronApi`, `useSetup`, `usePageState`, `useServices`, `useBalanceAndRefillRequirementsContext`, and `useMessageApi` — all need mocking. The `TOKEN_CONFIG` lookup and `AddressZero` for native gas tokens are important edge cases.
- **`PearlWalletProvider`** has many dependencies (`useServices`, `useService`, `useArchivedAgents`, `useBalanceContext`, `useBalanceAndRefillRequirementsContext`, `useMasterWalletContext`, `usePageState`, `useAvailableAssets`). The chain-stability effect (skip sync on wallet pages) is an important branch. `getChainList` and `getMasterSafeAddress` are internal helpers — test through the provider.
- **`utils/wallet.ts`** — pure functions, no mocking needed. Test `tokenBalancesToSentence` with 0/1/2/3+ tokens, `getTokenDetails` with `AddressZero` and real token addresses.
