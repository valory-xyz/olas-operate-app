# Funding & Refill

## Overview

Every external-wallet funding entry point runs through one shared **FundingFlow** (`frontend/components/FundingFlow/`). The user picks a source chain and token they already hold, sends one transfer to the Pearl Signer (Master EOA), and the middleware's funding run bridges and swaps it into the tokens and wallets Pearl needs.

### FundingFlow and its three hosts

| Host | Mode | Destination |
| --- | --- | --- |
| Onboarding "Fund your agent" (`SETUP_SCREEN.FundYourAgent`) | `onboard` | Master Safe on the agent's home chain; the middleware derives the targets from the service |
| Pearl Wallet "Deposit" (`PearlDeposit`) | `deposit` | Master Safe on the selected wallet chain; amounts are **amounts to add**; the Safe's existing balance is never counted toward them |
| "Fund Pearl Wallet" page (`PAGES.FundPearlWallet`) | `signer_gas` | Master EOA gas reserve on the chain named by the gas error (`navParams.chain`), else the home chain. A `chain` param Pearl does not support shows an error instead of falling back. A persistent "Back to Pearl Wallet" exit sits under the flow |

The "To receive on {chain}" summary under the flow names the destination chain, from the run once it exists, else the host's `destinationChain`, even when there are no amounts to list.

The screen is a function of the run returned by `GET /api/funding_run/active` (polled every 5 s by `useFundingRun`), plus the chain/token picked before a run exists:

1. **Chain** — from `GET /api/funding_run/sources`, plus "Other chain".
2. **Token** — the chosen chain's tokens, plus "Other token". When the host requires exactly one token (`depositAmounts`, or the onboarding `fallbackToReceive`, matched by its `address`, never its symbol), the chosen chain is the destination chain and the Master Safe already exists there (the middleware takes it only as an exact run, which deposits to that Safe), that token is added after the listed ones unless already listed (`getRequiredSourceToken`), e.g. pUSD on Polygon. The token list waits for the master wallets to load, so the token never appears late. The middleware validates it; a refusal shows the usual "Couldn't get a quote" with Retry. Picking a token calls `POST /api/funding_run`; there is no confirm step.
3. **Quote and address** — outstanding amount, `Quote update in m:ss` countdown to `quote.next_refresh_at` with manual refresh, and an info tooltip explaining the buffer and naming the destination native token the leftover arrives as; then `source.deposit_address` with Copy and a QR. An exact run (`quote.exact`: no bridge or swap, deposited straight to the Pearl Safe, or the Master EOA for `signer_gas`) shows neither countdown nor tooltip. No address is shown without a quote. Partial receipts reduce the outstanding amount. Chain/Token "Change" controls exist only in `AWAITING_DEPOSIT` / `QUOTE_FAILED` and recreate the run.
4. **Progress** — a status banner naming the step in progress (or "Taking longer than usual..."), and a newest-first log of finished visible steps with timestamps and "Details" links. Steps with `visible: false` (`SAFE_AND_TRANSFER`, `CLEAR_DELEGATION`) never render; a hidden step's failure is shown on the last visible step. A `PROCESSING` run with no visible step (the middleware's Safe-only onboarding run, when the Pearl Signer already covers the requirement but the home chain has no Pearl Safe) shows "Setting up your Pearl Wallet" (`NO_VISIBLE_STEP_BANNER`). On `FAILED` the banner and the failed row show the same text, `error.message`, on the step `error.step_id` names, with Retry (`POST .../retry`), Contact Support and Cancel (`DELETE .../{id}`; a `409` while a transfer may still land shows a "try again in a few minutes" toast, and success returns to chain selection); without a message they fall back to that step's failure copy, or to "Couldn't finish the transfer" when there is no step to name. The failed row's description depends on `error.error_code`: `BACKUP_OWNER_CHANGED` → "Your backup wallet changed after this funding started…" (Retry retries, and the middleware uses the linked wallet); `BACKUP_OWNER_NOT_LINKED` / `BACKUP_OWNER_INVALID` → "Confirm your backup wallet to finish setting up your Pearl Wallet."; anything else → "Don't worry, your funds remain safe.". For `INVALID`, or a run that recorded no `backup_owner`, Retry never links the run's wallet: it retries once a wallet other than the run's is linked, and otherwise sends the user to pick one, as a refused create does ([wallet.md](wallet.md)). For `NOT_LINKED` with a recorded wallet, Retry retries straight away once any wallet is linked. Otherwise it opens the password modal and links `run.backup_owner` before retrying, opens Settings when linking would change an existing Pearl Safe, and only shows a "checking" / "couldn't check" toast while the linked wallet or the Safe owners are unknown. Dismissing the modal keeps the failed step. A create refused with `NOT_LINKED` / `INVALID` returns onboarding to the backup step and opens Settings elsewhere ([wallet.md](wallet.md)).
5. **Success** — `AgentSetupCompleteModal` for onboarding; `TransferCompletedModal` ("Go to Pearl Wallet") otherwise. `AgentSetupCompleteModal` sets `isInitialFunded` only once the home chain's Pearl Safe is in the master wallets, including when it appears after the modal opens. The modal is only one writer: `useCompleteSetupFromFundingRuns`, mounted at the app root through `CompleteSetupFromFundingRuns`, asks `GET /api/funding_run/completed_onboard` about every agent still "Unfinished setup" (Auto-run on or off) once after login and every `COMPLETED_ONBOARD_POLL_SECONDS` (60s) while any is left, in one request, and sets `isInitialFunded` for each one the middleware returns a `COMPLETED` onboard run for. That covers a run finishing with the screen closed or the window hidden, and agents stuck before this check existed. A failed or cancelled run is never returned, and an agent still on the legacy boolean is left to its migration. A failed request is logged once (`completed onboard funding runs fetch error:`) and not again until a request succeeds.

