# Auto-Run Feature Reference

Single source of truth for the auto-run agent rotation feature.
Covers architecture, configuration, behavior, edge cases, and bugs fixed.

---

## 1. Architecture

### File Structure

```
frontend/context/AutoRunProvider/
  AutoRunProvider.tsx          — React context provider; wires hooks, exposes state/actions to UI
  constants.ts                 — Shared status enums and core auto-run timing constants
  types.ts                     — Shared TypeScript types (AgentMeta, AutoRunContextType, etc.)
  hooks/
    useAutoRunController.ts    — Composition root; wires signals + operations + scanner + lifecycle
    useAutoRunSignals.ts       — Shared refs, wait helpers, scan scheduling
    useAutoRunOperations.ts    — Thin composition hook for start/stop/rewards operations
    useAutoRunStartOperations.ts — Guarded start flow with retries (eligibility verified by scanner before call)
    useAutoRunStopOperations.ts  — Stop flow with deployment confirmation + recovery retries
    useAutoRunScanner.ts       — Queue traversal, candidate selection, startSelectedAgentIfEligible
    useAutoRunLifecycle.ts     — Effects: rotation on rewards, rewards polling, startup/resume, runtime watchdog, eviction watchdog
    useAutoRunVerboseLogger.ts — Verbose log gate utility (tied to AUTO_RUN_VERBOSE_LOGS)
    useAutoRunStore.ts         — Store persistence (enabled, includedAgentInstances, userExcludedAgentInstances) + one-time migrations
    useConfiguredAgents.ts     — Derives AgentMeta[] from services
    useLogAutoRunEvent.ts      — Prefixed logging utility
    useSelectedEligibility.ts  — Eligibility for the currently selected agent
    useSafeEligibility.ts      — Safe creation checks
  utils/
    autoRunHelpers.ts          — refreshRewardsEligibility, fetchDeployabilityForAgent, formatEligibilityReason, isOnlyLoadingReason, waitForEligibilityReadyHelper
    utils.ts                   — getAgentDisplayName, notifySkipped, notifyStartFailed, notifyGoalReached, list utilities
```

### Data Flow

```
AutoRunProvider
  └─ useAutoRunController (composition root)
       ├─ useAutoRunSignals      → refs, wait loops, scheduleNextScan
       ├─ useAutoRunOperations   → startAgentWithRetries, stopAgentWithRecovery
       │   ├─ useAutoRunStartOperations  → guarded start with retries + eligibility gates
       │   └─ useAutoRunStopOperations   → stop + deployment polling + bounded recovery
       ├─ useAutoRunScanner      → scanAndStartNext, startSelectedAgentIfEligible
       └─ useAutoRunLifecycle    → rotation effect, rewards poll, startup/resume, runtime watchdog, eviction watchdog
```

### Key Refs

| Ref | Purpose |
|-----|---------|
| `enabledRef` | Live auto-run enabled state for async loops |
| `runningAgentTypeRef` | Currently running agent type (from react-query polling) |
| `runningServiceConfigIdRef` | Currently running instance's serviceConfigId |
| `rewardSnapshotRef` | Per-instance last rewards read (`RewardSnapshot`); never wiped, checked when used (§3.8) |
| `lastRewardsEligibilityRef` | Per-instance previous rewards state; guards duplicate rotation triggers |
| `stallClockRef` | When the running instance's activity-goal count last moved (§3.9) |
| `stallDeferredRef` | Instances moved on from for a stall, with the epoch it happened in (§3.9) |
| `isRotatingRef` | Prevents overlapping rotation/startup flows |
| `wasAutoRunEnabledRef` | Distinguishes first enable from agent-stopped-while-enabled |
| `stopRetryBackoffUntilRef` | Per-instance exponential backoff after stop timeout |
| `scanTimeoutRef` | Pending `scheduleNextScan` timer |
| `balanceLastUpdatedRef` | Tracks when balance data was last refreshed |
| `didLogStaleRef` | Deduplicates "balances stale" log messages |
| `skipNotifiedRef` | Per-instance+reason notification dedup; cleared on disable |
| `runningSinceRef` | Timestamp when current instance started; used by runtime watchdog |
| `rotationCycleSeqRef` | Sequence counter for cycle correlation IDs in verbose logs |
| `startOperationSeqRef` | Op-id sequence for structured start phase logs |
| `stopOperationSeqRef` | Op-id sequence for structured stop phase logs |

---

## 2. Configuration Constants

Note: timing constants are centralized in `constants.ts` to avoid duplicate knobs.

| Constant | Value | Purpose |
|----------|-------|---------|
| `AUTO_RUN_START_DELAY_SECONDS` | 30s | Delay before starting after first enable (gives user time to configure) |
| `AUTO_RUN_VERBOSE_LOGS` | true | Gates high-volume diagnostic logs; set to true while actively debugging incidents |
| `COOLDOWN_SECONDS` | 20s | Delay after stop before starting next instance |
| `RUNNING_AGENT_MAX_RUNTIME_SECONDS` | 4h | Watchdog threshold for maximum continuous runtime per instance |
| `ACTIVITY_GOAL_STALL_SECONDS` | 1h | A running instance whose activity-goal count has not moved for this long after its staking KPI is met is stalled (§3.9) |
| `STALL_CLOCK_MAX_READ_GAP_SECONDS` | 10min | A longer gap between goal reads (e.g. system sleep) restarts the stall clock (§3.9) |
| `RUNNING_AGENT_WATCHDOG_CHECK_SECONDS` | 5min | Runtime watchdog check cadence |
| `RUNNING_AGENT_ELIGIBILITY_CHECK_SECONDS` | 10min | Eviction watchdog cadence — how often the running instance's on-chain staking state is re-read |
| `HEALTH_SUMMARY_INTERVAL_SECONDS` | 15min | Aggregated auto-run health log cadence (error/success counters); only emitted when `AUTO_RUN_VERBOSE_LOGS=true` |
| `RETRY_BACKOFF_SECONDS` | [30, 60, 120] | Progressive backoff between start retries |
| `REWARDS_POLL_SECONDS` | 120s | How often to poll rewards for the running instance; also how long a "not done" read can decide a start |
| `SCAN_BLOCKED_DELAY_SECONDS` | 10min | Rescan delay when instances are blocked (low balance, evicted, etc.) or their rewards status is unknown |
| `SCAN_ELIGIBLE_DELAY_SECONDS` | 30min | Rescan delay when all instances have earned rewards |
| `SCAN_LOADING_RETRY_SECONDS` | 30s | Rescan delay on transient loading states |
| `START_TIMEOUT_SECONDS` | 900s (15min) | How long to wait for DEPLOYED status after start; also used as stop-confirmation timeout |
| `STOP_REQUEST_TIMEOUT_SECONDS` | 300s (5min) | Timeout for stop request API call (separate from stop confirmation polling) |
| `STOP_RECOVERY_MAX_ATTEMPTS` | 3 | Bounded stop retries per rotation |
| `STOP_RECOVERY_RETRY_SECONDS` | 60s | Delay between stop recovery attempts |
| `AGENT_SELECTION_WAIT_TIMEOUT_SECONDS` | 60s | Hard timeout for UI selection to match requested instance |
| `DISABLE_RACE_STOP_CHECK_INTERVAL_MS` | 10s | Poll cadence when checking for an instance that started during a concurrent disable |
| `DISABLE_RACE_STOP_MAX_CHECKS` | 90 | Max follow-up checks (90 × 10s = 15min window) before giving up on the disable-race guard |
| `SLEEP_DRIFT_THRESHOLD_MS` | 30s | Max allowed clock drift before treating as sleep/wake |
| `AGENT_SELECTION_WAIT_TIMEOUT_SECONDS * 3` | 180s (3min) | Derived balances wait timeout |
| `REWARDS_POLL_SECONDS * 1000` | 120s | Derived balance staleness threshold |

---

## 3. Core Flows

### 3.1 First Enable

1. User toggles auto-run ON.
2. `useAutoRunLifecycle` startup effect fires. `wasEnabled = false` (first enable).
3. Wait `AUTO_RUN_START_DELAY_SECONDS` (30s) to let user adjust agent list.
4. Fetch live deployment statuses, bypassing the shared query cache. If any agent is deployed, deploying or stopping, leave it alone. A failed or timed-out read defers startup for a 30s retry.
5. Try `startSelectedAgentIfEligible` — checks rewards, eligibility, balances for the currently selected agent.
6. If selected can run → start it. If not → `scanAndStartNext` iterates the included queue.

