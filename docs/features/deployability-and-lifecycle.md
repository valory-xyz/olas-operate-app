# Deployability & Service Lifecycle

## Overview

The deployability and lifecycle system determines whether an agent can be started, orchestrates the start sequence, and manages shared state. It sits at the top of the dependency chain — consuming data from services, balances, staking, wallets, and shared state to make a single "can this agent run?" decision.

The system has four layers:

1. **Deployability check** — `useDeployability` evaluates its conditions to produce a `canRun` boolean with a reason string
2. **Service start** — `useStartService` handles safe creation, service creation/update, and starting the service (shared by manual and auto-run)
3. **Deployment workflow** — `useServiceDeployment` orchestrates the full manual start flow: polling control, status overrides, state refresh, and error handling
4. **Stop** — `stopDeployment` stops a running service

```
useServiceDeployment (manual start orchestration)
  ├── useDeployability (can the agent run?)
  │     ├── useOnlineStatusContext
  │     ├── useServices (selectedService, selectedAgentConfig)
  │     ├── useBalanceAndRefillRequirementsContext (allowStart, hasBalances)
  │     ├── useActiveStakingContractDetails (eviction, eligibility, slots)
  │     ├── useRetiredProgramStatus (useIsPolySafeService's retiredSafeState + stakingDetailsState → getRetiredProgramStatus)
  │     ├── getRetiredProgramReason (the status's alert copy)
  │     ├── useIsInitiallyFunded
  │     ├── useIsAgentGeoRestricted
  │     ├── useAgentRunning (isAnotherAgentRunning)
  │     └── useSharedContext (isAgentsFunFieldUpdateRequired)
  │
  ├── useStartService (shared start logic)
  │     ├── createSafeIfNeeded (safe eligibility + creation)
  │     ├── updateServiceIfNeeded (hash, env vars, fund requirements)
  │     ├── enableWithdrawalOnlyMode (only with withdrawalOnly)
  │     └── ServicesService.startService / createService
  │
  └── polling control (pause/resume services, balances, staking)

SharedProvider (shared context)
  ├── isAgentsFunFieldUpdateRequired (env var check)
  ├── hasActiveRecoverySwap (recovery status)
  └── hasMainOlasBalanceAnimatedOnLoad (UI animation state)

SettingsService (backend config)
  └── getSettings → eoa_topups, eoa_thresholds
```

## Source of truth

- `frontend/hooks/useDeployability.ts` — deployability decision tree (returns `canRun` + `reason`)
- `frontend/hooks/useStartService.ts` — shared service start logic (safe creation, service create/update, start)
- `frontend/hooks/useServiceDeployment.ts` — manual deployment workflow (polling control, status overrides, error handling)
- `frontend/utils/service.ts` — `updateServiceIfNeeded` (hash, env vars, fund requirements, agent release, saved RPC comparison), `isValidServiceId`, `enableWithdrawalOnlyMode` / `isInWithdrawalOnlyMode`
- `frontend/utils/safe.ts` — `getSafeEligibility` (safe status derivation), `getSafeEligibilityMessage` (user-facing messages), `BACKUP_SIGNER_STATUS`
- `frontend/context/SharedProvider/SharedProvider.tsx` — shared context (AgentsFun field check, recovery status, OLAS balance animation)
- `frontend/hooks/useSharedContext.ts` — context accessor
- `frontend/service/Settings.ts` — settings API client (`getSettings`)

## Contract / schema

### Settings API (`SettingsService`)

`GET /api/settings`

```json
{
  "version": 1,
  "eoa_topups": {
    "gnosis": {
      "0xe2B4B0410f44aE3578E7A8Aa0C069eBfCC68E0A6": "30000000000000000000"
    }
  },
  "eoa_thresholds": {
    "gnosis": {
      "0xe2B4B0410f44aE3578E7A8Aa0C069eBfCC68E0A6": "5000000000000000000"
    }
  }
}
```

`eoa_topups` and `eoa_thresholds` are keyed by `SupportedMiddlewareChain`, then by EOA address, with wei-string values. Accepts `AbortSignal`. Throws `Error('Failed to fetch settings')` on non-ok response.