Rules the flow enforces:

- **One run at a time.** A run is *started* once any deposit arrives or its transfer runs; it holds funds, so it has no Change or Cancel and is resumed everywhere (Pearl Wallet reopens a started deposit) until it finishes. A failed run keeps Cancel, so it can't block funding forever. A run only quoted that isn't this host's (another mode, chain or agent) is discarded and replaced by the host's own; a started one is shown read-only. Another target's completed run is never shown. Polling pauses while a create is in flight. The middleware also returns `409` for a second run: the create error is shown as a toast and on the quote-failure screen, and a live run the refetch finds, other than the one on screen when the create was fired, replaces the quote-failure screen and clears the create error and the pending selection, so neither can reappear. Change also resets a failed create. A run the create returns already `COMPLETED` (nothing to fund) counts as seen, so its success modal shows.
- **Back.** Walks quote → token → chain → the entry point's previous screen, cancelling a run only quoted (checked against a fresh fetch). Hidden while a run is started (until it fails) or a create is in flight.
- **Requirements refresh.** When the active run reaches `COMPLETED`, the flow refetches balances and funding requirements once, since they otherwise poll hourly while no agent runs.
- **Stale status.** If a poll fails while a run is on screen, the last known run stays with a "Connection lost" banner.
- **Resume.** Run state lives in the middleware (`~/.operate/funding_runs/`), so reopening any host after a restart resumes the run. A run that completed before the screen opened is shown again only for onboarding (so the setup-complete modal still appears after a restart); a completed run is acknowledged once its modal is dismissed or the screen is left.
- **Failure reasons come from the middleware.** A failed run's `error.message` is the text of the failure banner and row, a failed quote's `quote_message` is the quote-failure title (without the connection advice when it is a specific reason, e.g. "OLAS can't be delivered to Gnosis yet"), and a failed create's error is the description under "Couldn't get a quote". `GENERIC_FAILURE`, the per-step failure copy, `QUOTE_COPY.failedTitle` and `QUOTE_COPY.failedDescription` are only fallbacks for when a message is missing. A `to_receive` symbol the middleware can't read (`null`) shows as "token". All other copy is the app's: the middleware returns step kinds, tokens and amounts, and `FundingFlow/constants.ts` maps them to copy per mode. No gas, paymaster or bundler wording appears anywhere.
- **"Other chain / Other token"** posts `{ submissionId, kind, requestedName, contextChain }` to pearl-api (`FundingRequestService`) and only acknowledges receipt.