Idle recovery while Auto-run is already enabled waits the 20s cooldown and performs the same live check. A confirmed start does not schedule safety-net recovery just because the deployment poll has not caught up. This prevents recovery from starting the sidebar selection and replacing the agent Auto-run just chose.

### 3.2 Rotation on Rewards

The rotation signal is regime-aware (OPE-1803): `refreshRewardsEligibility` returns "epoch work done", which for new (decoupled-activity) staking contracts is `activityThisEpoch >= activityTarget` and for legacy contracts is the on-chain staking KPI (`isEligibleForRewards`). Both are read on-chain, so it works for stopped candidates too. See `staking-and-rewards.md` → "Decoupled-activity regime".

An instance counts as done for the epoch when **both** that staking signal and the agent's own activity goal are met (OPE-1801), or when the agent reports that no market is left to try. The goal comes from the `activity_goal` block the agent writes into `agent_performance.json`, read through `ServicesService.getAgentPerformance` (`frontend/utils/activityGoal.ts` → `deriveIsDoneForEpoch`):

- current block with `no_markets_left: true` (Omenstrat with nothing left to try or redeem this epoch) → done, with or without the staking signal (`deriveIsNoMarketsLeft`); `is_met` is reported apart and stays as the agent wrote it;
- staking signal false → not done;
- no (or malformed) block, i.e. an older agent build → the staking signal alone, as before;
- block whose `period_start` predates the epoch's `tsCheckpoint` → goal not met;
- otherwise → `activity_goal.is_met`.

The goal is read once the staking signal is met, and before it only for an agent whose config sets `canReportNoMarketsLeft` (Omenstrat), so a `no_markets_left` agent is done before its staking signal is met; other agents make no goal read before it. A failed performance read leaves a staking agent whose staking signal is met unknown (`undefined`), so callers keep the previous snapshot and the scanner retries instead of starting it; before the staking signal is met it counts as not done, as for Connect, unless the instance was already done in that epoch (only `no_markets_left` can make it so), whose snapshot is then kept. The snapshot records `noMarketsLeft` (`deriveIsNoMarketsLeft`), which `isSnapshotGoal` compares so that any change in it forces a new read, and `noMarketsStandby` when the agent idles for lack of markets before reaching its goal (`deriveIsNoMarketsStandby`), which the hand-over notification reads. Both writers take these fields from `snapshotGoalFields`. The Overview gets the same distinction from `useEpochWorkStatus()`, whose `workStatus` is `no-markets-standby` in that case and `standby` otherwise; both report done by `deriveIsNoMarketsLeft`, the rule `deriveIsDoneForEpoch` uses, and before the staking signal is met only for an agent that sets `canReportNoMarketsLeft`. A malformed block is logged as `activity goal malformed: <id>: <zod issues>` and reads as no block. The decision log line carries `goal=<progress>/<target> goalMet=<bool> goalCurrent=<bool> → done=<bool>` (or `goal=none` / `goal=unavailable`, or `goal=unread` when the staking signal is not met and the agent does not set `canReportNoMarketsLeft`), with ` noMarketsLeft=true` appended when the block reports it. The selection-driven snapshot in `useAutoRunSignals` uses `useEpochWorkStatus().isDoneForEpoch`, so both writers agree.

1. `REWARDS_POLL_SECONDS` interval calls `refreshRewardsEligibility(runningServiceConfigId)`.
2. Snapshot update bumps `rewardsTick` → rotation effect fires.
3. Effect detects `false → true` transition via `lastRewardsEligibilityRef` guard.
4. `rotateToNext(currentServiceConfigId)` runs the pre-check (`findRunnableAlternate`), the same for every trigger — the rewards edge, a stall, the watchdog, an eviction that cannot be cleared, and Connect's minutes:
   a. Read rewards for the other instances, in order after the current one. Done and unknown ones never count.
   b. The rest go through `fetchDeployabilityForAgent` with the running gate ignored; the first that can start is the next agent. Empty-pool instances count only if none can, then stall-deferred ones (§3.9), unless the current instance is itself stalled.
   c. None → the current instance keeps the slot. Each instance passed over is logged with the check that excluded it, and the order is checked again in 30min (10min after a forced rotation, or when an instance was passed over for an unknown rewards status): when that recheck fires, a forced rotation (watchdog, eviction) is retried as it was, since its trigger would not recur for hours; otherwise `lastRewardsEligibilityRef[current]` is cleared, so an unchanged `true` re-runs the pre-check. Either way the order is read as it is then (an instance added during the hold included).
   d. Next agent X → `stopAgentWithRecovery` → reset `lastRewardsEligibilityRef[current]` → cooldown → `scanAndStartNext(current, { first: X, stoppedId: current })`. The scan tries X first, re-checking its deployability and then its rewards, even when X is an empty-pool or stall-deferred instance, then the usual order; it treats `current` as stopped, since the stop probe confirmed it, instead of waiting for the deployment poll, which can lag by a minute with the window hidden and would make every other candidate read "Another agent running".
   e. `rotate_end status=ok` and `rotationsSucceeded` only when an instance other than `current` started; `status=none` when the scan started nothing (or `current` again), `status=kept` from step c.

**No market left (Omenstrat).** When the rewards edge hands over a staking agent whose last read had `noMarketsStandby`, `notifyGoalReachedOnHandOver` is called once the stop is confirmed, with `NO_MARKETS_LEFT_HAND_OVER_BODY` as the body: title `Omenstrat agent "<instance>" finished its run`, body "No markets left to trade this epoch. Moving to next agent." A forced hand-over sends none, and a later scan in the epoch passes over the agent as done for the epoch.

Note: Resetting `lastRewardsEligibilityRef` on successful stop is critical — without it the guard stays `true` from the current epoch and permanently blocks rotation in all future epochs when this instance runs again.

### 3.2a Connect (agents on minutes per run)

Connect (`agentConfig.runsOnMinutesPerRun`, read through `runsOnMinutesPerRun(meta)`) has no epoch, whether or not the user staked it: its rewards depend on the request the user makes in its session, not on the run. It is an ordinary checklist row and uses the same "done" rule as every other agent, with no staking half: its `activity_goal` block is current and `is_met`. Connect opens one run window per process and keeps `is_met` true once its minutes have elapsed, so it rotates through the same `false → true` rotation effect.

- **Not running:** `refreshRewardsEligibility` returns `false` without a fetch or throttle, since its next process opens a fresh window. The circular order reaches it after every other agent has had a turn, and `rotateToNext` from a finished staking agent hands over to it.
- **Running:** done when the block is current and `is_met`. Freshness is the only per-type difference: the block is current when `period_start >= floor(startRequestedAt / 1000)`, the moment the app last asked the backend to start the instance (`ServicesService.getStartRequestedAt`). `ServicesService.startService` records it on every path, so a manual start or restart counts the same as an Auto-run start. That ignores a leftover `is_met: true` from the previous process before the new one rewrites the file at boot. The record lives in memory: after a frontend reload while Connect keeps running there is no floor, and a leftover met block counts until the process rewrites it. The start request is used rather than `lastStartedAt`, which is stamped only once the deployment is confirmed, after the new process has already opened its window.
- **Hand-over:** the §3.2 pre-check, and the scan starts the agent it chose. Connect is stopped only if one can start; the goal-reached notification ("Connect agent "…" finished its run") is sent on that stop, once per hand-over. Otherwise Connect keeps running and `lastRewardsEligibilityRef[connect]` is reset, as on a stop failure: Connect's `is_met` never goes back to false within a process, so the reset is what lets the next rewards poll re-check, and hand over once another agent becomes ready.
- A watchdog or eviction hand-over sends no goal-reached notification.
- `fetchDeployabilityForAgent` skips the staking reads for `no_staking` and for an agent on minutes per run, so a staked Connect is never skipped for eviction, an empty reward pool or a full contract, and `AgentMeta.chainId` is the instance's own chain (`getServiceEvmChainId`).
- **Upgrade:** Connect instances that exist when the version first loads are added once to `userExcludedAgentInstances` (`autoRun.connectAutoRunMigrated`); later instances are auto-added.

### 3.3 Resume After Stop (Sleep/Wake, Backend Crash)

