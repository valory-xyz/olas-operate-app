# Staking & Rewards

## Why staking?

Staking is the mechanism that lets a Pearl agent earn OLAS rewards. When a service is deployed, its NFT is locked into an on-chain staking program. Without staking:

- The agent earns **no OLAS rewards** regardless of how much work it does.
- If all slots in a program are full, an **unstaked agent cannot start** ("No available slots" blocker in `useDeployability`).
- **Inactive agents are evicted** — if a service fails the liveness check (insufficient mech requests or multisig nonce increments), it is removed from the staking program and blocked from restarting until the minimum staking duration has elapsed. An agent with `canRunWhileEvicted` (Omenstrat) is the exception: it can start inside that window, needs no free slot until the last 30 minutes of it, and only redeems (see `autorun.md` §3.6).

One service can be staked in exactly one program at a time. Switching programs requires stopping the agent, migrating, then restarting.

## Overview

The staking system allows users to stake their agent's service NFT in on-chain staking programs and earn OLAS rewards. A service can be staked in exactly one program at a time. Rewards are distributed per epoch (typically 1 day) based on whether the service met a liveness threshold — measured by mech request counts or multisig nonce increments.

The system has four layers:

1. **On-chain contracts** — staking programs deployed on each supported chain, queried via ethers-multicall
2. **Subgraph** — GraphQL API for rewards history and active staking contract detection
3. **Context providers** — React contexts that poll on-chain and subgraph data, manage program selection, and derive reward state
4. **Consumer hooks** — focused accessors for contract details, eligibility, countdowns, streaks, and per-service rewards

```
On-chain contracts (multicall)
  └── StakingContractDetailsProvider (contract state + polling)
        ├── useActiveStakingContractDetails (eligibility + eviction)
        └── useStakingContractDetails (per-program slot/reward checks)

Subgraph (GraphQL)
  └── useRewardsHistory (checkpoints + streak + active contract)
        └── useActiveStakingProgramId (address → program ID)

StakingProgramProvider (program selection)
  └── useStakingProgram (metadata + available programs)
        └── useStakingContracts (ordered program list)

RewardProvider (rewards state)
  ├── useAgentStakingRewardsDetails (eligibility + accrued rewards)
  └── useAvailableRewardsForEpoch (epoch reward pool)

useStakingDetails (streak + epoch lifetime)
useStakingContractCountdown (minimum duration timer)
useStakingRewardsOf (multi-service rewards aggregation)
```

## User journey

### Onboarding

Staking is introduced in two steps during agent onboarding:

**1. Funding requirement display** (`frontend/components/SetupPage/AgentOnboarding/FundingRequirementStep.tsx`)

Shows the user exactly how much OLAS is required before the first deploy. Two line items are distinct:
- **Minimum staking requirement** — OLAS amount to stake (e.g. 20 OLAS for Predict Trader on Gnosis). Read from the selected staking program's `stakingRequirements`.
- **Minimum funding requirements** — native token amounts for the agent EOA and Safe to operate (gas, operational costs). Read from `useInitialFundingRequirements()`.

**2. Staking program selection** (`frontend/components/SelectStakingPage/index.tsx`)

The user picks which staking program to use. The view cycles through these states:

| State | Description |
|-------|-------------|
| `LOADING` | Waiting for services/staking data to load |
| `CONFIGURE` | Recommended (default) program shown; user can continue or change |
| `CONFIGURE_MANUAL` | User backed from list; shows configure view again |
| `LIST_AUTO` | Non-default program active; list shown automatically |
| `LIST_MANUAL` | User clicked "Change Configuration"; full list shown |
| `SWITCHING` | Selection in-flight; list frozen to avoid flicker |

- Default program = `selectedAgentConfig.defaultStakingProgramId` (from `frontend/config/agents.ts`)
- "Change Configuration" button toggles to list view (`LIST_MANUAL`)
- List is ordered by `useStakingContracts`: current program first (shown even if deprecated or retired), other deprecated and retired programs hidden, filtered by `agentsSupported`, then filtered by multisig compatibility (see "Multisig compatibility" below). `currentStakingProgramId` here is the on-chain (subgraph) program falling back to the service-stored `staking_program_id` — it never falls back to the agent-config default, so the "Current" badge can't land on a contract the user never joined (OPE-1841)
- If the agent-config default is not in the compatible list, the page skips the "Recommended configuration" card and shows the list directly (with an info alert when the list is empty). The Back button is hidden in that case so the user can't reach the incompatible recommended card (OPE-1919)
- On selection, `SelectStakingButton` writes the chosen `staking_program_id` to the service config before first deploy
- Select failure toasts: with no service yet it creates one, and a failure shows *"Couldn't download the agent. Check your internet connection, VPN, proxy or antivirus HTTPS scanning, then try again."* for a package download error (`SERVICE_PACKAGE_DOWNLOAD_FAILED`), else *"Couldn't create the agent. Please try again."*. With an existing service, a failed contract update shows *"An error occurred while updating the staking contract."*

### Main page — Staking block