### Retired entry points (implementations retained)

The Buy (Transak), Bridge (from Ethereum) and Transfer (exact chain and token) entry points no longer have a route in: `FundYourAgent` no longer renders their cards, `PearlDeposit` no longer reaches `SelectPaymentMethod`, and `FundPearlWallet` no longer renders `TransferCryptoFromExternalWallet`. Their components, hooks, `SETUP_SCREEN` entries and the `on-ramp` / `bridge-onboarding` feature flags are kept, and their tests still run. The sections below describe that retained code and the refill requirements, which still drive alerts and the fallback "To receive" shown before a run exists.

### Alerts that lead into funding

- **Low Agent Wallet** — `useAgentFundingRequests` consolidates `agent_funding_requests` from middleware across all agent wallets. If any token requirement > 0, `AgentLowBalanceAlert` renders with the exact shortfall. Clicking "Fund Agent" pre-fills amounts and navigates to funding (Pearl Wallet → Agent Wallet, unchanged).
- **Low Pearl Wallet (master safe)** — `isPearlWalletRefillRequired` flag drives `LowPearlWalletBalanceAlert` and sidebar "Low" tag. Amounts derived from `refill_requirements`.
- **Low Master EOA** — `MasterEoaLowBalanceAlert`, and the insufficient-signer-gas modals in the `pearl-withdraw` and `fund-agent` flows, send the user to `FundPearlWallet` with `chain`, which runs FundingFlow in `signer_gas` mode.

### Data flow

`BalancesAndRefillRequirementsProvider` polls middleware for `refill_requirements`, `total_requirements`, and `agent_funding_requests`. Polling adapts: 30s during funding, exponential back-off while running, hourly idle. These raw values feed into:

- `useAgentFundingRequests` — merges per-wallet requirements into consolidated token amounts (BigInt sums), formats for display
- `getInitialDepositForMasterSafe` — aggregates refill requirements across services on a chain for deposit pre-fill
- `useGetOnRampRequirementsParams` / `useBridgeRefillRequirements` — convert amounts into bridge request shapes and Transak queries

```
BalancesAndRefillRequirementsProvider (middleware polling + derivation)
  ├── useGetRefillRequirements (total requirements → TokenRequirement[])
  ├── useAgentFundingRequests (agent wallet needs → consolidated per-token)
  ├── useGetBridgeRequirementsParams (refill → bridge request params)
  └── useGetOnRampRequirementsParams (deposit → bridge request params)

useInitialFundingRequirements (static config → per-chain token amounts)
useTotalNativeTokenRequired (bridge requirements → total native token)
useTotalFiatFromNativeToken (Transak API → fiat price quote)

FundService (POST /fund → trigger master-to-agent transfer)
```

## Source of truth

- `frontend/components/FundingFlow/` — the shared flow (`FundingFlow.tsx` container, `constants.ts` copy, `utils.ts` run → screen rules)
- `frontend/service/FundingRun.ts` / `frontend/types/FundingRun.ts` — `/api/funding_run/*` client and the run object
- `frontend/service/FundingRequest.ts` — pearl-api "Other chain / Other token" requests
- `frontend/hooks/useFundingRun.ts` — active-run polling, sources, create / refresh / retry mutations