1. Agent stops while auto-run is enabled → `runningAgentType` becomes null.
2. Startup effect fires with `wasEnabled = true`.
3. Cooldown (`COOLDOWN_SECONDS` = 20s).
4. Try `startSelectedAgentIfEligible` — this prioritizes the currently selected agent (usually the previously-running one because selection is persisted).
5. If it can still run → restart it. If not → `scanAndStartNext`.

### 3.4 Disable

1. `setEnabled(false)` → `enabledRef.current = false` + `stopRunningAgent()`.
2. All wait loops check `enabledRef.current` and exit early.
3. `stopAgentWithRecovery` runs to completion (does NOT check `enabledRef` — intentional, stop must finish).
4. Scan timers cleared.

### 3.5 Long-Running Agent Watchdog

1. While auto-run is enabled and an agent is running, watchdog checks runtime every 5 minutes.
2. If the same agent has been running for more than 4 hours continuously, watchdog attempts forced `rotateToNext`: the §3.2 pre-check picks the next agent that still needs its turn and can start, and the scan starts that one, not the current one.
3. If no other agent can start, the current agent is kept running (no stop-to-idle), the log names the check that excluded each other agent, and the order is checked again in 10 minutes.
4. If rotate/recovery fails, scanner fallback is scheduled with blocked delay.

### 3.6 Evicted Running Instance

The eviction gate in `fetchDeployabilityForAgent` only runs when choosing a candidate to *start*. Neither rotation trigger can fire once the running instance is evicted — rewards eligibility can no longer flip false→true, and the runtime watchdog is purely time-based — so before this check an evicted instance held the queue until the runtime cap, crash-looping the whole time if its agent exits on eviction (OPE-1920).

1. Every 10 minutes (`RUNNING_AGENT_ELIGIBILITY_CHECK_SECONDS`), the running instance's deployability is re-read. The read happens *outside* `isRotatingRef`, which is claimed only once there is something to do — otherwise every check would block the runtime watchdog and the rewards trigger for the duration of a network call.
2. Not evicted, or a transient result (e.g. RPC failure) → no action. A failed staking read must never stop a healthy agent.
3. Evicted and past `minimumStakingDuration` → `stopAgentWithRecovery`, then `COOLDOWN_SECONDS`, then `startAgentWithRetries` for the same instance; the start re-stakes it through the middleware's deploy endpoint. A failed stop aborts before the start and records the usual backoff. The cooldown is the same one rotation uses — the backend needs time to tear the service down before a start on the same instance is accepted. `runningSinceRef` is reset afterwards, since the instance id does not change across the recovery, as is the rewards guard.
4. Evicted and still inside `minimumStakingDuration` → forced `rotateToNext`. Nothing can re-stake it until the window ends, so the queue should move on. The pre-check passes over other evicted instances, so an agent that can run evicted (`AgentConfig.canRunWhileEvicted`, Omenstrat: it keeps redeeming) is handed over only when another agent can start; otherwise it keeps the slot.

**Agents that can run evicted.** For an agent with `canRunWhileEvicted`, an eviction inside `minimumStakingDuration` does not block a start, and needs no free slot since the run does not re-stake, unless less than `EVICTION_RUN_START_MARGIN_SECONDS` (30 min) of the eviction is left, when the start could cross into a re-stake (`runsInsideEvictionWindow`, shared with `useDeployability` and the alerts): `useDeployability` lets Start through, and `fetchDeployabilityForAgent` runs the remaining gates and then returns `{ canRun: false, reason: 'Evicted', isEvictedRunnable: true }`, ahead of the empty-pool check since an evicted agent earns nothing. The scanner defers such a candidate behind the empty-pool and stall-deferred ones, re-checks it before starting, and starts it only when no other agent could start (`scan: started evicted X to redeem, no other agent could start`). The selected-agent fast path defers it without a skip notification. Every other agent keeps the `Evicted` skip.

The running instance is re-checked after the read as well as before it: a rotation can *complete* while the staking call is in flight, and acting on the original id then would stop a different agent.

**Why the callbacks are held in refs.** `getDeployabilityForRunningInstance`, `startAgentWithRetries` and `rotateToNext` are all kept in refs rather than listed as effect dependencies. They close over data derived from the services query, which refetches every 5 s; left in the dependency array they would tear down and recreate this interval faster than its 10-minute period, so the check could never fire. The runtime watchdog survives the same churn only because `runningSinceRef` carries its progress across restarts — this check is stateless, so it has to avoid the churn instead. `useAutoRunLifecycle.test.ts` pins this with a re-render test.

**Division of labour with the middleware.** The middleware's health checker also re-stakes an evicted service, from its own restart loop, about five minutes after the agent process dies. That is why this interval is 10 minutes and not shorter: tightening it mostly buys races with work that layer is already doing. Auto-run covers what the middleware cannot see — an agent type that stays up while evicted (its health probe never fails, so `_restart` is never reached) and the locked-eviction rotation, which only auto-run can perform. Overlap is safe: `stopAgentWithRecovery` cancels the middleware's health-check job before anything on-chain happens, and the middleware serialises its staking flow on a per-service lock.

### 3.7 Observability