### Deployability result shape

Defined as `DeployabilityResult` in `frontend/hooks/useDeployability.ts`. Fields: `isLoading`, `canRun`, `reason` (why `canRun` is false, e.g., `'Phased out'`, `'Under construction'`, `'Low balance'`, `'Evicted'`), `loadingReason` (comma-separated loading sources), `isWithdrawalOnlyStart` (the start runs withdrawal-only; `useServiceDeployment` passes it on).

### SharedProvider context shape

Defined in `frontend/context/SharedProvider/SharedProvider.tsx`.

### Service update checks (`updateServiceIfNeeded`)

When starting a service, `updateServiceIfNeeded` compares the existing service against its `SERVICE_TEMPLATE` and patches any drifts:

| Check | Condition | Patch |
|---|---|---|
| Hash | `service.hash !== template.hash` | Update hash |
| Name | AgentsFun only: `service.name !== template.name` | Update name |
| Description | Missing `[Pearl service]` prefix | Prepend prefix |
| Env variables | New FIXED/COMPUTED vars in template, or FIXED value changed | Add/update vars |
| Fund requirements | Any agent/safe amount differs from template | Replace all fund requirements |
| Agent release | `service.agent_release` differs | Update release |
| Staking program | `updatedStakingProgramId` provided | Update program ID |
| RPC | A saved chain's `ledger_config.rpc` differs from its `CHAIN_CONFIG` rpc (skipped for chains this build has no config for) | Send `configurations.<chain>.rpc`, merged with that chain's other changes |

Skips the API call entirely if no changes detected (`isEmpty(partialServiceTemplate)`).

When the service holds env vars the template no longer has, a `PUT` follows with the template's full set (keeping USER values), since a `PATCH` cannot remove keys. The `PATCH` then leaves env vars out, unless it also changes the hash: the middleware checks the fixed values a hash change keeps against the new package, so they go with it.

## Runtime behavior

### Deployability decision tree (`useDeployability`)

The hook evaluates conditions in priority order. The first failing condition determines the result:

```
1. safeEligibility.ok === false (and not loading)
   → canRun: false, reason: safeEligibility.reason

2. Any dependency still loading
   → canRun: false, reason: 'Loading', loadingReason: 'Services, Balances, ...'

3. selectedAgentConfig.isPhasedOut
   → canRun: false, reason: 'Phased out'

4. isOnRetiredProgram, by getRetiredProgramStatus (the alert's classifier):
   - `withdrawalOnly` → goes on: a withdrawal-only service starts unstaked (isWithdrawalOnlyStart)
   - any other status → canRun: false, reason: getRetiredProgramReason(status), the alert's copy
     (cooldown with its end date, STAKING_DETAILS_UNKNOWN, SAFE_TYPE_UNKNOWN, UNSTAKING, or SWITCH)
   (`safeTypeLoading` and `stakingDetailsLoading` are loading sources, below)

5. selectedAgentConfig.isUnderConstruction
   → canRun: false, reason: 'Under construction'

6. isGeoLocationRestricted && isAgentGeoRestricted
   → canRun: false, reason: 'Region restricted'

7. isAnotherAgentRunning
   → canRun: false, reason: 'Another agent running'

8. hasEnoughServiceSlots === false && !isServiceStaked && !runsEvicted && !isWithdrawalOnlyStart
   → canRun: false, reason: 'No available slots'
   (`runsEvicted` = `runsInsideEvictionWindow`: evicted, `canRunWhileEvicted`, and more than `EVICTION_RUN_START_MARGIN_SECONDS` (30 min) of the eviction left; such a run does not re-stake, so it needs no slot. Closer to the end, a start could cross into a re-stake, so the slot check applies. A withdrawal-only start never stakes, so it needs no slot either)

9. isAgentEvicted && !isEligibleForStaking && !selectedAgentConfig.canRunWhileEvicted && !isWithdrawalOnlyStart
    → canRun: false, reason: 'Evicted'
    (an agent that can run evicted, Omenstrat, keeps going: it redeems; see autorun.md §3.6. So does a withdrawal-only one)

10. isAgentsFunFieldUpdateRequired
    → canRun: false, reason: 'Update required'

11. isInitialFunded === false
    → canRun: false, reason: 'Unfinished setup'

12. !canStartSelectedAgent (from refill requirements)
    → canRun: false, reason: 'Low balance'

13. All checks pass
    → canRun: true
```