- `frontend/service/Fund.ts` — fund API client (master-to-agent transfer)
- `frontend/service/Balance.ts` — funding requirements API client (includes partial-success `getAllBalancesAndFundingRequirements`)
- `frontend/context/BalancesAndRefillRequirementsProvider/BalancesAndRefillRequirementsProvider.tsx` — refill requirements state, polling with adaptive backoff, cross-service aggregation
- `frontend/types/Funding.ts` — `BalancesAndFundingRequirements`, `AddressBalanceRecord`, `MasterSafeBalanceRecord`, `TokenBalanceRecord`
- `frontend/types/Bridge.ts` — `BridgeRequest`, `BridgeRefillRequirementsRequest`
- `frontend/hooks/useGetRefillRequirements.ts` — total requirements → formatted `TokenRequirement[]`
- `frontend/hooks/useAgentFundingRequests.tsx` — agent funding needs consolidation + formatted string
- `frontend/hooks/useInitialFundingRequirements.ts` — static initial funding from service template config
- `frontend/hooks/useGetBridgeRequirementsParams.ts` — refill requirements → bridge request params
- `frontend/hooks/useGetOnRampRequirementsParams.ts` — manual deposit → bridge request params
- `frontend/hooks/useTotalNativeTokenRequired.ts` — bridge requirements → total native token with freeze logic
- `frontend/hooks/useTotalFiatFromNativeToken.ts` — Transak quote API for fiat conversion

## Contract / schema

### Fund API (`FundService`)

