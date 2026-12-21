# Support & Logs

## Overview

Pearl has a built-in support ticket system and log export feature. Users can submit support tickets (with optional log attachments and file uploads) directly from the app, or export logs to disk for manual sharing. Logs aggregate debug data from multiple sources — wallets, balances, services, and the Electron store — into a single payload.

## Source of truth

- `frontend/service/Support.ts` — API client for file uploads and ticket creation (Zendesk via proxy)
- `frontend/hooks/useLogs.ts` — main log aggregation hook (combines addresses, balances, services, store)
- `frontend/components/SupportModal/useFallbackLogs.ts` — fallback log hook for ErrorBoundary (fetches via API, not context)
- `frontend/components/SupportModal/useUploadSupportFiles.ts` — file upload orchestration (logs + user attachments)
- `frontend/components/SupportModal/utils.ts` — `formatAttachments` (FileReader → base64) and `formatFileSize`
- `frontend/components/SupportModal/SupportModal.tsx` — form UI + submission flow
- `frontend/components/ExportLogsButton.tsx` — export-to-disk button
- `electron/features/logs.js` — `prepareLogsForDebug`, which builds both zips ("Export logs" and the support upload); `SAFE_ENV_NAMES`
- `electron/utils/sanitizers.js` — `redact` and `sanitizeLogs`, which every file in either zip passes through
- `frontend/context/SupportModalProvider.tsx` — modal open/close state
- `frontend/constants/urls.ts` — `SUPPORT_API_URL` (`PEARL_API_URL/api/zendesk`)

## Contract / schema

### Support API (`SupportService`)

Two endpoints, both `POST` with JSON body:

**`/upload-file`** — uploads a single file, returns a token for attaching to a ticket.
- Request: `{ fileName, fileData, contentType }` (fileData is base64 data URL)
- Response: `{ upload: { token } }` on success
- Return type: `{ success: true, token }` or `{ success: false, error }`

**`/create-ticket`** — creates a Zendesk support ticket.
- Request: `{ email?, subject, description, uploadTokens?, tags? }`
- Response: `{ ticket: { id } }` on success
- Return type: `{ success: true, ticketId }` or `{ success: false, error }`

`tags` is optional at the service client level — `SupportService.createTicket` passes whatever is provided. The `SupportModal` component hardcodes `['pearl', 'support']` when calling the service.

### Main log payload (`useLogs`)

Defined in `frontend/hooks/useLogs.ts`. Returns `{ store, debugData }` where `debugData` has sections for `services`, `addresses`, and `balances`. Each section is `null` until its source `isLoaded` flag is `true`. When loaded, missing values are serialized as the **string** `'undefined'` (not actual `undefined` or empty arrays) — e.g., `{ masterEoa: 'undefined' }` when no EOA exists.

### Fallback log payload (`useFallbackLogs`)

Defined in `frontend/components/SupportModal/useFallbackLogs.ts`. Different shape — no `store` key, uses `wallets` and `balances` as empty arrays. Used inside `ErrorBoundary` where context providers are unavailable. Fetches services directly via `ServicesService.getServices()` with React Query (retry: 1, staleTime: 30s). Uses the same query keys as `ServicesProvider` to leverage cache.

## Runtime behavior

### Log aggregation (`useLogs`)

Three internal hooks feed into the final payload:

1. **`useAddressesLogs`** — reads master EOA, master safes, and derives backup EOAs by filtering multisig owners to exclude the master EOA address. Depends on `useMasterWalletContext` and `useMultisigs`.

2. **`useBalancesLogs`** — reads wallet balances and totals from `useBalanceContext`. Depends on `useMasterWalletContext` for master wallets.

3. **`useServicesLogs`** — reads services from `useServices`, maps key objects to just addresses, and merges `selectedService.deploymentStatus` into matching service entries.

All three return `{ isLoaded, data }`. The final `useLogs` combines them, substituting `null` for any section not yet loaded.