Step 4 and the withdrawal-only exemptions are explained in [staking-and-rewards.md](staking-and-rewards.md#retired-staking-programs).

**Loading sources** checked (in order): Offline, Services, Balances (3 sub-checks: not enabled, loading, or no balances for selected agent), Staking (also status `stakingDetailsLoading`), Geo, Safe type (status `safeTypeLoading`, on a retired program only), Safe, Setup (`isInitialFunded === undefined`).

The `safeEligibility` parameter is optional. Currently only auto-run's `useSelectedEligibility` passes it — `useServiceDeployment` calls `useDeployability()` with no argument, so manual deployment is **not** pre-blocked by safe eligibility at this level (safe eligibility is instead checked inside `createSafeIfNeeded` during the start flow). When provided, it's checked first, even before loading state.

### Legacy agents

`AgentConfig.isLegacy` (set on **Omenstrat**, **Polystrat**, **Optimus** and **Basius**) is a label only — it changes no run, auto-run, staking, funding or withdraw behaviour. `utils/agentStatus.ts` owns the rules that use it:

- `isLegacyTagShown` — a `LegacyTag` (pill + "still maintained / no longer actively developed" tooltip) renders beside the agent name on "Select Your Agent" and beside the instance name in the agent page header (`AgentChatHeader`). Never in the sidebar, the agent details panel or the auto-run list. Any blocking state (`isUnderConstruction`, `isAddingNewBlocked`, `isPhasedOut`, `isFullyRetired`) hides the tag.
- `getAgentListRank` — "Select Your Agent" order: Connect, current agents, legacy agents, then blocked or phased-out agents; config order within a rank.
- `getSidebarTab` — the "My agents" tab in the sidebar, from that rank: legacy, blocked and retired agents go in Legacy, all others in Current. The tabs show only while the user has an unarchived agent for Legacy. The open tab is not saved; it follows the selected agent whenever the selection changes (`useSidebarTabs`).

`LegacyTabWelcome` explains the tabs once to existing users. `useLegacyTabWelcomeAudience`, at the app root, decides who gets it at the first load of the user's agents and stores `legacyTabWelcome` as `pending` or `done` (backend-bound); "Continue" sets `done`. It follows the staking announcement and shares its `useCanShowAnnouncement` check. `LEGACY_TAB_BLOG_URL` may be empty, which hides the blog link.

### Phased-out agents (retirement stage 1)

`AgentConfig.isPhasedOut` marks an agent as permanently retired — existing instances can no longer be run, only their funds withdrawn (set on **Agents.fun** and **Pett.ai**). It is distinct from `isUnderConstruction` (temporary/technical, also hides the staking section) and `shutdownDate` (sunsetting — the agent still runs until the date). Behavior when set:

- **`useDeployability`** returns `canRun: false, reason: 'Phased out'` (step 3 above), disabling the Start button.
- **Auto-run** excludes the instances two ways: `getDecommissionedInstances` (`AutoRunProvider/utils/utils.ts`) marks them `canRun: false, reason: 'Decommissioned'` and hides them from the popover entirely (see [autorun.md](autorun.md#inclusionexclusion)), and the scanner's `fetchDeployabilityForAgent` (`autoRunHelpers.ts`) returns `'Phased out'` — kept in parity with `useDeployability`.
- **Agent page** shows `AgentPhasedOutAlert` ("…has been phased out and is no longer supported. You can still withdraw funds from your Agent Wallet." + Withdraw CTA), rendered as the first/pre-empting branch in `AgentDisabledAlert`.
- **Select Agent** still lists the agent (pushed to the end as decommissioned, `getAgentListRank`); its maintenance alert drops the "Existing agents continue to run as usual." line (`FundingRequirementStep`).
- **New-epoch notifications** are skipped (`useNotifyOnNewEpoch`).

`isAgentEnabled` and `isAddingNewBlocked` are deliberately kept `true`, so the sidebar entry, the staking section, and balance polling (for the withdraw flow) remain available. A currently-running instance is **not** force-stopped — restart is blocked and the user off-ramps via Withdraw.

### Fully retired agents (retirement stage 2)

`AgentConfig.isFullyRetired` (set on **Pett.ai**) additionally hides the agent from the "Select Your Agent" screen (`SelectAgent.tsx`) and from `AVAILABLE_FOR_ADDING_AGENTS` (`config/agents.ts`) — new users never see it, not even as decommissioned. The flag is purely presentational: it **must** be set alongside `isPhasedOut` (which does the run-blocking) and `isAgentEnabled: true` (which keeps existing instances in the sidebar and the withdraw flow reachable); an invariant test in `tests/config/agents.test.ts` enforces the stacking.

Full lifecycle ladder: sunsetting (`shutdownDate`, banner only, still runs) → phased out (can't run, withdraw-only, still listed) → fully retired (also hidden from selection).

### Service start flow (`useStartService`)

Shared by both manual start (`useServiceDeployment`) and auto-run:

```
0. If withdrawalOnly and no service → throw (withdrawal-only needs an existing service)

1. createSafeIfNeeded()
   ├── getSafeEligibility() → check if safe exists on home chain; a new Safe takes the linked backup wallet when one is set
   ├── If HasSafe → return (no-op)
   ├── Manual start (`useServiceDeployment`):
   │     ├── If Loading / LinkedWalletUnreadable → show its message, throw SafeEligibilityError (no Settings; the user retries)
   │     ├── Any other status but Ready → show error message, redirect to Settings, throw SafeEligibilityError
   │     └── If Ready → WalletService.createSafe(chain, backupOwner)
   │           ├── refused (BACKUP_OWNER_NOT_LINKED / INVALID) → sendToLinkBackupWallet (error + Settings), rethrow
   │           └── BACKUP_OWNER_CHECK_FAILED → BACKUP_WALLET_CHECK_FAILED_MESSAGE, rethrow
   └── Auto-Run (`useSafeEligibility`): no UI. Throws SafeEligibilityError(status) or rethrows; `useAutoRunStartOperations` maps a refusal to AGENT_BLOCKED, and a failed check or LinkedWalletUnreadable to INFRA_FAILED (skip this turn)

2. If service exists:
   ├── updateServiceIfNeeded(service, agentType, agentConfig)
   ├── If withdrawalOnly → enableWithdrawalOnlyMode(service, agentType)
   │     (see staking-and-rewards.md → "Retired staking programs")
   ├── runPrestartCheck(queryClient, service.service_config_id, agentConfig)
   └── ServicesService.startService(service.service_config_id)

3. If no service and createServiceIfMissing:
   ├── Find SERVICE_TEMPLATE for agentType (throw if missing)
   ├── Find STAKING_PROGRAM for chain + programId (throw if missing)
   ├── ServicesService.createService({ stakingProgramId, serviceTemplate, useMechMarketplace })
   ├── runPrestartCheck(queryClient, newService.service_config_id, agentConfig)
   └── ServicesService.startService(newService.service_config_id)

4. If no service and !createServiceIfMissing:
   └── throw Error('Service not found for agent: {agentType}')
```

Past step 0, `useStartService` always creates the safe first (step 1) before any service operations.

**Prestart check.** Before every start of every agent, `runPrestartCheck(queryClient, id, agentConfig)` asks the middleware's prestart check (`GET /api/v2/service/{id}/prestart_check`) via `queryClient.fetchQuery(prestartCheckQuery(id))`. The middleware checks that the hosts the service's package declares under `deployment.prestart_check` answer, without launching the agent runner; a package that declares none gets `not_supported`. `failed` throws `PrestartCheckFailedError` before the on-chain start for every agent. `error` (a check that couldn't finish) throws only for an agent whose config has `hasPrestartCheck` (Polystrat); any other agent logs it with `console.error` and starts. `passed` and `not_supported` go on. A failed request counts as `error`, with its cause in `detail` and the error message. The cached result (`gcTime: Infinity`, so it lasts until the next start replaces it) drives the run button's "Checking" state and the alerts (see `services.md`). The contract switch (`ConfirmSwitchButton`) and the settings restart (`useConfirmModal`) start the service directly, so they call the exported `runPrestartCheck` themselves.

### Manual deployment workflow (`useServiceDeployment`)

Orchestrates the full user-initiated start:

```
handleStart()
  │
  ├── Guard: return early if no masterWallets[0]
  ├── Guard: throw if no selectedStakingProgramId
  │
  ├── pauseAllPolling()
  │     ├── setIsServicePollingPaused(true)
  │     ├── setIsBalancePollingPaused(true)
  │     └── setIsStakingContractInfoPollingPaused(true)
  │
  ├── overrideSelectedServiceStatus(DEPLOYING)
  │
  ├── startService({ ... createServiceIfMissing: true, withdrawalOnly: deployability.isWithdrawalOnlyStart })
  │     ├── On error:
  │     │     ├── showNotification('An error occurred...') — not for gas errors (modal), PrestartCheckFailedError (agent alert), SafeEligibilityError, or a backup wallet refusal / check failure (each already shown)
  │     │     ├── overrideSelectedServiceStatus(null)
  │     │     ├── resumeAllPolling()
  │     │     └── re-throw
  │
  ├── updateStatesSequentially()
  │     ├── updateServicesState()
  │     ├── refetchActiveStakingContractDetails()
  │     └── updateBalances()
  │     (errors logged but don't abort flow)
  │
  ├── overrideSelectedServiceStatus(DEPLOYED)
  ├── resumeAllPolling()
  ├── delayInSeconds(5)
  └── overrideSelectedServiceStatus(null)  // clear override after 5s
```

**Status override sequence**: `DEPLOYING` → (start completes) → `DEPLOYED` → (5s delay) → `null` (backend status takes over). This prevents UI flickering during the transition.

**`isDeployable`** combines `useDeployability().canRun` with a local `isLoading` check (services loading OR service already running OR staking contract details not loaded).

**`isLoading`** in this hook is broader than `useDeployability`'s — it also checks `isServiceRunning` and `isAllStakingContractDetailsRecordLoaded`.

### Stop flow

This flow reuses the service/deployment API surface documented in `docs/features/services.md`. In this doc, the relevant lifecycle actions are when `stopDeployment()` and `withdrawBalance()` are invoked from UI flows.

### AgentsFun field update check (SharedProvider)

For `AgentsFun` agent type only, the provider checks whether five required Twitter API environment variables have values in the selected service's `env_variables`:

- `TWEEPY_CONSUMER_API_KEY`
- `TWEEPY_CONSUMER_API_KEY_SECRET`
- `TWEEPY_BEARER_TOKEN`
- `TWEEPY_ACCESS_TOKEN`
- `TWEEPY_ACCESS_TOKEN_SECRET`

If any are empty/missing, `isAgentsFunFieldUpdateRequired` is `true`, which blocks deployment via `useDeployability` (reason: `'Update required'`).

For all other agent types, `isAgentsFunFieldUpdateRequired` is always `false`.

### Recovery status check (SharedProvider)

On mount, SharedProvider queries recovery status once (via React Query with `staleTime: Infinity`, no refetch) and maps `has_swaps` to `hasActiveRecoverySwap`. This only runs when online. The recovery endpoint and response schema are documented in `docs/features/account.md`.

## Failure / guard behavior

- **useDeployability** — returns `canRun: false` with a specific `reason` string for each failure. The `isLoading` flag is true when any of 7 data sources hasn't resolved. When `isLoading` is true, `canRun` is always false (loading is treated as blocking).
- **useDeployability safe check** — `safeEligibility` is checked first, even before loading state. If `safeEligibility.ok` is false and not loading, deployment is blocked immediately regardless of other conditions.
- **useDeployability slot check** — uses `!isNil(hasEnoughServiceSlots)` guard, so `null`/`undefined` slots (not yet loaded) don't trigger the "No available slots" rejection.
- **useStartService** — throws `Error` when: service not found and `createServiceIfMissing` is false; `stakingProgramId` is missing; service template not found; staking program not found for chain.
- **useServiceDeployment safe creation** (its `createSafeIfNeeded`, passed to `useStartService` as a callback) — while the linked backup wallet is loading or can't be read, shows its message and throws `SafeEligibilityError` without opening Settings; the user retries. Any other status but `Ready` shows the message, opens Settings and throws. A `createSafe` refused for the backup wallet goes to `sendToLinkBackupWallet`; `BACKUP_OWNER_CHECK_FAILED` shows `BACKUP_WALLET_CHECK_FAILED_MESSAGE`.
- **useServiceDeployment** — on start error: shows a notification unless the error already showed its own UI (gas, prestart check, `SafeEligibilityError`, backup wallet refusal or check failure), clears status override, resumes polling, and re-throws. State refresh errors after successful start are logged but don't throw.
- **useServiceDeployment early return** — `handleStart` returns early (no-op) if `masterWallets[0]` is falsy. Throws if `selectedStakingProgramId` is missing.
- **useServiceDeployment status override** — override is set to `DEPLOYING` immediately, then `DEPLOYED` after start succeeds, then cleared after 5 seconds. On error, override is cleared immediately.
- **updateServiceIfNeeded** — returns early (no API call) if no template found for the agent type, or if no fields have drifted.
- **SettingsService** — throws `Error('Failed to fetch settings')` on non-ok response. Accepts `AbortSignal`.
- **SharedProvider AgentsFun check** — only runs for `AgentsFun` agent type. For all others, `isAgentsFunFieldUpdateRequired` is immediately set to `false`. Returns early if `selectedService` is undefined.
- **SharedProvider recovery query** — runs once on mount with `staleTime: Infinity`. Does not refetch on window focus, reconnect, or remount. Only fires when online.

## Test-relevant notes

- `useDeployability`'s prioritized branches (the decision tree above) — test each in isolation by mocking all dependencies. Priority order matters: safe eligibility blocks before loading, loading blocks before all runtime checks, and `isPhasedOut` blocks before all other config/runtime checks (verify it pre-empts e.g. evicted/low-balance).
- `useDeployability` loading sources (listed under the decision tree) — test each independently. The `loadingReason` string is comma-separated and reflects which sources are still loading.
- `useDeployability` balance loading has 3 sub-checks: `!isBalancesAndFundingRequirementsEnabledForAllServices`, `isBalancesAndFundingRequirementsLoadingForAllServices`, and `!hasSelectedAgentBalances`. All three produce `'Balances'` in `loadingReason`.
- `useDeployability` slot check — verify the `!isNil(hasEnoughServiceSlots)` guard: `undefined` should NOT trigger "No available slots", but `false` should (when not staked).
- `useDeployability` geo check — only blocks when BOTH `isGeoLocationRestricted` AND `isAgentGeoRestricted` are true.
- `useStartService` — test the three paths: existing service (update + start), new service (create + start), no service without `createServiceIfMissing` (throws).
- `useStartService` — verify `createSafeIfNeeded` is always called first, before any service operations.
- `useServiceDeployment` — test the polling pause/resume lifecycle: all three polling systems are paused before start and resumed after.
- `useServiceDeployment` — test the status override sequence: DEPLOYING → DEPLOYED → null (after 5s). On error: DEPLOYING → null (immediate).
- `useServiceDeployment.isLoading` — differs from `useDeployability.isLoading`: also checks `isServiceRunning` and `isAllStakingContractDetailsRecordLoaded`.
- `updateServiceIfNeeded` — test each comparison independently: hash, name (AgentsFun only), description prefix, env vars (new FIXED/COMPUTED, updated FIXED), fund requirements, agent release, saved RPC. Test that no API call is made when nothing changed.
- `SharedProvider` AgentsFun check — test with all 5 env vars present (false), one missing (true), non-AgentsFun agent (always false), and `selectedService` undefined (no-op).
- `SharedProvider` recovery query — mock `RecoveryService.getRecoveryStatus`, verify it fires once, and test `has_swaps` → `hasActiveRecoverySwap` mapping.
- `SettingsService` — mock `fetch`, test request URL and headers, test ok and error responses.
- `isValidServiceId` — test with valid numbers, 0, -1, null, undefined.