Component: `frontend/components/MainPage/Home/Overview/Staking/Staking.tsx`

Visible in the main page Overview section wherever the agent can stake; for an agent whose staking is optional see [Optional staking (Connect)](#optional-staking-connect). Displays:

- **`EpochClock`** — countdown to epoch end. Color-coded: warning (yellow) when < 12 h remain, danger (red) when < 3 h remain. Derived from `currentEpochLifetime` in `useStakingDetails`.
- **`Streak`** — consecutive epochs with rewards earned, with a flame icon. Uses `optimisticStreak` (adds 1 if `isEligibleForRewards` is true, since the subgraph lags the current epoch).
- **Status alerts** (mutually exclusive, priority order):
  - "Under construction" — `selectedAgentConfig.isUnderConstruction`
  - "Agent evicted" — `isAgentEvicted && !isEligibleForStaking`; includes eviction countdown via `useStakingContractCountdown`
  - "Start agent to join staking" — agent not running and not staked
- **"Manage Staking" button** — navigates to the Agent Staking page (`/agentStaking`)

### Agent Staking page

Component: `frontend/components/AgentStaking/AgentStaking.tsx`

Two tabs:

**Staking Contract tab** (`StakingContractDetails.tsx`)

| Field | Source |
|-------|--------|
| APY | `stakingContractInfo.apy` |
| Rewards per epoch | `stakingContractInfo.rewardsPerWorkPeriod` |
| Required deposit | `stakingContractInfo.minStakingDeposit` (OLAS) |
| Epoch countdown | `currentEpochLifetime` from `useStakingDetails` |
| Stats card | Total rewards earned, current streak |

Contract name and stats are both keyed off `useStakingContracts().currentStakingProgramId` (single source — active/subgraph, then service-stored, never the config default), so the header can't name one contract while the stats show another (OPE-1841).

"Switch Staking Contract" button → opens SelectStakingPage in migrate mode (see Staking Migration below).

**Rewards History tab** (`RewardsHistory.tsx`)

- Checkpoints grouped by month/year with collapsible sections
- Each checkpoint: staking program name, epoch number (hover = duration + tx link), earned amount (green if > 0, gray if 0)
- Monthly totals
- In-progress epoch shown at top with optimistic reward (`optimisticRewardsEarnedForEpoch`)
- Data from GraphQL subgraph, refetched once per day

## Staking migration

When the user clicks "Switch Staking Contract", SelectStakingPage opens in **migrate mode**. In this mode:

- Always shows the full program list (skips the configure view)
- `stakingProgramIdToMigrateTo` is set in `StakingProgramProvider` on selection
- On next agent start, `updateServiceIfNeeded` detects the `updatedStakingProgramId` and patches `staking_program_id` in the service config before starting

Migration requires the agent to be stopped first (or auto-run to rotate away). The new program's slot availability and rewards are checked before the UI allows selection.

## Retired staking programs

`StakingProgramConfig.retired` marks the programs Pearl no longer stakes on or runs agents on: every program with `retired: true` in `frontend/config/stakingPrograms/*.ts`. The middleware keeps the same ids in `RETIRED_STAKING_PROGRAMS` (checked in CI, see "Multisig compatibility") and does the unstaking itself: its funding job unstakes a service on a retired program once its minimum staking period is over. The app never calls an unstake route. `deprecated` keeps its older meaning (hidden, warning alert, can still run).

- **Lists**: `getCompatibleStakingProgramIds` hides retired programs, but still lists the current one first, labelled "Current" and not selectable.
- **On a retired program** (`useIsPolySafeService().isOnRetiredProgram`): the selected program is retired (`isRetiredStakingProgram`; `selectedStakingProgramId` is the on-chain program while staked, else the stored one, else the agent's default), or the service is already in withdrawal-only mode (`isInWithdrawalOnlyMode`). The second case matters once the middleware has unstaked a withdrawal-only service: the subgraph clears `latestStakingContract` on unstake, and the stored id is `no_staking`, so the retired id is gone.
- **Safe state** (`useIsPolySafeService().retiredSafeState`, a `RetiredSafeState` from `utils/stakingProgram.ts`): `withdrawalOnly` for a service already in withdrawal-only mode, or a PolySafe one on a retired program; `canSwitch` for a standard Safe or a live program; `loading` or `error` while the Safe type is loading or unreadable. Only data decides the type: a Retry after a failed read stays `error` until the read succeeds, so it never passes for a standard Safe.
- **Status**: `useRetiredProgramStatus()` gives the alert and the start gate one status from `getRetiredProgramStatus`, plus the two Retry handlers.
- **Alert**: `AgentDisabledAlert` shows `RetiredContractAlert` when on a retired program. It comes after the another-agent-running branch and pre-empts no-slots, eviction, empty-pool and Agent low-balance alerts. `MasterEoaLowBalanceAlert` still renders under it, because the unstake needs gas. The title names the program. For a withdrawal-only service, stored as `no_staking`, it names the retired program `useStartService` saved under `retiredStakingProgramIdByServiceConfigId` (Pearl store) just before the `no_staking` PATCH. It reads "Staking contract is deprecated" only when nothing was saved. `getRetiredProgramStatus` (`utils/stakingProgram.ts`) picks one variant, in this order. It takes the staking details as one value (`stakingDetailsState`: `loading`, `error`, or `loaded` with a `placement` of `inMinimumPeriod` (with the cooldown end), `pastMinimumPeriod` or `outOfContract`), so it can't report a cooldown without them:
  - `withdrawalOnly`: a "Withdraw" button opens the Agent Wallet;
  - `cooldown`, while the loaded details show the agent staked or evicted inside its minimum staking period: the end date in UTC, no button;
  - `safeTypeUnknown` when the Safe type couldn't be read (a "Retry" re-reads it, and shows as loading while it does), or `safeTypeLoading` (title only) while it loads: whether the agent can switch depends on it. The Safe type is resolved before the staking details, so with both unknown its Retry is the one offered;
  - `stakingDetailsUnknown` when the staking details couldn't be read (with a "Retry" that refetches them, loading while it does), or `stakingDetailsLoading` (title only) while they load;
  - `awaitingUnstake`: `UNSTAKING` (Pearl is unstaking the agent; switch once that's done), with no button, while the agent is still in the contract after its period. The middleware's funding job unstakes it on its next retired-contract check (every `RETIRED_STAKING_CHECK_INTERVAL_SECONDS`), retrying a failed unstake on each later check; the alert has no failure state;
  - `switch`: "Switch Staking Contract", once the details show it out of the contract and the Safe type is standard.
- **Start gate**: `useDeployability` maps the same `getRetiredProgramStatus` through `getRetiredProgramReason`: `canRun: false` with that status's alert copy as `reason` (the cooldown copy with its end date, `STAKING_DETAILS_UNKNOWN`, `SAFE_TYPE_UNKNOWN`, `UNSTAKING` or `SWITCH`), `withdrawalOnly` excepted; `safeTypeLoading` and `stakingDetailsLoading` are the `Safe type` and `Staking` loading reasons. It returns `isWithdrawalOnlyStart`, which `useServiceDeployment` passes as the start's `withdrawalOnly`. See [deployability-and-lifecycle.md](deployability-and-lifecycle.md#deployability-decision-tree-usedeployability).
- **Withdrawal-only mode**: starting a withdrawal-only service passes `withdrawalOnly` to `useStartService`, which calls `enableWithdrawalOnlyMode(service, agentType)` after `updateServiceIfNeeded`. That PATCHes `configurations.<home_chain>.staking_program_id: no_staking` (the middleware's `use_staking` is read-only, derived from `staking_program_id`) and `DISABLE_TRADING=true` from the agent's template entry (a USER env var in the Polystrat template). It sends nothing when `isInWithdrawalOnlyMode` says the service already has both, since every PATCH re-downloads the service package. `updateServiceIfNeeded` keeps USER values: its PATCH never sends them, and its PUT replacement keeps the service's own value for every USER variable, so neither path resets `DISABLE_TRADING`. The agent runs unstaked and only redeems. The user sells positions on the Profile tab. The middleware refuses (409) any deploy whose target program is retired.
- **Auto-run**: see [autorun.md](autorun.md#310-retired-staking-program); retired instances are skipped, withdrawal-only ones included.

## AutoRun integration

AutoRun schedules on "done for the epoch": staking eligibility combined with the activity goal. The key function is `refreshRewardsEligibility()` in `frontend/context/AutoRunProvider/utils/autoRunHelpers.ts`.

**`refreshRewardsEligibility(candidate)`** returns whether the agent is done for the epoch:
- Throttled per `serviceConfigId` (minimum 120 s between fetches)
- Calls `fetchAgentStakingRewardsInfo()` to get the current epoch snapshot, and `getAgentPerformance()` for the `activity_goal` block. An agent with `runsOnMinutesPerRun` (Connect) skips the staking read: done is its run window's goal ([Optional staking (Connect)](#optional-staking-connect))
- Done = `isEpochTargetMet` and the current activity goal met, or a current block with `no_markets_left: true` (`deriveIsDoneForEpoch`), with or without `isEpochTargetMet` for an agent with `canReportNoMarketsLeft` (Omenstrat) and only once it is met for any other agent; without a block, `isEpochTargetMet` alone
- Stale epoch detection: if `isStakingEpochExpired()` returns `true` (i.e. `livenessPeriod ≤ now − tsCheckpoint`) and the agent is done, overrides it to `false` so the agent runs and triggers the on-chain checkpoint
- Returns `true` (done), `false` (not done), or `undefined` (data missing, the goal unreadable once `isEpochTargetMet` is true, or the goal unreadable before it while the instance was already done this epoch)

**Scanner logic** (`useAutoRunScanner.ts`):
- `eligibility === true` → agent already done this epoch → skip, wait for next scan slot
- `eligibility === false` → agent not done yet → start the agent
- `eligibility === undefined` → data missing → retry after `SCAN_LOADING_RETRY_SECONDS` (30 s)

**Done-triggered rotation** (`useAutoRunLifecycle.ts`):
- `lastRewardsEligibilityRef` tracks the previous done value per agent
- On transition from `false → true` (done for the epoch), rotation is triggered: stop current agent → 20 s cooldown → `scanAndStartNext`
- Prevents duplicate rotation: `isRotatingRef` blocks overlapping rotation/startup

## Source of truth

- `frontend/config/stakingPrograms/index.ts` — `StakingProgramConfig` type, aggregated `STAKING_PROGRAMS` map
- `frontend/config/stakingPrograms/{gnosis,base,mode,optimism,polygon}.ts` — per-chain program definitions
- `frontend/constants/stakingProgram.ts` — `StakingProgramId` constants by chain
- `frontend/types/Autonolas.ts` — `StakingContractDetails`, `ServiceStakingDetails`, `StakingRewardsInfo`, `StakingState`
- `frontend/context/StakingProgramProvider.tsx` — active/default/selected program state
- `frontend/context/StakingContractDetailsProvider.tsx` — contract details caching + refetch logic
- `frontend/context/RewardProvider.tsx` — rewards state + optimistic calculation
- `frontend/hooks/useStakingProgram.ts` — program metadata (active, default, selected, all available)
- `frontend/hooks/useStakingContracts.ts` — ordered list of available programs (active first, deprecated, retired and multisig-incompatible filtered)
- `frontend/hooks/useIsPolySafeService.ts` — detects whether the service multisig is a PolySafe (fast path via program, else `eth_getCode` hash)
- `frontend/hooks/useStakingContractDetails.ts` — contract state for any program + active contract eligibility
- `frontend/hooks/useStakingContractCountdown.ts` — minimum staking duration countdown timer
- `frontend/hooks/useStakingDetails.ts` — reward streak + current epoch lifetime
- `frontend/hooks/useActiveStakingProgramId.ts` — subgraph-based active program detection
- `frontend/hooks/useStakingRewardsOf.ts` — multi-service rewards aggregation across a chain
- `frontend/hooks/useAgentStakingRewardsDetails.ts` — single-service rewards + eligibility query
- `frontend/hooks/useRewardsHistory.ts` — GraphQL subgraph query + epoch grouping + streak
- `frontend/utils/stakingProgram.ts` — `deriveStakingProgramId()` address normalization, `getCompatibleStakingProgramIds()` list ordering/filtering
- `frontend/utils/stakingRewards.ts` — `fetchAgentStakingRewardsInfo()` shared fetcher

## Contract / schema

### Staking program configuration

Each chain has a map of staking programs keyed by `StakingProgramId`. `StakingProgramConfig` is defined in `frontend/config/stakingPrograms/index.ts`, with per-chain definitions in `frontend/config/stakingPrograms/{gnosis,base,mode,optimism,polygon}.ts`. Programs are aggregated into `STAKING_PROGRAMS` keyed by chain ID.

Example program IDs: `pearl_beta_6` (Gnosis), `meme_base_beta` (Base), `modius_alpha` (Mode), `optimus_alpha_4` (Optimism), `polygon_beta_1` (Polygon).

### On-chain types

All defined in `frontend/types/Autonolas.ts`:

- `StakingContractDetails` — contract-level state (available rewards, max services, staking duration, APY, epoch info)
- `ServiceStakingDetails` — per-service state (staking start time, staking state)
- `StakingState` — enum: `NotStaked` (0), `Staked` (1), `Evicted` (2)
- `StakingRewardsInfo` — detailed rewards + eligibility for a service (Zod-validated). Key fields: `isEligibleForRewards`, `isAwaitingBaseline` (StakingToken v0.4, see below), `accruedServiceStakingRewards`, `tsCheckpoint` (hex → int via Zod transform)

### Subgraph schema

The indexer is queried per service NFT token ID in `frontend/hooks/useRewardsHistory.ts`: graph-node subgraphs on Gnosis, Mode, Optimism and Polygon, an SQD squid on Base. The response is Zod-validated with `ServiceResponseSchema`. Returns `latestStakingContract` (address or null) and `rewardsHistory` with epoch, reward amounts (OLAS in wei), and checkpoint data.

Transformed into `Checkpoint` records (also in `useRewardsHistory.ts`). Key derived fields: `epochStartTimeStamp` (from previous epoch or `blockTimestamp - epochLength`), `reward` (OLAS formatted as ETH, 18 decimals), `earned` (true if `rewardAmount > 0`).

### Service object staking fields

Staking configuration is stored in the service object at `chain_configs[chain].chain_data.user_params`:

```json
{
  "staking_program_id": "polygon_beta_1",
  "use_staking": true,
  "use_mech_marketplace": false
}
```

### Context shapes

- `StakingProgramContext` — defined in `frontend/context/StakingProgramProvider.tsx`. Key fields: `activeStakingProgramId` (subgraph-derived, most authoritative), `defaultStakingProgramId` (from agent config), `selectedStakingProgramId` (resolved with fallback priority).
- `StakingContractDetailsContext` — defined in `frontend/context/StakingContractDetailsProvider.tsx`.
- `RewardContext` — defined in `frontend/context/RewardProvider.tsx`. Key field: `optimisticRewardsEarnedForEpoch` equals `availableRewardsForEpochEth` when eligible, otherwise undefined.

## Runtime behavior

### Program selection (StakingProgramProvider)

`selectedStakingProgramId` is resolved with a three-tier fallback:

1. **Subgraph value** — `activeStakingProgramId` from subgraph's `latestStakingContract`, mapped to a `StakingProgramId` via `serviceApi.getStakingProgramIdByAddress()`. Note: despite the name, this is subgraph-derived, not a direct on-chain query. The legacy on-chain multicall path (`createActiveStakingProgramIdQuery`) is only used by `useStakingRewardsOf` for multi-service scenarios.
2. **Service-stored value** — `chain_configs[homeChain].chain_data.user_params.staking_program_id` (used during migration before on-chain update)
3. **Default fallback** — `selectedAgentConfig.defaultStakingProgramId`

While loading, `selectedStakingProgramId` is null. `defaultStakingProgramId` resets when `selectedAgentConfig` changes.

### Contract details polling (StakingContractDetailsProvider)

Two polling strategies run concurrently:

| Query | Interval | Behavior |
|-------|----------|----------|
| All programs | 30s (dynamic) | Polls until success, then stops refetching for that program |
| Selected program | 5s (dynamic) | Continuous polling; includes `ServiceStakingDetails` if valid token ID |

Both intervals are scaled by `useDynamicRefetchInterval` based on window visibility. The selected program query is disabled when `isPaused` is true. `setIsPaused(true)` halts refetching during operations like unstaking.

The selected program query uses `Promise.allSettled` to merge `StakingContractDetails` and `ServiceStakingDetails` — either can fail without breaking the other.

### Rewards polling (RewardProvider)

Two parallel data streams:

| Query | Source | Interval | Guard |
|-------|--------|----------|-------|
| Staking rewards details | `fetchAgentStakingRewardsInfo()` (multicall) | 5s (dynamic) | online + serviceConfigId + stakingProgram + multisig + valid tokenId |
| Available rewards for epoch | `serviceApi.getAvailableRewardsForEpoch()` | 5s (fixed) | online + serviceConfigId + stakingProgram |

`optimisticRewardsEarnedForEpoch` equals `availableRewardsForEpochEth` when `isEpochTargetMet` is true (see Decoupled-activity regime below), otherwise undefined.

On first staking reward achievement, `firstStakingRewardAchieved` and `firstStakingRewardAgentType` (the agent that earned it) are persisted to the backend-bound store; the onboarding survey reads both.

### Eligibility determination

Eligibility is determined on-chain by checking whether the service exceeded the activity threshold during the current epoch. Two methods exist depending on program configuration:

- **Mech-based** (programs with `mech` contract): counts new mech requests since last checkpoint
- **Nonce-based** (programs without `mech`): counts multisig nonce increments since last checkpoint

The required activity count is derived from: `(effectivePeriod * livenessRatio) / 1e18 + SAFETY_MARGIN`.

### Decoupled-activity regime (new staking contracts)

Newer staking contracts set the on-chain threshold to ~1 (staking unlocks after a single request) and move the *real* per-epoch target off-chain. Such a program carries an `activityTarget` in its config (`StakingProgramConfig.activityTarget`); its presence is what marks the new regime.

- **Signal source:** every agent reader now surfaces `StakingRewardsInfo.activityThisEpoch` — the raw on-chain request count this epoch (`currentCount − checkpointSnapshot`). `deriveIsEpochTargetMet(info, target)` returns `activityThisEpoch >= target` when a target is set, and falls back to the on-chain KPI (`isEligibleForRewards`) when it isn't — so legacy programs behave exactly as before.
- **`isEpochTargetMet`** is the staking side of "agent has done its epoch work". `RewardProvider` exposes it for the selected service; `useAllInstancesRewardStatus` computes it per-service for the sidebar. It drives the streak flame, sidebar dot, the earned notification and the optimistic earned amount. The raw `isEligibleForRewards` is retained only as the documented on-chain KPI.
- **Activity goal (OPE-1801).** Each agent also publishes an `activity_goal` block in `agent_performance.json` (read via `useActivityGoal`). `useEpochWorkStatus` combines it with `isEpochTargetMet` (`deriveIsDoneForEpoch`, `frontend/utils/activityGoal.ts`): the Overview strip shows the current action until rewards are earned, then "earned activity rewards and keeps working toward its daily goal" (purple) until the goal is met, then "reached its daily goal … standby" (green gradient). A current block with `no_markets_left` is done with or without the staking signal; before the goal is reached that is the `no-markets-standby` state, whose row reads "Agent is in standby until the next epoch" with a tooltip. AutoRun rotation uses the same combined signal (see `autorun.md` §3.2). Without a block (older agent builds) the staking signal alone decides, as before. `useNotifyOnActivityGoal` notifies when the running staking agent's goal turns met.
- **Derived on-chain**, so it persists across service stop / app restart. The agent healthcheck is deliberately not consumed — the agent computes the same `completed >= target` from the same on-chain values, so reading it would add nothing and would vanish when the agent stops.
- Phase-1 targets are hardcoded per program (8 for the trader-style agents, 1 for the DeFi agents) and must match each agent's `ACTIVITY_TARGET`.

### StakingToken v0.4 baseline (rebaseline)

StakingToken v0.4 keeps a service's counter snapshot unchanged when a read fails, and re-baselines every service after an empty reward reserve is refilled. While either is unresolved the activity counters prove nothing about the current epoch. A v0.4 program sets `stakingVersion: '0.4'` in its config. Older contracts lack the two functions, so only flagged programs call them.

- **Reads:** `StakedAgentService.readWithBaseline` adds `rebaselinePending()` and `mapServiceIdBaselineMissing(serviceId)` to the same multicall as each agent's eligibility reads. It returns `isAwaitingBaseline` (either flag true).
- **Effect:** while `isAwaitingBaseline`, `isEligibleForRewards` is false, and `deriveIsEpochTargetMet` returns false in both regimes. The UI shows the ordinary "target not met" state; there is no dedicated copy.
- **Failure:** a failed multicall, or baseline reads that are missing or not booleans, throws. The query keeps its previous data and no eligibility is derived; the flags are never assumed false.

### Active contract eligibility (useActiveStakingContractDetails)

Derives several status flags from `selectedStakingContractDetails`:

- `isAgentEvicted` — `serviceStakingState === StakingState.Evicted`
- `isServiceStaked` — `serviceStakingStartTime > 0` and state is `Staked`
- `hasEnoughServiceSlots` — `serviceIds.length < maxNumServices` (null if data missing)
- `hasEnoughRewardsAndSlots` — rewards available AND slots available
- `isServiceStakedForMinimumDuration` — current time minus start time >= minimum duration
- `isEligibleForStaking` — `hasEnoughRewardsAndSlots` is non-nil (not necessarily true) AND (if evicted, minimum duration has passed). This means for non-evicted services, `isEligibleForStaking` can be `true` even when `hasEnoughRewardsAndSlots` is `false` — likely a bug

### Program ordering (useStakingContracts)

`currentStakingProgramId` = subgraph-derived `activeStakingProgramId`, falling back to the service-stored `user_params.staking_program_id`, else `null`. It deliberately does **not** fall back to `defaultStakingProgramId` — the default is not evidence of a stake, and surfacing it as "current" marked contracts the user never joined as "Current" (OPE-1841).

`orderedStakingProgramIds` is built by filtering and sorting available programs:

1. Place the current staking program first — even if deprecated or incompatible, so a user staked in a legacy contract can still see it marked as current
2. Skip remaining deprecated and retired programs
3. Skip programs that don't support the selected agent type
4. Skip programs whose multisig requirement doesn't match the service (see below)
5. Append remaining programs in original order

The pure logic lives in `getCompatibleStakingProgramIds()` (`frontend/utils/stakingProgram.ts`). Returns empty array (and `isStakingContractsLoaded: false`) while `isActiveStakingProgramLoaded` or `isMultisigTypeLoaded` is false.

When staking is optional for the agent on this chain (`hasUnstakedOption`: its default is `no_staking` and `isStakingAvailable` allows the chain), `no_staking` is put first: the Unstaked tile (0 OLAS reward, 0 OLAS deposit). See [Optional staking (Connect)](#optional-staking-connect).

### Optional staking (Connect)

Connect defaults to `no_staking` and may stake only on the chains in `AgentConfig.stakingChains`; `isStakingAvailable(agentConfig, chainId)` replaces direct `hasStaking` reads, and agents without `stakingChains` keep `hasStaking`. `useNotifyOnActivityGoal` goes through `isStakingAvailable` too, and leaves out agents on minutes per run: Connect's goal is its run window, so its "daily goal" notification comes from Auto-Run's hand-over instead. A chain outside `stakingChains` has no staking UI.

- **Setup:** `useCreateConnectService` creates the instance unstaked, then opens `SelectStaking` (instead of funding) on a chain where it can stake. The Configure view shows Unstaked as the *Default configuration*; Continue keeps it unstaked, Change Configuration opens the list. FundYourAgent's Back returns there.
- **Existing instance:** the Overview shows a Staking section with the not-staked card and Manage Staking (to the contract list) while unstaked, and the usual countdown, streak and Manage Staking once staked. It decides from the service's own `staking_program_id` (`isInStakingMode`), not `selectedStakingProgramId`, whose cached subgraph source can outlive an unstake; while that is unknown, neither renders. Picking Unstaked while staked goes through Confirm Switch with `no_staking`, after the minimum staking period (`useCanMigrate`). It needs no OLAS because `ConfirmSwitchSection` renders `ConfirmUnstakeSection` for `no_staking`, which never calls `useShouldAllowStakingContractSwitch`. `SwitchingContractModal` has its own unstaking copy.
- **Eligibility:** `ConnectService` reads the requester activity checker: `getMultisigNonces(safe)[1] - serviceInfo.nonces[1]` against `ceil(max(livenessPeriod, now - tsCheckpoint) * livenessRatio / 1e18)`, with no safety margin, so the one Marketplace request a day the user makes earns the epoch.
- **Eviction:** `canRunWhileEvicted` keeps Start Agent enabled; `EvictedAlert` has a Connect branch.
- **Announcement:** `ConnectStakingAnnouncement` (mounted in `MainPage`) shows "Staking for Connect agents" once per user (`connectStakingAnnouncementSeen`, backend-bound). It waits for `useCanShowAnnouncement`: the main screen is open, the services have loaded, and none of these is open or due: the onboarding survey, Connect's first-run modal, an achievement (`AchievementModal` publishes it through `useAchievementPending`), "Update Available" (`useAutoOpenUpdateModal`, through `useUpdateModalPending`) and "No Internet Connection". "Stake your Connect Agent" opens the contract list of the first non-archived Connect instance in `stakingChains` order, else Connect setup with no chain chosen (`setPreselectedAgentType`, a one-shot that `AgentOnboarding` consumes on mount, so a Back inside Setup still opens empty).
- **Omenstrat full:** Omenstrat's list shows "All new Omenstrat contracts are full. You can stake a Connect agent on Gnosis instead." when no Omenstrat contract still offered to PredictTrader (one with an `activityTarget`, neither deprecated nor retired: `getOmenstratProgramIds`) has a free slot (`useAreOmenstratContractsFull`).

### Multisig compatibility (OPE-1919)

Staking contracts pin `service.multisig.codehash`. The original six Polygon contracts (Polygon Beta I–III, Polystrat I–III) only accept services deployed with a **PolySafe** multisig (`proxyHash() = POLY_SAFE_PROXY_CODEHASH`), while new Pearl versions deploy a standard Safe — so old and new Polystrat services need different contract sets. Polystrat IV/V/VI accepted a standard Safe and are now retired. New standard-Safe services default to Polystrat VII (`defaultStakingProgramId: PolystratVII`; the VII/VIII/IX tiers need 100/1000/10000 OLAS).

- `StakingProgramConfig.requiresPolySafe: true` marks a contract as PolySafe-only. Absent = standard Safe (every other chain). Marking them `deprecated` or `retired` hides them, so PolySafe services have no compatible contract. That is the intent for the retired ones: no live program accepts a PolySafe, so such services go withdrawal-only (see "Retired staking programs").
- `useIsPolySafeService` (`frontend/hooks/useIsPolySafeService.ts`) detects the service's multisig type, in order:
  1. Chain has no `requiresPolySafe` programs → standard Safe, no RPC call
  2. Service is staked on-chain (`activeStakingProgramId`) → the staked program's flag is proof either way (the contract enforces the codehash on stake), no RPC call. The service-stored `staking_program_id` is deliberately **not** used: it is only the user's choice and may predate a failed stake
  3. Service not deployed yet (no `chain_data.multisig`) → standard Safe (the middleware deploys a standard Safe for every new service)
  4. Otherwise `keccak256(eth_getCode(multisig)) === POLY_SAFE_PROXY_CODEHASH` via the provider of the service's `home_chain`, cached for the session (`staleTime`/`gcTime: Infinity`, `retry: 1`). On RPC failure the hook reports `isMultisigTypeError` instead of guessing; `useStakingContracts` then returns an empty list with `isStakingContractsError` and the list page shows an error alert with Retry.
- `scripts/js/check_staking_proxy_hashes.ts` (run in CI next to the service-template check) reads `proxyHash()` from every program on every chain and fails when a flag disagrees with the contract.
- `scripts/js/check_retired_staking_programs.ts` (run in the same CI job) fails when a program is retired on only one of the frontend config and the middleware version pinned in `uv.lock`.
- Neither group can see the other set on any list screen; `useStakingContracts` is the single list source for onboarding and switching.

### Reward streak (useRewardsHistory)

`latestRewardStreak` counts consecutive `earned: true` checkpoints from the most recent epoch backward. Stops at the first non-earned checkpoint.

### Optimistic streak (useStakingDetails)

Adds 1 to the subgraph streak if `isEligibleForRewards` is true (since the subgraph doesn't account for the current in-progress epoch).

`currentEpochLifetime` is calculated as `(tsCheckpoint + ONE_DAY_IN_S) * 1000` (in milliseconds).

### Countdown timer (useStakingContractCountdown)

Updates every 1 second via `useInterval`. Computes time remaining until the minimum staking duration has elapsed:

```
secondsUntilReady = minimumStakingDuration - (now - serviceStakingStartTime)
```

Clamps to 0 when negative. Returns `countdownDisplay` as a formatted string via `formatCountdownDisplay`.

### Multi-service rewards (useStakingRewardsOf)

Aggregates rewards across all services on a given chain:

1. Filters services matching the chain, skipping those whose own `staking_program_id` is `no_staking` (an unstaked Connect)
2. For each service, queries `activeStakingProgramId` via `createActiveStakingProgramIdQuery` (multicall, not subgraph)
3. For each service + program pair, queries rewards via `createStakingRewardsQuery`
4. Sums `accruedServiceStakingRewards` across all successful queries

### Rewards history subgraph (useRewardsHistory)

Fetches all checkpoints for a service from the per-chain indexer:

1. Queries with `serviceId` (NFT token ID as string), using the query for the chain's dialect (see below)
2. Zod-validates the response with `ServiceResponseSchema`
3. Groups checkpoints by `contractAddress`
4. Transforms each into a `Checkpoint` with derived start/end timestamps
5. Sorts all checkpoints by `epochEndTimeStamp` descending
6. Refetches once per day (`ONE_DAY_IN_MS`)
7. Also refetches when `serviceNftTokenId` changes

Epoch start time derivation: for epoch 0 or when the previous checkpoint is missing, uses `blockTimestamp - epochLength`. Otherwise uses the previous checkpoint's `blockTimestamp`.

Indexer dialect: `REWARDS_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN` (`frontend/constants/urls.ts`) maps chain → `graph` or `sqd` (absent = `graph`). Base and Polygon use `sqd`, served at `https://subgraph.autonolas.tech/squid/staking-base/graphql` ([BDMARK-2331](https://linear.app/valory-xyz/issue/BDMARK-2331)) and `https://subgraph.autonolas.tech/squid/staking-polygon/graphql`, respectively. Older Pearl builds still read `https://staking-base.subgraph.autonolas.tech` and `https://staking-polygon.subgraph.autonolas.tech`; to roll back a chain, restore that URL and remove its schema-revision entry. The squid query aliases `serviceById` to `service`, so the Zod schema and everything downstream are shared. Its `orderBy: [blockTimestamp_DESC, id_DESC]` is required: rows can share a `blockTimestamp`, and without `id_DESC` they come back in a different order than graph-node's, which shifts derived epoch start times.

## Failure / guard behavior

- **Offline**: Reward queries (`useAgentStakingRewardsDetails`, `useAvailableRewardsForEpoch`) are disabled when `isOnline` is false. Contract detail queries (`StakingContractDetailsProvider`) do NOT check `isOnline` — they continue polling regardless of online status.
- **Paused**: Selected contract details query respects `isPaused` flag (used during staking operations)
- **Missing staking program**: If `selectedStakingProgramId` is null or doesn't exist in `STAKING_PROGRAMS`, reward queries return null
- **Invalid service token ID**: Queries guarded by `isValidServiceId(serviceNftTokenId)` — disables query if token is nil or <= 0
- **All programs query — stop on success**: Once a program's details are successfully fetched, that individual query stops refetching (`refetchInterval` returns `false` on success)
- **Contract detail merge failure**: `Promise.allSettled` allows contract details and service staking details to fail independently — partial data is still provided
- **Subgraph parse failure**: Logged to console, returns null (empty checkpoints)
- **Countdown guards**: Returns early if `serviceStakingStartTime` or `minimumStakingDuration` is nil
- **Eviction window**: Between eviction and minimum duration expiry, `isEligibleForStaking` is false — the service cannot be unstaked or re-staked during this window
- **Available rewards precedence bug**: `isRewardsAvailable` uses `availableRewards ?? 0 > 0` which due to operator precedence is equivalent to `availableRewards ?? (0 > 0)` — always truthy when `availableRewards` is defined (even if 0)

## Test-relevant notes

- No dedicated middleware API endpoints for staking — all staking data comes from on-chain multicall queries and subgraph GraphQL
- `StakingProgramProvider` is thin (no polling) — test `selectedStakingProgramId` fallback priority with different combinations of active/service/default values
- `StakingContractDetailsProvider` has two query strategies with different refetch behaviors — test the "stop on success" logic for all-programs vs continuous polling for selected program
- `useActiveStakingContractDetails` derives 6 boolean flags — test combinations of staking state, service slots, rewards, and eviction
- `isRewardsAvailable` has an operator precedence issue (`?? 0 > 0`) — test with `availableRewards = 0` to verify behavior
- `useRewardsHistory` epoch start derivation has edge cases: epoch 0, missing previous checkpoint, and normal consecutive epochs
- `latestRewardStreak` counts from most recent backward — test with gaps (earned, not-earned, earned) to verify it stops at first non-earned
- `useStakingContractCountdown` uses `useInterval(fn, 1000)` — mock with `jest.useFakeTimers()` or mock `usehooks-ts`
- `useStakingContracts` ordering depends on `isActiveStakingProgramLoaded` — returns empty array while false
- `useStakingRewardsOf` uses `createActiveStakingProgramIdQuery` (multicall-based) rather than `useActiveStakingProgramId` (subgraph-based) — different code paths for multi-service vs single-service
- `RewardProvider` persists `firstStakingRewardAchieved` to Electron store on first eligibility — mock `useElectronApi`
- `optimisticRewardsEarnedForEpoch` equals `availableRewardsForEpochEth` only when eligible — test both eligible and ineligible paths
- Indexer URL and query dialect are chain-specific via `REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN` and `getRewardsHistorySchemaRevision` — mock `graphql-request`