Methods: `fundAgent`. See [middleware API docs](https://github.com/valory-xyz/olas-operate-middleware/blob/main/docs/api.md) for endpoint details.

The request body type `ChainFunds` is defined in `frontend/service/Fund.ts` — a nested map of chain → wallet address → token address → wei amount string.

The backend returns 409 if a funding operation is already in progress, but the frontend does not distinguish status codes — `fundAgent` rejects with the generic string `"Failed to fund agent"` for any non-ok response.

### BalancesAndRefillRequirementsProvider context shape

Defined in `frontend/context/BalancesAndRefillRequirementsProvider/BalancesAndRefillRequirementsProvider.tsx`. Key fields: `isAgentFundingRequestsStale` (true during `in_progress` or `cooldown`), `isPearlWalletRefillRequired` (any initially-funded agent needs refill).

### TokenRequirement (output of useGetRefillRequirements)

Defined in `frontend/types/Wallet.ts`. Contains `amount` (formatted, not wei), `symbol`, and `iconSrc`.

### Bridge quote request/response used by funding hooks

`useGetBridgeRequirementsParams` returns `BridgeRefillRequirementsRequest` for `BridgeService.getBridgeRefillRequirements`. `useTotalNativeTokenRequired` consumes that response and reads `bridge_refill_requirements` (onboard mode), `bridge_total_requirements` (deposit mode), and `balances` (existing source-chain native balance). The full bridge request/response schema and status model are documented in `docs/features/bridging.md`.

### Transak quote response (used by useTotalFiatFromNativeToken)

`GET ON_RAMP_GATEWAY_URL/price-quote?fiatCurrency=USD&cryptoCurrency=ETH&isBuyOrSell=BUY&network=base&paymentMethod=credit_debit_card&cryptoAmount=0.00570193`

```json
{
  "response": {
    "quoteId": "db19d05e-cacc-43c0-80e7-0ae973662063",
    "conversionPrice": 0.0004898564956664364,
    "marketConversionPrice": 0.0004933885928557331,
    "slippage": 0.72,
    "fiatCurrency": "USD",
    "cryptoCurrency": "ETH",
    "paymentMethod": "credit_debit_card",
    "fiatAmount": 13.17,
    "cryptoAmount": 0.00570193,
    "isBuyOrSell": "BUY",
    "network": "base",
    "totalFee": 1.53,
    "feeBreakdown": [
      { "name": "Transak fee", "value": 1.53, "id": "transak_fee" },
      { "name": "Network/Exchange fee", "value": 0, "id": "network_fee" }
    ],
    "nonce": 1773074894,
    "cryptoLiquidityProvider": "transak"
  }
}
```

The frontend uses `fiatAmount` and `cryptoAmount` from the response. `fiatAmount` gets a $5 buffer added; `cryptoAmount` is used to derive the equivalent buffer in crypto.

## Runtime behavior

### Refill requirements polling (BalancesAndRefillRequirementsProvider)

Two parallel queries run — one for the selected service, one for all services:

| Query | Key | Interval | Enabled when |
|---|---|---|---|
| Selected service | `BALANCES_AND_REFILL_REQUIREMENTS_KEY(configId)` | adaptive (see below) | configId + logged in + online |
| All services | `ALL_BALANCES_AND_REFILL_REQUIREMENTS_KEY(ids)` | same adaptive interval | serviceConfigIds.length + logged in + online |

Both queries share the same adaptive interval, driven by the *selected* service's running/reward state via `useRequirementsFetchInterval`. The all-services query uses `Promise.allSettled` internally (`BalanceService.getAllBalancesAndFundingRequirements`), so individual service failures are silently dropped — the result may be a partial map. `isBalancesAndFundingRequirementsReadyForAllServices` means "query enabled AND not loading", not "every requested service returned data".

The adaptive interval (`useRequirementsFetchInterval`) uses three tiers:

1. **Stale data** (funding in progress or cooldown) — 30 seconds
2. **Service running but not yet eligible for rewards** — exponential backoff via `getExponentialInterval(refetchCount)`, capped at `BACKOFF_STEPS - 1`
3. **Otherwise** — 60 minutes

The backoff counter resets when the service stops running. The interval is further scaled by `useDynamicRefetchInterval` based on window visibility.

### Derived values from provider

- `refillRequirements` — `refill_requirements[homeChain]` for the selected service
- `totalRequirements` — `total_requirements[homeChain]` for the selected service
- `agentFundingRequests` — `agent_funding_requests[homeChain]` for the selected service (warning: multi-chain agents would break this)
- `canStartAgent` — `allow_start_agent` from middleware (defaults to `false`)
- `isRefillRequired` — `is_refill_required` from middleware (defaults to `true` — note: `|| true` means it's always true when data is undefined)
- `isAgentFundingRequestsStale` — `agent_funding_in_progress || agent_funding_requests_cooldown`
- `isPearlWalletRefillRequired` — true when ANY initially-funded agent across all services needs a refill. Only considers initially funded agents (see *Initial funding flag* in `services.md`).
- `getRefillRequirementsOf(chainId, serviceConfigId)` — looks up a specific service's refill requirements from the all-services query

### Total requirements formatting (useGetRefillRequirements)

Transforms `totalRequirements` (raw wei per wallet address per token) into a sorted `TokenRequirement[]`:

1. Reads master safe requirements using either the safe address or `MASTER_SAFE_REFILL_PLACEHOLDER`
2. For native tokens (`AddressZero`): combines master safe + master EOA requirements
3. For other tokens: uses the master safe requirement directly
4. Formats each to `{ amount, symbol, iconSrc }` via `getTokenMeta`
5. Filters out zero amounts
6. Sorts descending by amount
7. Caches in state — only recalculates when `totalTokenRequirements` is empty

Resets (clears cached requirements + optionally query cache) when the selected agent type changes.

### Agent funding consolidation (useAgentFundingRequests)

Merges `agentFundingRequests` (per-wallet-address token amounts) into a single per-token record by summing BigInt values across all agent wallets. Returns null while `isAgentFundingRequestsStale` is true.

Derived values:
- `agentTokenRequirements` — `{ [tokenAddress]: totalAmount }` consolidated across wallets
- `eoaTokenRequirements` — requirements for the service EOA only
- `agentTokenRequirementsFormatted` — human-readable string: `"10 XDAI, 15 USDC and 100 OLAS on Gnosis chain"`
- `isAgentBalanceLow` — true if any consolidated requirement > 0

### Initial funding requirements (useInitialFundingRequirements)

Computes static, config-based funding requirements from service templates. Does not poll — purely derived from:

- `SERVICE_TEMPLATES[agentType].configurations` — per-chain `fund_requirements`
- `STAKING_PROGRAMS[chainId][programId].stakingRequirements[OLAS]` — OLAS staking minimum
- `CHAIN_CONFIG[chainId].safeCreationThreshold` — native token for safe creation (0 if safe already exists)
- `AGENT_CONFIG[agentType].additionalRequirements` — extra per-chain token amounts

For each chain in the service template:
```
Native = fund_requirements[AddressZero].safe + agent × 2 + safeCreationThreshold + PROTOCOL_BOND_WEI(2)
OLAS = stakingRequirements[OLAS]
Additional = additionalRequirements[chainId]
```

Returns `{ [chainId]: { [tokenSymbol]: amount } }` with formatted (not wei) amounts.

### Bridge requirements params (useGetBridgeRequirementsParams)

Converts refill requirements into bridge request parameters. Accepts three arguments:

- `fromChainId` — source chain for bridging (an `EvmChainId`)
- `defaultFromToken` — optional override for the source token address. When provided, all requests use this token instead of resolving via `getFromToken`
- `transferDirection` — `'from'` (default) or `'to'`: controls which side of the bridge request is checked when combining native token requirements

For each wallet+token pair in `refillRequirements`:

1. Only includes master EOA or master safe (by address or placeholder)
2. Skips zero amounts and invalid addresses
3. Resolves source-chain token via `getFromToken` (handles bridged tokens like `USDC.e` → `USDC`), unless `defaultFromToken` is provided
4. Deduplicates: if a request with the same from/to chain+address+token already exists, sums the amounts
5. Post-processes via `useCombineNativeTokenRequirements`: for native tokens, combines master safe + master EOA refill requirements into the `to.amount`

`from.address` is always the master EOA. `to.address` is the master safe (or master EOA if no safe exists).
The exact bridge request schema is documented in `docs/features/bridging.md`.

### On-ramp requirements params (useGetOnRampRequirementsParams)

Creates a single `BridgeRequest` from a token address and amount (used in deposit mode where the user manually specifies amounts):

- `from`: on-ramp chain, master EOA, native token (`AddressZero`)
- `to`: wallet chain, master safe (or EOA), specified token, `parseUnits(amount, decimals)`

### Total native token calculation (useTotalNativeTokenRequired)

Calculates how much native token the user needs to on-ramp to cover all requirements (native + bridged non-native tokens). Two modes:

- **onboard**: uses `bridge_refill_requirements` (top-up amount)
- **deposit**: uses `bridge_total_requirements` (full amount)

Two output values:

- `totalNativeTokenToPay` — amount the user needs to actually purchase/on-ramp (bridge requirements for non-native tokens + direct native token needs)
- `totalNativeTokenRequired` — `totalNativeTokenToPay` + existing native balance on the source chain (the full amount that should be on-chain after on-ramping, accounting for balance already there)

```
totalNativeTokenToPay = bridgeRequirementsOfNonNativeTokens + nativeTokenFromBridgeParams
totalNativeTokenRequired = totalNativeTokenToPay + existingNativeBalance
```

`nativeTokenFromBridgeParams` is only included when the on-ramp chain equals the destination chain (no bridging needed for the native token).

**Freeze logic**: once the user initiates on-ramping (`isBuyCryptoBtnLoading`) or completes it (`isOnRampingTransactionSuccessful`), the calculated totals are frozen in a ref. This prevents recalculation from bridge requirement updates during the payment flow. The frozen ref resets when the flow restarts.

Updates `onRampContext.nativeAmountToPay` and `nativeTotalAmountRequired` via effects (skipped while frozen).

### Fiat price quote (useTotalFiatFromNativeToken)

Fetches a Transak price quote to convert native token amount to USD:

- Endpoint: `ON_RAMP_GATEWAY_URL/price-quote`
- Query params: `fiatCurrency=USD`, `cryptoCurrency`, `isBuyOrSell=BUY`, `network`, `paymentMethod=credit_debit_card`, `cryptoAmount`
- Adds a `$5 USD` buffer to account for price fluctuations during the on-ramp process
- Derives `nativeAmountToDisplay` = `nativeAmountToPay + (cryptoAmount/fiatAmount * $5)` (buffer converted to crypto)
- **Prerequisite**: `ensureRequired(selectedChainId)` is called before `useQuery` — if `selectedChainId` is nil, the hook throws immediately (not a query guard)
- Enabled when: `!skip && fromChain && nativeTokenAmount` are truthy

## Failure / guard behavior

- **FundService.fundAgent** — rejects with `"Failed to fund agent"` on non-ok response. Backend returns 409 if funding already in progress.
- **isRefillRequired default** — uses `|| true` instead of `?? true`, so when `balancesAndFundingRequirements` is undefined, `isRefillRequired` is always `true`
- **agentFundingRequests multi-chain warning** — the provider extracts `agent_funding_requests` for only the home chain; agents requiring funds on multiple chains would lose requirements for non-home chains
- **isPearlWalletRefillRequired** — returns false when `masterSafes`, `services`, or all-services data is empty. Only considers initially funded agents.
- **useGetRefillRequirements** — returns empty array when loading, no master EOA, or no master wallet data. Caches requirements in state — won't recalculate until explicitly reset or agent type changes.
- **useAgentFundingRequests** — returns null when `isAgentFundingRequestsStale` is true (funding in progress or cooldown)
- **useInitialFundingRequirements** — returns empty object when service template is nil or master wallets not fetched. Skips chains with no `stakingProgramId`.
- **useGetBridgeRequirementsParams** — returns null when loading, no refill requirements, or no addresses. Skips invalid addresses via `isAddress` check.
- **useGetOnRampRequirementsParams** — returns null when master wallets not fetched or missing chain config
- **useTotalNativeTokenRequired** — returns early when bridge requirements unavailable or master EOA missing. Returns 0 for `totalNativeToken` when no data.
- **useTotalFiatFromNativeToken** — `ensureRequired(selectedChainId)` throws synchronously if chain ID is nil, before any query logic runs. `getEthWithBuffer` returns unmodified amount when `fiatAmount` is 0 (avoids division by zero). Logs and rethrows fetch errors.

## Test-relevant notes

- `FundService` is a single-method API client — test by mocking `fetch`. The frontend rejects with a generic string for any non-ok response (no status-specific handling)
- `BalancesAndRefillRequirementsProvider` has adaptive polling with three tiers + exponential backoff — test each tier transition and backoff counter behavior
- `isRefillRequired` uses `|| true` (not `?? true`) — always true when data is undefined. Test this edge case.
- `isPearlWalletRefillRequired` cross-references all-services data with each agent's `isInitialFunded` record or Agent Safe — test with various combinations of funded/unfunded agents
- `useGetRefillRequirements` caches requirements in state and only recalculates when empty — test the caching behavior and reset on agent type change
- `useGetRefillRequirements` combines native token requirements from master safe + master EOA — test both `AddressBalanceRecord` (real address) and `MasterSafeBalanceRecord` (placeholder) paths
- `useAgentFundingRequests` merges BigInt values across wallets — test with multiple agent wallets contributing to the same token
- `useInitialFundingRequirements` includes `PROTOCOL_BOND_WEI = 2` wei (agent bond + security deposit, as the middleware does) — negligible, but it keeps the 4-decimal ceil rounding in step with the funding screen for sub-0.01 totals
- `useGetBridgeRequirementsParams` deduplicates requests by summing amounts — test with overlapping wallet entries for the same token
- `useTotalNativeTokenRequired` freeze logic uses a ref — test that frozen values persist through re-renders when `shouldFreezeTotals` is true
- `useTotalFiatFromNativeToken` adds a fixed `$5` fiat buffer — test the buffer calculation with `getEthWithBuffer`
- `useGetOnRampRequirementsParams` always uses `AddressZero` as `from.token` — the on-ramp source is always native token