1. When `AUTO_RUN_VERBOSE_LOGS=true`, start/stop operations emit structured phase logs with operation ids:
`start_prepare`, `start_request`, `start_confirm`, `stop_request`, `stop_confirm`, `stop_retry`.
2. When `AUTO_RUN_VERBOSE_LOGS=true`, rotation and watchdog flows emit cycle correlation ids:
`cycle=<id> trigger=<rewards|stall|watchdog|eviction> phase=<...>`, plus `cycle=<id> trigger=<t> pass over <id>: <check>` for every instance the pre-check or the rotation's scan passes over (transient ones included).
3. When `AUTO_RUN_VERBOSE_LOGS=true`, every 15 minutes (while auto-run is enabled), a health summary log is emitted with counters:
`startErrors`, `stopTimeouts`, `rewardsErrors`, `eligibilityTimeouts`, `rotationsSucceeded`, `healthCheckRestarts` (increases of a polled deployment's `agent_liveness.restarts_since_last_healthy`).

### 3.8 Rewards Snapshot

Every rewards read is stored as a `RewardSnapshot` — `done`, `readAt`, staking program, `tsCheckpoint`, `livenessPeriod` and the goal unit/target/period start it was read with, plus `noMarketsLeft` and `noMarketsStandby` (§3.2) — by `refreshRewardsEligibility` and by the selected-instance writer in `useAutoRunSignals` (fed from the RewardProvider). It is never wiped. `getUsableRewardStatus` decides whether it can still decide a start:

- `false` holds for `REWARDS_POLL_SECONDS` after its read; after that a new read is made before deciding. The read throttle is the same 120s, so a throttled `refreshRewardsEligibility` call answers from the snapshot, and a scan reuses the pre-check's read.
- `true` holds at any age for the same staking program and goal, and is dropped once its epoch expires. `useAutoRunSignals` records the selected instance's goal whenever it loads (`getObservedGoal`); once a goal with another unit, target or period start, or a different `noMarketsLeft` (the `no_markets_left` of a current block), has been seen after the read, the `true` needs a new read, so a market that comes back is noticed.
- A stall-driven `true` is marked `stalled` and only holds while that instance is still running with an expired stall clock. After stopping or resetting the clock, the next read bypasses the throttle so the instance can run again if no successor starts.
- Selected-instance snapshots use the actual successful query timestamps, taking the older of rewards and activity-goal reads when both are needed. Re-renders do not renew freshness, and older provider data never overwrites a newer direct read.
- A failed read is unknown.

The scanner reads rewards after an instance's deployability check, not before, since that check can take long enough for a `false` to go stale. `startAgentWithRetries` takes an `isStillDue` check, which the scanner passes so a new read still saying "not done" is required right before every start request (the balance wait and retries can outlast the first read); otherwise the start returns `agent_blocked` (`start_request status=not_due`).

Unknown (`undefined`) never means "go". The scanner loop, the empty-pool fallback and `startSelectedAgentIfEligible` pass the instance over with `<id>: rewards status unknown, passing over` and an `eligibilityTimeouts` count, without a skip notification. A scan that starts nothing with only unknowns left reschedules in `SCAN_BLOCKED_DELAY_SECONDS`, leaving the slot empty; a running agent keeps running.

### 3.9 Stalled Agent

A staking agent can meet its staking KPI but never reach its activity goal (e.g. a bet size too low to trade). Without a check it held the slot for the 4h runtime cap.

- The stall clock (`updateStallClock`) runs only for the running instance, on fresh reads where its staking KPI is met and its goal block is current and not met. It starts on the first such read and restarts whenever the goal's `progress`, `target` or `period_start` changes. Any other read clears it, so time before the KPI is met never counts. `activity_goal.updated_at` is not read (the trader stamps it on every round). A gap of more than `STALL_CLOCK_MAX_READ_GAP_SECONDS` since the previous read, such as system sleep, also restarts it, and an unread clock is never stalled, so time the agent could not work never counts. The clock lives in memory: a Pearl restart, turning Auto-run off, or any change of the running instance (a stop or a hand-over) starts it over.
- After `ACTIVITY_GOAL_STALL_SECONDS` without a change, the read is "stalled": `deriveIsDoneForEpoch` returns `true` and the decision log ends `→ done=true stalled=true`, so the usual `false → true` edge fires with `trigger=stall`.
- If the pre-check finds another agent, the stalled one is stopped and, once the stop is confirmed, deferred (`stallDeferredRef`), with no goal-reached notification. After a stop timeout it keeps running and is not deferred. For the rest of the epoch the scanner tries it only after every rewarded and empty-pool candidate (a stalled instance on an empty pool counts as stalled), unless the pre-check chose it, and starts it with a fresh hour. The deferral ends with the epoch.
- If no other agent can start, it keeps running and its hour starts again.
- Connect (minutes per run) is never stalled.

### 3.10 Retired Staking Program

`runDeployabilityChecks` skips two kinds of instance. The rules are those of Home's alert, in [staking-and-rewards.md](staking-and-rewards.md#retired-staking-programs).
- **Already withdrawal-only** (`isInWithdrawalOnlyMode`), right after the phased-out check: skipped with the withdrawal-only copy. It runs only when the user starts it.
- **On a retired program**, after the another-agent-running check and before the other step-4 reads. The current program is the on-chain one (`getCurrentStakingProgramByServiceIdOrThrow`) for an instance with a valid token, else the stored `stakingProgramId`. If that read fails, the instance is deferred (`Staking data unavailable`, transient), since the stored id may name a program the service isn't staked on.
- The skip `reason` is the alert's copy for the instance's status (`getRetiredProgramStatus` → `getRetiredProgramReason`), so `notifySkipped` sends it as the notification body. The Safe type comes from `ctx.isPolySafeService` (`fetchIsPolySafeService`), and the staking details from the same `getStakingContractDetails` / `getServiceStakingDetails` reads as step 4.
- The Safe-type and staking-details reads feed the same classifier as Home, so a cooldown wins over an unreadable Safe type. An unreadable Safe type or staking details gives their copy, logged and transient, since both clear once the read works. The other skips are deterministic.
- The skip also reports an eviction (`isAgentEvicted`, never `isEligibleAfterEviction`, since Start is blocked), for PolySafe instances too, so the eviction watchdog rotates a running one away instead of restarting it.
- Instances stay in the rotation (not `getDecommissionedInstances`) and are picked again once they are on a new program.

---

## 4. Wait Loop Guardrails

All waits are guarded by `enabledRef.current`, `sleepAwareDelay()`, and hard timeouts:

| Wait Function | Hard Timeout | Sleep Detection | Exits on Disable |
|---------------|:---:|:---:|:---:|
| `waitForAgentSelection` | 60s (`AGENT_SELECTION_WAIT_TIMEOUT_SECONDS`) | Yes | Yes |
| `waitForBalancesReady` | 180s (`AGENT_SELECTION_WAIT_TIMEOUT_SECONDS * 3`) | Yes | Yes |
| `waitForRunningAgent` | 900s (`START_TIMEOUT_SECONDS`) | Yes | Yes |
| `waitForStoppedDeployment` | 900s (`START_TIMEOUT_SECONDS`) | Yes | No (stop must finish) |
| `waitForEligibilityReady` | 60s (`AGENT_SELECTION_WAIT_TIMEOUT_SECONDS * 1000`) | Yes | Yes |

**No wait can block indefinitely.** Every wait has a hard timeout that returns `false`, allowing the caller to reschedule or bail.

### 4.1 Hold while money leaves an agent

`AutoRunHoldProvider` lets a withdrawal from an agent block Auto-run, so the agent isn't started or stopped under it.

- `hold()` blocks new start and stop attempts at once, then waits for the attempt already running. The withdrawal is sent only after that.
- Starts end as `aborted` with the reason `held while money leaves an agent`; stops, rotations and watchdog actions are skipped and come up again on a later check.
- The hold is released on any outcome, and is kept in memory only, so a reload can't leave Auto-run blocked.

---

## 5. Start Attempt Result Handling

`startAgentWithRetries` returns a structured `AutoRunStartResult`:

| Status | Meaning | Scanner Response |
|--------|---------|-----------------|
| `started` | Agent deployed and running | Done |
| `agent_blocked` | Deterministic blocker (low balance, evicted, a `failed` prestart check, etc.) | Skip with notification, advance queue |
| `infra_failed` | Transient failure (RPC/network/timeout) | Mark `hasInfraFailed`, continue scan to try remaining candidates; schedule short rescan if all fail |
| `aborted` | Auto-run disabled or held (§4.1) | Stop processing |

A `PrestartCheckFailedError` from `startService` with status `failed` (a host the agent's package declares didn't answer) returns `agent_blocked` at once, without retries, like `Region restricted`, and sends the deduplicated skip notification (`notifySkipOnce`) with the agent's issue titles and descriptions. Status `error` (the check could not complete) throws only for an agent with `hasPrestartCheck` (Polystrat), where it is an ordinary start error: retried with backoff, then `infra_failed`. Any other agent starts.

`aborted` is returned only when auto-run is disabled (`enabledRef.current` is false) or held (§4.1). A held start carries a `reason`, and the scanner logs it instead of a timeout. Transient gates that fail while auto-run is still enabled — a balance-wait timeout, an interrupted retry backoff — return `infra_failed`, not `aborted`, so a single stalled agent does not pause the whole rotation.

The `infra_failed` handling prevents the scanner from permanently rotating the selected agent on a transient failure. Remaining candidates in the current scan cycle are still tried (they may have different staking contracts and sufficient balance), but the selected agent is not replaced as the preferred choice.

---

## 6. Stop Recovery

`stopAgentWithRecovery` uses bounded retries:

1. Call `ServicesService.stopDeployment()` (with 300s HTTP timeout via `withTimeout`).
2. Poll `ServicesService.getDeployment()` (with 15s per-request timeout) until status is not `DEPLOYED/DEPLOYING/STOPPING`, up to `START_TIMEOUT_SECONDS`.
3. Fallback: check `runningAgentTypeRef.current !== agentType`.
4. If failed → wait `STOP_RECOVERY_RETRY_SECONDS`, retry.
5. Max `STOP_RECOVERY_MAX_ATTEMPTS` attempts.

On final failure in `rotateToNext`:
- Reset `lastRewardsEligibilityRef[agent]` to `undefined` (prevents permanent rotation blockage).
- Set `stopRetryBackoffUntilRef[agent]` to suppress immediate re-trigger from rewards poll.
- Schedule rescan in `SCAN_BLOCKED_DELAY_SECONDS` (10min).

---

## 7. Sleep/Wake Detection

### Mechanism
`sleepAwareDelay(seconds)` in `frontend/utils/delay.ts`:
- Records `Date.now()` before setTimeout.
- After setTimeout resolves, checks if `elapsed > expected + 30s`.
- Returns `false` on drift (sleep detected), `true` on normal completion.

### Coverage
Every delay and poll interval in auto-run uses `sleepAwareDelay`. On `false`:
- Wait functions return `false` / `undefined`.
- Callers bail out of the current flow.
- Safety net in startup effect's `.finally()` detects "flow interrupted before scan" and schedules a rescan.

### Stale Balance Detection
`balanceLastUpdatedRef` tracks when balance data was last refreshed. If older than 120s, `waitForBalancesReady` triggers a refetch and waits for fresh data before proceeding.

---

## 8. Eligibility Normalization

`normalizeEligibility` handles two special cases:

1. **"Another agent running"** → Treated as transient Loading (not a skip). This avoids false skip notifications during rotation transitions.
2. **"Loading: Balances" with live balances ready** → Overridden to `{ canRun: true }`. Catches stale render where deployability says Loading but balances context is already resolved.

---

## 9. Notification Deduplication

- **Skip notifications** (`notifySkipOnce`): Stored per `agentType + reason` in `skipNotifiedRef`. Same reason fires only once while auto-run stays enabled. Cleared on disable.
- **Loading reasons** are never notified (passed as structured loading flag).
- **"balances stale" log**: `didLogStaleRef` logs once per staleness window; resets when balance data actually changes.

---

## 10. Scenarios and Expected Behavior

### Happy Path

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 1 | Enable with 1 eligible agent | Starts immediately | `startSelectedAgentIfEligible` → start |
| 2 | 3 eligible agents | Start selected → rotate on rewards → rotate → 30min cooldown → repeat | Follows included order, rotates on rewards |
| 3 | Enable while agent already running | No new start; wait for rewards | `if (runningAgentType) return` guard |
| 4 | Disable while running | Stop agent; switch shows loading | `setEnabled(false)` → `stopRunningAgent()` |

### Rotation

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 5 | Agent earns rewards | Stop → cooldown → start next | `false→true` transition triggers `rotateToNext` |
| 6 | Agent already earned before enable | Skip, move to next | Rewards snapshot check before start |
| 7 | All agents earned | Keep current running, recheck the whole order in 30min | Pre-check finds no alternate → `SCAN_ELIGIBLE_DELAY_SECONDS`; the recheck clears the held agent's rewards guard |
| 7e | Running agent stalled on its activity goal for 1h | Move to the next agent that can start; the stalled one runs again only when nothing else can | §3.9 |
| 7f | Agent added during a hold | Started on the next recheck at the latest | §3.2 step c re-reads the order |
| 7a | Epoch expired (clock = 0), all agents show `isEligibleForRewards = true` from old epoch, no agent running | Treat as not-yet-earned and start next agent to trigger on-chain checkpoint | `epochExpired` check in `refreshRewardsEligibility` (fresh chain data) + separate `isEpochExpired` flag passed to `useAutoRunSignals` where `!isEligibleForRewards \|\| isEpochExpired` is evaluated at the snapshot write |

### Running Instance Evicted

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 7b | Running instance evicted on-chain, past `minimumStakingDuration` | Stop then start the same instance; the start re-stakes it | Eviction watchdog, §3.6 — `isAgentEvicted && isEligibleAfterEviction` from `fetchDeployabilityForAgent`. Usually the middleware gets there first (~5min) and this check finds a healthy instance |
| 7c | Running instance evicted, still inside `minimumStakingDuration` | Forced rotation to the next instance | Eviction watchdog, §3.6 — nothing can re-stake it until the window ends, so holding the slot for the runtime cap is pure idle time |
| 7d | Staking read fails while the running instance is healthy | No action | `isTransient` result is ignored; a flaky RPC must never stop a healthy agent |

### Blocked Agents

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 8 | Low balance | Skip with notification (once) | `notifySkipOnce` + `hasBlocked` |
| 9 | Evicted | Skip with notification | Via deployability |
| 9a | Evicted inside `minimumStakingDuration`, agent with `canRunWhileEvicted` (Omenstrat) | Started last, only when no other agent can start; no skip notification | `isEvictedRunnable` deferral, §3.6 |
| 10 | Region restricted | Skip with notification | Via deployability |
| 11 | No slots | Skip with notification | Via deployability |
| 12 | Under construction | Skip with notification | Via deployability |
| 12a | Empty reward pool (another agent can run) | Deferred, then skipped with notification | `fetchDeployabilityForAgent` returns `EMPTY_REWARD_POOL_REASON` when `availableRewards === 0`; scanner defers the candidate, starts a rewarded one, then notifies the deferred skips. Pool refill re-enables the agent on the next scan (no caching) |
| 12b | Empty reward pool (no other agent can run) | Started anyway in degraded mode, no skip notification | Scanner's fallback loop after the main scan: running an agent that earns nothing beats idling the whole rotation. Deployability is **re-validated** immediately before the degraded start — the deferred check can be ~48min stale if a candidate ahead exhausted its retries |
| 12c | Deferred candidate gains a new blocker before degraded start | Skipped under the *new* reason, not the empty pool | Fallback re-check returns e.g. `Low balance`; that reason is notified instead, so the stale empty-pool explanation is never reported |
| 12d | Deferred candidate attempted but fails to start | `notifyStartFailed` only — no empty-pool skip notification | Attributing both would contradict: the agent tried and failed, it was not passed over. Already-earned deferred candidates are silent too, matching the main loop |

### Loading States (No Skip Notification)

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 13 | Balances loading | Do not notify skip; wait/defer with timeout | `waitForBalancesReady` with hard timeout |
| 14 | Safe data loading | Do not notify skip; wait/defer with timeout | Treated as Loading |
| 15 | Staking/Geo loading | Do not notify skip; wait/defer with timeout | Treated as Loading |
| 16 | Services loading | Do not notify skip; wait/defer with timeout | Treated as Loading |

### Inclusion/Exclusion

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 17 | Decommissioned agent | Hidden from the popover entirely (not shown even as an excluded row); never eligible | `getDecommissionedInstances` filtered from `getEligibleInstances`, whose result `getExcludedInstances` starts from |
| 17a | Archived instance | Hidden from the popover entirely; never eligible. A user's exclusion is kept, so restoring it returns it to the excluded list, otherwise to the end of the rotation | `archivedInstances` filtered from `getEligibleInstances`, whose result `getExcludedInstances` starts from, and from `configExcludedInstances` |
| 18 | User excludes agent | Moves to excluded list | `userExcludedAgents` in store |
| 19 | User re-includes agent | Reappears in included list | Appends with next order index |
| 20 | Order persists after restart | Same included order | Electron store persistence |
| 21 | Empty included list | Fallback to all eligible | `getOrderedIncludedInstances` returns `eligibleInstances` |

### Failure Handling

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 22 | Start fails (transient) | Retry with backoff; on final failure return `INFRA_FAILED`; try remaining scan candidates, then schedule short rescan | `startAgentWithRetries` → `INFRA_FAILED` → scanner continues to next candidates → `SCAN_LOADING_RETRY_SECONDS` rescan if all fail |
| 23 | Stop fails | Bounded retries; reset rewards guard; schedule rescan | `stopAgentWithRecovery` + guard reset + `SCAN_BLOCKED_DELAY_SECONDS` |
| 24 | Disable during stop recovery | Stop recovery runs to completion | `waitForStoppedDeployment` does not check `enabledRef` |
| 25 | Rewards API fails (RPC error) | Log error, pass the agent over, recheck later | Returns `undefined`: unknown, never started on it (§3.8) |
| 26 | Eligibility stuck loading | 60s timeout, then rescan in 30s or advance to next candidate | `waitForEligibilityReady` timeout → scanner continues |

### Infinite Loop Guards

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 27 | Single agent earns (no others) | Keep running, rescan 30min | Pre-check has no alternates → `SCAN_ELIGIBLE_DELAY_SECONDS` |
| 28 | STOPPING race | Treat as transient Loading | `ANOTHER_AGENT_RUNNING` normalized to Loading |
| 29 | Disabled during waits | Exit early | All waits check `enabledRef.current` |
| 30 | Disabled during retries | Stop retrying | `enabledRef.current` checked each iteration |

### Sleep/Wake Recovery

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 31 | Sleep during delay | Detect drift, abort, safety net reschedules | `sleepAwareDelay` returns `false` |
| 32 | Sleep during wait loop | Detect drift via polling delay | `sleepAwareDelay` in poll loops |
| 33 | Stale balances after wake | Refetch before proceeding | `balanceLastUpdatedRef` freshness check |
| 34 | Sleep during retry backoff | Abort retries | `sleepAwareDelay` returns `false` |
| 35 | Resume previously-running agent | Try same agent first, then scan | `startSelectedAgentIfEligible` before `scanAndStartNext` |
| 36 | Resume agent that earned during sleep | Falls through to scan | `getRewardStatus` returns `true` → `false` |

### Stop Timeout Recovery

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 37 | Stop timeout — auto-run recovers | Reset rewards guard + schedule rescan 10min | `lastRewardsEligibilityRef` reset + `scheduleNextScan` |
| 38 | Stop timeout — no immediate re-trigger | Backoff prevents rewards poll from re-triggering immediately | `stopRetryBackoffUntilRef` checked **before** `lastRewardsEligibilityRef` is updated, preventing the guard from being overwritten to `true` during the window |

### Stale Balance Log Dedup

| # | Scenario | Expected | Implementation |
|---|----------|----------|----------------|
| 39 | Balances stale log spam | Log once per staleness window | `didLogStaleRef` resets on balance data change |

---

## 11. Go/No-Go Checklist

### A. Must-Pass (Release Blockers)

1. Enable auto-run with eligible agent → agent starts within timeout.
2. Toggle OFF → running agent stops.
3. Running agent earns rewards → stops → next eligible starts.
4. Loading states never show skip notification.
5. Never runs more than one agent concurrently.
6. Inclusion order and exclusions persist across restart.

### B. Stability (Release Blockers)

7. No infinite waits — all waits have hard timeouts.
8. Start failures retry same agent; do not advance queue on transient errors.
9. Stop failures use bounded recovery; manual disable does not exit stop early.
10. Sleep/wake: no chaotic cycling; stale delays abort; orchestration restarts with fresh state.

### C. UX (Strongly Recommended)

11. Toggle shows loading state during start/stop.
12. Skip notifications only for real blockers (not Loading states).
13. Manual sidebar navigation works while auto-run runs.
14. UI page never switches during a scan cycle (background mode).

**Go** if all A + B pass and no critical UX issues. **No-Go** if any A or B fails.

---

## 12. Known Gaps

- Backend start can hang beyond `waitForRunningAgent` timeout if `startService()` itself hangs (mitigated by `withTimeout` wrapping the call at 15min).
- Rewards eligibility is selection-driven; polling via `setInterval` is a workaround.
- `rotateToNext`: if `currentMeta` is not found (agent removed from config mid-rotation), returns without scheduling rescan. Low probability; rewards poll will re-trigger within 120s.
- **Empty reward pool draining mid-run is not detected.** The empty-pool check is a *start-time* gate in `fetchDeployabilityForAgent`; it is not re-evaluated for the instance that is already running. If a pool drains while its agent is running, the rotation signal can never fire (see "Empty reward pool freezes the rotation signal" in Fixed Bugs) and the `RUNNING_AGENT_MAX_RUNTIME_SECONDS` watchdog (4 hours) is the only escape — once per drain event, not once overall. Closing this would require polling `getStakingContractDetails` for the running instance alongside `REWARDS_POLL_SECONDS`; deferred as the watchdog bounds the damage.

---

## 13. Fixed Bugs

### P0 — Stop timeout causes permanent auto-run deadlock
- **Root cause**: Stop timeout in `rotateToNext` returned without scheduling rescan. `lastRewardsEligibilityRef[agent]` stayed `true`, blocking all future rotation triggers permanently. Root cause of all "stuck agent" reports.
- **Fix**: Reset rewards guard + schedule `SCAN_BLOCKED_DELAY_SECONDS` rescan + `stopRetryBackoffUntilRef` prevents immediate re-trigger loop.

### P0 — Transient start failures rotated queue to wrong agent
- **Root cause**: Scanner treated all failures (including `Failed to fetch`) as blocked and advanced queue, causing permanent rotation to the wrong agent on transient errors.
- **Fix**: Structured `AutoRunStartResult` with `infra_failed` status; scanner marks `hasInfraFailed` and continues to remaining candidates rather than treating transient failures as permanent blockers.

### P1 — `infra_failed` caused infinite single-agent retry loop, other candidates never tried
- **Root cause**: Two compounding bugs: (1) `scanAndStartNext` returned early on `INFRA_FAILED` instead of continuing to try remaining candidates; (2) `startSelectedAgentIfEligible` scheduled a blind 30s rescan of the same failing agent on `INFRA_FAILED` instead of scanning other candidates. In practice: if memeooorr failed due to insufficient staking balance, optimus and trader were never tried even though they might have different staking contracts and sufficient balance. The system retried the same agent every 30s indefinitely.
- **Fix**: (1) `scanAndStartNext` now uses `hasInfraFailed = true` + `continue` on `INFRA_FAILED`, visiting all remaining candidates before scheduling rescan; (2) `startSelectedAgentIfEligible` now calls `await scanAndStartNext(selectedAgentType)` on `INFRA_FAILED` (passing selected as `startFrom` so other agents are tried first), then returns `true` to prevent lifecycle double-invocation.

### P0 — Stop recovery lacked bounded retries
- **Root cause**: Single stop attempt relied on derived running-agent signal; backend hiccups caused instability.
- **Fix**: `stopAgentWithRecovery` with bounded attempts + deployment-status polling + per-request timeouts.

### P1 — Sleep/wake causes chaotic agent cycling
- **Root cause**: `Date.now()` jumps after sleep; all delays expire instantly; stale balance data causes wrong decisions.
- **Fix**: `sleepAwareDelay()` detects drift; `balanceLastUpdatedRef` tracks freshness; safety net in `.finally()` reschedules on interrupted flow.

### P1 — Start retries could stall on repeated "attempt 1" after interruptions
- **Root cause**: backoff sleep interruption could return `aborted` while auto-run was still enabled, so orchestration restarted from scratch and repeatedly logged `start timeout ... (attempt 1)`.
- **Fix**: interrupted retry backoff now returns `infra_failed` when still enabled, forcing a controlled rescan path instead of silent restart.

### P1 — Safety net could over-schedule scans
- **Root cause**: lifecycle safety net scheduled a retry even when scanner had already scheduled one, causing churn after sleep/wake.
- **Fix**: safety net now checks `hasScheduledScan()` before scheduling a fallback timer.

### P2 — Sleep/wake starts wrong agent instead of resuming
- **Root cause**: `wasEnabled=true` path went straight to `scanAndStartNext` without trying the currently selected agent first.
- **Fix**: `startSelectedAgentIfEligible` is called first; this usually resumes the previously-running agent when selection has remained/persisted.

### P1 — `waitForRewardsEligibility` missing `enabledRef` guard
- **Fix**: Added `enabledRef.current` to while condition; exits immediately on disable.

### P1 — `skipNotifiedRef` never cleared
- **Fix**: Reset on disable so notifications fire correctly on re-enable.

### P2 — `rotateToNext` stops agent when disabled mid-rotation
- **Fix**: Added `enabledRef.current` check before `stopAgent()`.

### P2 — `waitForRunningAgent` lacked `enabledRef` guard
- **Fix**: Added `enabledRef.current` to loop condition.

### P3 — Rotation effect race on `isRotatingRef`
- **Fix**: Set `isRotatingRef.current = true` before first await.

### Code — Balances stale log spam
- **Fix**: `didLogStaleRef` deduplicates; resets on balance data change.

### P0 — Stop-timeout deadlock regression (`lastRewardsEligibilityRef` overwritten during backoff)
- **Root cause**: In `checkRewardsAndRotate`, the `lastRewardsEligibilityRef` guard was updated *before* the `stopRetryBackoffUntilRef` check. During the 10-minute backoff window after a stop timeout, the rewards poll would fire, the guard would be overwritten to `true`, and when the backoff later expired `previousEligibility === true` would permanently block all future rotation triggers — a silent regression of the original P0 deadlock.
- **Fix**: Moved the `stopRetryBackoffUntilRef` check to *before* `lastRewardsEligibilityRef.current[currentType] = snapshot`. The guard is only written after confirming the backoff has expired, so it remains `undefined` during the window and allows re-triggering once the backoff clears.

### P1 — `rotateToNext` exception leaves rotation permanently deadlocked
- **Root cause**: The `catch` block in `checkRewardsAndRotate` only logged the error. If an exception was thrown after the guard had already been set to `true`, `previousEligibility === true` would block all future rotation attempts and no recovery rescan was scheduled.
- **Fix**: The catch block now resets `lastRewardsEligibilityRef.current[currentType] = undefined` and calls `scheduleNextScan(SCAN_BLOCKED_DELAY_SECONDS)` so the system self-heals within 10 minutes. Added `scheduleNextScan` to the rotation effect's dependency array.

### P1 — Disable-during-start race: agent starts but is never stopped
- **Root cause**: `setEnabled(false)` calls `stopRunningAgent()` synchronously, but `runningAgentType` (React state) may still be `null` at that moment if the backend-reported running state hasn't been picked up by the polling interval yet. The narrow window: `startService` completes → user calls disable → stop is called with `runningAgentType = null` → polling later reports the agent as running but no further stop is attempted.
- **Fix**: Added a `useEffect` in `AutoRunProvider` that watches `(enabled, runningAgentType, isStopping)`. When auto-run is disabled but an agent appears as running and no stop is already in progress, the effect triggers a stop. `runningAgentType` is now exposed from `useAutoRunController` for this purpose.

### P0 — Watchdog rotation exception leaves rewards guard permanently set, causing deadlock
- **Root cause**: The watchdog catch block logged the error and scheduled a rescan but did **not** reset `lastRewardsEligibilityRef.current[agentType]`. Scenario: agent A runs 1.5h → rewards flip true → `checkRewardsAndRotate` detects true, sets guard to `true`, calls `rotateToNext` → all other agents earned/unknown → returns early keeping A running (guard stays `true`). Subsequent polls see `previousEligibility === true` and bail — correct during this epoch. 1.5 hours later the watchdog fires, `rotateToNext(force: true)` is called, but `refreshRewardsEligibility` (inside `Promise.all`) throws a network error → catch block does not reset guard → `lastRewardsEligibilityRef[A]` remains `true` → all future rewards polls blocked permanently — deadlock.
- **Fix**: Watchdog catch block now resets `lastRewardsEligibilityRef.current[currentType] = undefined`, mirroring the same fix already present in `checkRewardsAndRotate`'s catch block. Added `lastRewardsEligibilityRef` to the watchdog effect's dependency array for consistency.

### P1 — Agents permanently stuck after epoch expires (epoch clock = 0)
- **Root cause**: When the staking epoch expires (`nowInSeconds - tsCheckpoint >= livenessPeriod`) but no `checkpoint()` has been called on-chain, every agent that ran in the previous epoch retains `isEligibleForRewards = true`. Auto-run's scanner skips every candidate (`candidateEligibility === true`) and schedules a 30-min rescan. Since no agent is running to trigger `checkpoint()`, `tsCheckpoint` never advances, `isEligibleForRewards` stays `true` for all, and the system stays stuck indefinitely. The epoch clock UI shows 0 / "Soon".
- **Fix**: Two-layer check using `isEligibleForRewards` and `isEpochExpired` as separate concerns — `isEligibleForRewards` is not mutated (it remains valid business data: the agent did earn in the previous epoch). (1) `refreshRewardsEligibility` in `autoRunHelpers.ts` computes `epochExpired` from the fresh chain response and writes `false` to the snapshot when the epoch has expired, regardless of `isEligibleForRewards`; (2) `useAutoRunController` computes a separate `isEpochExpired: boolean` flag (from `stakingRewardsDetails`) and passes it alongside the raw `isEligibleForRewards` to `useAutoRunSignals`, which applies `isEpochExpired ? false : isEligibleForRewards` at the snapshot write — preventing the RewardProvider's 5s poll from overwriting the corrected snapshot with stale `true`. Both layers evaluate `!isEligibleForRewards || isEpochExpired` to decide whether an agent should run.

### P1 — Scanner switches agent screen during Setup/wallet/staking flows
- **Root cause**: Auto-run scanner calls `updateAgentType()` during candidate evaluation regardless of which page the user is on. When the user was on `PAGES.Setup` (e.g. `SETUP_SCREEN.FundYourAgent` for agents.fun) or any non-Main page (AgentWallet, PearlWallet, AgentStaking, etc.), the scanner silently switched `selectedAgentType`, changing the visible content mid-flow. Reported as "funding page switched to Omenstrat" while setting up agents.fun.
- **Initial fix**: `canSwitchAgentRef` guard — fully removed in the follow-up background-mode fix below.

### P1 — Auto-run scanner switches visible agent page during each scan cycle
- **Root cause**: `scanAndStartNext` called `updateSelectedServiceConfigId(candidate)` for every candidate to make `getSelectedEligibility()` (which reads selection-keyed `selectedStakingContractDetails`) return data for that candidate. This meant the visible agent page switched up to N times per scan cycle (once per included agent). Users saw the sidebar and staking/balance UI jump repeatedly while auto-run was running in the background.
- **Fix**: `fetchDeployabilityForAgent(agentMeta, ctx)` added to `autoRunHelpers.ts`. It calls `agentMeta.agentConfig.serviceApi.getStakingContractDetails()` and `getServiceStakingDetails()` directly — the same endpoints as `StakingContractDetailsProvider` but without requiring a UI selection switch. `scanAndStartNext` now calls `getDeployabilityForAgent(candidateMeta)` per candidate instead of switching selection and waiting. `startAgentWithRetries` pre-start eligibility block removed (scanner verified it). `onAutoRunInstanceStarted` no longer calls `updateSelectedServiceConfigId` after start. Result: the visible page never changes during a scan cycle. Log: `"scan complete: no agent started (loading=..., blocked=..., eligible=..., infraFailed=...)"` — unaffected.

### P1 — `lastRewardsEligibilityRef` not reset on successful rotation → agents blocked in all future epochs
- **Root cause**: In `rotateToNext`, after `stopAgentWithRecovery` succeeds, the comment said "reset rewards guard and stop backoff state" but the code only reset `stopRetryBackoffUntilRef`. `lastRewardsEligibilityRef.current[A]` stayed `true` from the rotation that just completed. When A ran again in any subsequent epoch and earned rewards, `checkRewardsAndRotate` read `previousEligibility === true` (stale from epoch 1) and returned early without rotating — permanently. The 70-min watchdog was the only escape.
- **Fix**: `lastRewardsEligibilityRef.current[currentServiceConfigId] = undefined` added immediately after a successful stop in `rotateToNext`, before the cooldown delay. Mirrors the reset already present on stop failure and in both catch blocks.

### Code — `waitForEligibilityReady` extracted to shared utility
- Identical 60s-timeout polling loop existed in both `useAutoRunScanner` and `useAutoRunStartOperations`. Extracted to `waitForEligibilityReadyHelper` in `utils/autoRunHelpers.ts`; both hooks delegate to it via `useCallback`.

### Code — Magic numbers replaced with named constants
- `SCAN_LOADING_RETRY_SECONDS = 30` replaces hardcoded `scheduleNextScan(30)`.

### Code — Dead code removed
- `if (!stopRunningAgent) return` was unreachable.

### P1 — Empty reward pool freezes the rotation signal (OPE-1875)
- **Root cause**: when a staking contract's `availableRewards` reaches 0, its `checkpoint()` is **believed** to become a no-op, leaving `tsCheckpoint` unadvanced. ⚠️ This link is inferred from observed behaviour and is *not* confirmed against the contract source (which is not in this repo); everything downstream of it below is verified in the frontend code. The fix does not depend on it — an empty pool is worth gating on either way — only this explanation of why the stall is total rather than intermittent does. That makes `isStakingEpochExpired` permanently `true`, and both `refreshRewardsEligibility` (`eligible = epochExpired ? false : epochTargetMet`) and `useAutoRunSignals` then pin the rewards snapshot to `false` forever. Rotation only fires on a `false → true` transition, so it can never trigger. In the legacy regime a second mechanism compounds it: `requiredRequests` is derived from `max(livenessPeriod, secondsSinceCheckpoint)`, which grows without bound against a frozen checkpoint, so `isEligibleForRewards` never turns true either. Auto-run ran the affected agent indefinitely and the 70-min watchdog was the only escape. Note the irony: the earlier epoch-expired fix assumed "start the agent so it triggers a checkpoint" — with a drained pool, running the agent *cannot* trigger one, so that escape hatch became the trap.
- **Fix**: empty pool is now a deployability gate rather than a rewards-signal concern. `fetchDeployabilityForAgent` returns `EMPTY_REWARD_POOL_REASON` when `availableRewards === 0` (checked last, after every other gate), and both the scanner and the `startSelectedAgentIfEligible` fast path consult it before attempting a start. To avoid replacing one stall with another, empty-pool candidates are *deferred* rather than skipped outright: if no rewarded candidate can start, the scanner falls back to running them anyway (degraded mode), so a user whose agents all sit on drained contracts is never left with nothing running. Notifications fire only for the candidates actually passed over.

---

## 14. Utilities

### `sleepAwareDelay(seconds)` — `frontend/utils/delay.ts`
Returns `Promise<boolean>`. `true` = normal completion. `false` = sleep/wake detected (elapsed > expected + 30s). All async delays in auto-run use this.

### `withTimeout(operation, timeoutMs, createTimeoutError)` — `frontend/utils/delay.ts`
Races an operation against a timeout. Used to wrap `startService()` (15min) and `stopDeployment()` (5min) calls so they cannot hang indefinitely. Does not cancel the underlying operation.

### `refreshRewardsEligibility(params)` — `utils/autoRunHelpers.ts`
Fetches staking rewards info from the chain. Throttled per agent (max once per `REWARDS_POLL_SECONDS`). Returns `true` (earned), `false` (not earned), or `undefined` (error/missing data). When the epoch has expired, always returns `false` regardless of `isEligibleForRewards` (stale data guard).

### `isStakingEpochExpired({ livenessPeriod, tsCheckpoint })` — `utils/autoRunHelpers.ts`
Returns `true` when `nowInSeconds - tsCheckpoint >= livenessPeriod` (epoch timer elapsed but `checkpoint()` not yet called). Used in two places: inside `refreshRewardsEligibility` (fresh chain data), and in `useAutoRunController` to compute `isEpochExpired` passed to `useAutoRunSignals`. Does not modify `isEligibleForRewards`.

### `normalizeEligibility(eligibility)` — `utils/autoRunHelpers.ts`
Converts transient states ("Another agent running", stale "Loading: Balances") into consistent signals for the scanner to act on.

### `waitForEligibilityReadyHelper(params)` — `utils/autoRunHelpers.ts`
Shared eligibility-wait implementation. Polls every 2s until eligibility leaves `LOADING` state. Returns `false` on disable, sleep detection, or 60s hard timeout. Used by `useAutoRunScanner` (for `startSelectedAgentIfEligible`) via `useCallback` wrapper.

### `fetchDeployabilityForAgent(agentMeta, ctx)` — `utils/autoRunHelpers.ts`
Checks whether a candidate agent is deployable without switching the UI selection. Mirrors `useDeployability` but fetches staking state directly via `agentMeta.agentConfig.serviceApi` (same pattern as `fetchAgentStakingRewardsInfo`). Called by `scanAndStartNext` for each candidate so the visible page never changes during a scan cycle.

Returns `{ canRun: true }`, `{ canRun: false, isTransient: true }` (transient/loading — short retry), or `{ canRun: false }` (deterministic block). Checks in order: safe readiness, `isPhasedOut`, withdrawal-only mode (§3.10), `isUnderConstruction`, geo restriction, another agent running, retired staking program (§3.10), on-chain slots/staking state (via `getStakingContractDetails` + `getServiceStakingDetails`), initial funding, balance sufficiency, empty reward pool (`availableRewards === 0`, returned with `isEmptyRewardPool: true`). An agent with `canRunWhileEvicted` evicted inside its window returns `{ canRun: false, reason: 'Evicted', isEvictedRunnable: true }` after the balance check and before the empty-pool check, where `useDeployability` lets Start through (§3.6). API errors return `isTransient: true` (scanner uses short retry rather than treating as permanent block). Kept in parity with `useDeployability`, with four exceptions. The first is the evicted-runnable deferral above. The second is the empty-pool check, which is Auto-run only: in `useDeployability` it would block the manual Start button and contradict the Overview-tab banner ("your agent can still run"). The third is a withdrawal-only instance, which Auto-run skips but manual Start runs withdrawal-only (§3.10). The fourth is the retired-program check's place: `useDeployability` checks it right after phased-out, Auto-run after another-agent-running, to spare an RPC read per rejected candidate. So a region-restricted instance on a retired program skips as "Region restricted" here and shows the retired alert on Home.

The scanner branches on the structured `isEmptyRewardPool` flag, never on the `reason` copy — `reason` is user-facing notification text, so editing it must not be able to silently disable degraded mode.

The empty-pool check is deliberately **last**: an `EMPTY_REWARD_POOL_REASON` result therefore guarantees every other gate passed, which is what lets the scanner start such a candidate in degraded mode without re-running the remaining checks. It uses `=== 0` rather than `?? 0 <= 0` so missing/partial contract data fails *open*, matching `hasEnoughServiceSlots` above and the Overview-tab banner.

---

## 15. Log Messages Reference

All auto-run logs are prefixed with `autorun::`.

| Log | Meaning | Severity |
|-----|---------|----------|
| `rotation triggered: X earned rewards` | Rewards transition detected, rotation starting | Normal |
| `stop timeout for X, aborting rotation` | All stop attempts exhausted | Warning |
| `stop held for X, aborting rotation` | Stop skipped while money leaves an agent (§4.1) | Normal |
| `phase=start_request status=held service=X` | Start skipped for the same reason | Normal |
| `reset rewards guard for X, scheduling rescan in Ns` | Recovery from stop timeout | Warning |
| `cycle=… trigger=… keeping X running, no runnable alternate rescan=Ns` | Pre-check found no other agent that can start | Normal |
| `cycle=… trigger=… pass over X: <check>` | X excluded by the pre-check or a rotation's scan, and why | Normal |
| `scan: pass over X: <check>` | Same, for a scan outside a rotation | Normal |
| `cycle=… trigger=… phase=rotate_end status=<ok\|kept\|none> current=X` | Rotation outcome: another agent started / X kept / nothing started | Normal |
| `X: rewards status unknown, passing over` | X not started: its rewards status could not be confirmed | Warning |
| `scan: started stalled X, no other agent could start` | A stall-deferred agent got the slot back | Normal |
| `scan complete: no agent started (loading=, blocked=, eligible=, infraFailed=, unknown=), rescan in Ns` | Full scan found nothing to start | Normal |
| `safety net: flow interrupted before scan, retrying in Ns` | Sleep/wake bail-out recovery | Warning |
| `start timeout for X (attempt N)` | Start attempt timed out waiting for DEPLOYED | Warning |
| `start error for X: ...` | Start threw an exception (e.g., Failed to fetch) | Warning |
| `start failed for X` | All retries exhausted | Error |
| `skip X: reason` | Agent skipped with notification | Normal |
| `skip X: Staking contract reward pool is empty` | Agent passed over — staking contract has no rewards to distribute | Normal |
| `scan: no rewarded candidate startable, falling back to N empty-pool candidate(s)` | Degraded mode entered — every startable candidate has a drained pool | Normal |
| `scan: started X in degraded mode (empty reward pool)` | Agent started despite earning no staking rewards | Normal |
| `scan: X no longer startable in degraded mode (reason)` | Re-validation before a degraded start found a newer blocker | Normal |
| `scan: X infra_failed in degraded mode (...), trying next deferred candidate` | Degraded start failed transiently; moving on | Warning |
| `scan paused on X (degraded mode): <start gates timed out\|held while money leaves an agent>, rescan in Ns` | Degraded start aborted on gate timeout or hold | Warning |
| `balances stale, triggering refetch` | Balance data older than 120s | Normal |
| `balances refetch failed: ...` | Refetch threw an error | Warning |
| `rewards fetch error: X: ...` | RPC error fetching rewards | Warning |
| `eligibility wait timeout` | Eligibility stuck in Loading for 60s | Warning |
| `selection wait timeout: X` | UI selection didn't match in 60s | Warning |
| `balances wait timeout` | Balances not ready after 3min | Warning |
| `stop status check failed for X: ...` | Deployment status poll error | Warning |
| `stop retry for X (N/M) in Ns` | Stop recovery retry | Warning |
| `rotation error: ...` | Uncaught error in rotation effect | Error |

---

## 16. Notes for Future Unit Tests

- Mock `getSelectedEligibility` states (Loading / Low balance / Evicted / Eligible).
- Mock rewards snapshots (`undefined` / `false` / `true`).
- Verify rotation triggers only on `false → true` transition.
- Verify no notifications for Loading reasons.
- Verify no infinite loops (all waits have hard timeouts).
- Verify sleep/wake detection aborts in-flight waits and delays.
- Verify stop timeout resets rewards guard and schedules rescan.
- Verify `infra_failed` does not advance scanner queue.
- Verify concurrent stop calls (disable + rotation) don't crash.