### Support ticket submission flow

```
User fills form → Submit
  → uploadFiles(userAttachments, shouldShareLogs)
    → formatAttachments(files)           // FileReader → base64
    → loadLogsFile() if shouldShareLogs  // saveLogsForSupport (Electron) → readFile → FileDetails
    → uploadFile(file) for each          // SupportService.uploadFile → token
  → SupportService.createTicket({ email, subject, description, uploadTokens, tags })
  → success: show ticketId | failure: show error modal
  → cleanupSupportLogs()                 // always, even on failure
```

### Log export flow (`ExportLogsButton`)

```
User clicks "Export logs"
  → setCanSaveLogs(true)
  → useEffect fires (guards: !isLoading, has logs, canSaveLogs)
  → saveLogs(logs) via Electron API
    → success: toast with "Open folder" link (openPath)
    → failure: toast with error
  → reset isLoading and canSaveLogs
```

The button uses a two-step pattern: `onClick` sets a flag, then `useEffect` performs the async work. This ensures logs are current at the time of save (the `logs` object from `useLogs` is a dependency of the effect).

### Redaction of both exports

Every file in either zip, `os_info.txt` included, passes `sanitizeLogs`: usernames in home paths become `*******`, then `redact` replaces secrets with `[REDACTED:<kind>]`. The rules and their order are the middleware's (`operate/redaction.py`), and `frontend/tests/electron/sanitizers.test.ts` checks them against the pinned middleware's `operate/data/redaction_vectors.json`, so a change to the rules there needs the same change here:

1. Seed phrases: any run of 12 or more whitespace-separated BIP-39 English words (`ethers` `wordlists.en`), so list words such as "seed phrase" before a mnemonic cannot keep it visible. They run first, so a held value that is a word of a phrase cannot split it, and a phrase that overlaps a held value (for a short value, its name too) or a labelled secret (`key=…`, `secret token: …`; `key`, `token` and `secret` are BIP-39 words) takes all of it. Phrases run once more after held values, since a held value glued to a phrase's edge word hides that word until its marker goes in
2. Held values: the launch token (`holdLaunchTokenForExports`, from `electron/main.js`) and the user-entered env values in `debugData.services` and in each `services/<service>/config.json`, so they are held even while `debugData.services` is `null` (8+ characters anywhere; shorter only after their own name, matched on the output of the 8+-character pass so one glued to a long value is still found; `0x` addresses never). Overlapping held values become one marker, and a value with a quote or backslash is also matched with its `\` and `"` backslash-escaped
3. Private keys: 64 hex after `private_key`, `privateKey`, `key=`, `"key":`, or a file that is only a key
4. Tokens: `Bearer <value>`, JWTs, and values under names containing `password`, `secret`, `token` or `api_key`, except under a name containing `token` a bare integer (`chain_data.token=42`, `token_id=7`), which is an id, and a `0x` address (`staking_token=0x…`), which is a contract; under `password`, `secret` or `api_key` names every value is redacted, and a quoted integer is redacted under any name. A quoted name needs no boundary before its quote (`password=x'token': y`), and a quoted value is read ending only at its own quote kind (`{'password': "pa'ss"}`), both past escaped quotes (`\"`, as JSON writes them) and raw, and also ending at either quote, so a label it would run over is still found; the union of all readings is redacted, and a value is kept only when it is exactly one marker, so a raw value ending in `\` cannot leak or hide the next one

The four rules repeat until a pass changes nothing, so a secret written right after another is still found. Wallet addresses and unlabelled 64-hex values (transaction and block hashes) are kept, except a text that is only a 64-hex value, which reads as a key file (rule 3). In `debug_data.json`, every env variable keeps its name, but its value shows only when the name is in `SAFE_ENV_NAMES` and the variable is not user-provisioned; otherwise it reads `[REDACTED:env:<NAME>]`.

A support export cuts a log larger than its size limit to that limit's tail, and drops the tail's first line, since it may start mid-line, before redacting. Files (not folders) a previous export left in the temp folder are removed first, so the zip holds only files this run redacted; if one cannot be removed, the export fails with the usual error toast.

## Failure / guard behavior

| Condition | Behavior |
|---|---|
| `saveLogsForSupport` or `readFile` is undefined (test/mock only — in production `ElectronApiProvider` throws if these are missing) | `loadLogsFile` returns `null` — logs are skipped, user attachments still upload |
| `saveLogsForSupport` returns `{ success: false }` | `message.error('Failed to save logs')`, returns `null` |
| `readFile` returns `{ success: false }` | `message.error(error)`, returns `null` |
| `SupportService.uploadFile` fails (network or non-ok response) | Returns `{ success: false, error }`, filtered out of upload tokens via `compact` |
| `SupportService.createTicket` fails | Caught, sets `isError: true`, shows error modal with Discord link |
| All uploads fail but ticket creation succeeds | Ticket created without attachments (empty `uploadTokens` array) |
| `useLogs` dependencies not yet loaded | `debugData` sections are `null` — logs are partial but still saveable; user env values are still redacted, from each service's `config.json` |
| A service's `config.json` (or the services folder) cannot be read | Its user env values are not held from disk (only from `debugData`); `redaction_report.txt` lists `<service>/config.json: unreadable` (or `services: unreadable`), and `electron.log` adds the error's code or class name (never its message); a missing `config.json`, or a stray file in the services folder, is not an error |
| `saveLogs` (export) returns `{ success: false }` | Toast: "Save logs failed or cancelled" |
| `useFallbackLogs` — services fetch fails | React Query retries once, then `isServicesFetched: true` with `undefined` services |
| A file in an export cannot be read, redacted or written | Left out of the zip (a partial copy that cannot be deleted is skipped when zipping); `redaction_report.txt` lists it as `<file name>: unreadable` or `<file name>: redaction_failed` (a write failure counts as `redaction_failed`; no content); the export finishes. No report when nothing failed. If the report itself cannot be written, the export fails |
| A service folder (or the services folder) cannot be inspected or listed when collecting agent logs | That service's agent, OCB and previous logs are left out; `redaction_report.txt` lists `<service>: unreadable` (or `services: unreadable`, once), and `electron.log` adds the error's code or class name; the other services and the rest of the export still go in |
| The support zip cannot be written (no space, no permission) | `save-logs-for-support` logs the error code, clears the export folder and returns `{ success: false }` |
| The temporary export folder cannot be cleared (after a save, a failed export, or a support-ticket cleanup) | Logged by its error code; the save or cleanup still returns its result |

## Test-relevant notes

- **`SupportService`** is a pure API client — test by mocking `fetch`. Two endpoints, discriminated union return types. `parseApiError` is used for non-ok responses (shared util from `utils/error.ts`).
- **`useLogs`** depends on 4 context hooks (`useMasterWalletContext`, `useMultisigs`, `useBalanceContext`, `useServices`) plus `useStore`. All need mocking. Test that sections are `null` when not loaded and populated when loaded.
- **`useUploadSupportFiles`** orchestrates `saveLogsForSupport` (Electron), `readFile` (Electron), and `SupportService.uploadFile`. Test the three failure points independently. The `shouldUseFallbackLogs` flag switches between `useLogs` and `useFallbackLogs`.
- **`formatAttachments`** uses `FileReader.readAsDataURL` — needs jsdom `FileReader` or a mock. Returns `compact`ed results (null entries filtered).
- **`ExportLogsButton`** uses a flag-then-effect pattern — test that clicking sets the flag, then the effect calls `saveLogs`. The loading state covers both `isLoading` and `canSaveLogs`.
- **`SupportModalProvider`** is trivial — a `useToggle` wrapper. Renders `SupportModal` as a child.
- **`cleanupSupportLogs`** is always called in `finally` — even when ticket creation fails.
