import { BigNumber } from 'ethers';
import { isNil } from 'lodash';
import { MutableRefObject } from 'react';

import { isRetiredStakingProgram } from '@/config/stakingPrograms/byChain';
import {
  AgentType,
  EvmChainId,
  RETIRED_STAKING_PROGRAM_COPY,
  StakingProgramId,
} from '@/constants';
import { ServicesService } from '@/service/Services';
import { ActivityGoal, StakingRewardsInfo, StakingState } from '@/types';
import {
  deriveIsActivityGoalMet,
  deriveIsDoneForEpoch,
  deriveIsNoMarketsLeft,
  deriveIsNoMarketsStandby,
  isActivityGoalCurrent,
  parseActivityGoal,
} from '@/utils/activityGoal';
import { sleepAwareDelay } from '@/utils/delay';
import { isInWithdrawalOnlyMode, isValidServiceId } from '@/utils/service';
import {
  getLoadedRetiredProgramStakingDetails,
  getRetiredProgramReason,
  getRetiredProgramStatus,
  hasFreeServiceSlot,
  isNoStakingProgram,
  RetiredProgramStakingDetails,
  RetiredSafeState,
  runsInsideEvictionWindow,
  toRetiredSafeState,
} from '@/utils/stakingProgram';
import {
  deriveIsEpochTargetMet,
  fetchAgentStakingRewardsInfo,
  getStakingProgramActivityTarget,
} from '@/utils/stakingRewards';

import {
  ACTIVITY_GOAL_STALL_SECONDS,
  AGENT_SELECTION_WAIT_TIMEOUT_SECONDS,
  AUTO_RUN_HEALTH_METRIC,
  AutoRunScannerMetric,
  ELIGIBILITY_LOADING_REASON,
  ELIGIBILITY_REASON,
  EMPTY_REWARD_POOL_REASON,
  REWARDS_POLL_SECONDS,
  REWARDS_RETRY_DELAY_SECONDS,
  STALL_CLOCK_MAX_READ_GAP_SECONDS,
} from '../constants';
import { AgentMeta, ObservedGoal, RewardSnapshot, StallClock } from '../types';

/** See `AgentConfig.runsOnMinutesPerRun`. */
export const runsOnMinutesPerRun = (meta: Pick<AgentMeta, 'agentConfig'>) =>
  !!meta.agentConfig.runsOnMinutesPerRun;

/**
 * Returns true when the staking epoch has expired but no on-chain checkpoint
 * has been called yet (i.e. livenessPeriod seconds have elapsed since tsCheckpoint).
 *
 * Used to normalize the epoch-target-met signal to false so auto-run doesn't
 * skip all agents and stall until someone manually triggers the next checkpoint.
 */
export const isStakingEpochExpired = ({
  livenessPeriod,
  tsCheckpoint,
}: Pick<StakingRewardsInfo, 'livenessPeriod' | 'tsCheckpoint'>): boolean => {
  try {
    const livenessPeriodBN = BigNumber.from(livenessPeriod);
    if (livenessPeriodBN.lte(0)) return false;
    const nowInSeconds = Math.floor(Date.now() / 1000);
    // Epoch expired when time elapsed since last checkpoint >= liveness period.
    // Comparison done in BigNumber to avoid toNumber() overflow on large values.
    return livenessPeriodBN.lte(nowInSeconds - tsCheckpoint);
  } catch {
    // Malformed livenessPeriod: fail closed (treat as not expired).
    return false;
  }
};

/** The goal fields of a `RewardSnapshot`, for every writer and `isSnapshotGoal`. */
export const snapshotGoalFields = (
  goal: ActivityGoal | null,
  tsCheckpoint: number,
): Pick<
  RewardSnapshot,
  | 'goalUnit'
  | 'goalTarget'
  | 'goalPeriodStart'
  | 'noMarketsLeft'
  | 'noMarketsStandby'
> => ({
  goalUnit: goal?.unit ?? null,
  goalTarget: goal?.target ?? null,
  goalPeriodStart: goal?.period_start ?? null,
  ...(deriveIsNoMarketsLeft(goal, tsCheckpoint) ? { noMarketsLeft: true } : {}),
  ...(deriveIsNoMarketsStandby(goal, tsCheckpoint)
    ? { noMarketsStandby: true }
    : {}),
});

const isSnapshotGoal = (snapshot: RewardSnapshot, goal: ActivityGoal | null) =>
  snapshot.goalUnit === (goal?.unit ?? null) &&
  snapshot.goalTarget === (goal?.target ?? null) &&
  snapshot.goalPeriodStart === (goal?.period_start ?? null) &&
  // any change in no markets left changes done, with or without the KPI
  !!snapshot.noMarketsLeft ===
    deriveIsNoMarketsLeft(goal, snapshot.tsCheckpoint);

/**
 * A working agent may finish at any time, so a stored `false` goes stale far
 * sooner than a `true`.
 */
export const getUsableRewardStatus = (
  snapshot: RewardSnapshot | undefined,
  current: {
    stakingProgramId: StakingProgramId;
    nowMs: number;
    observedGoal?: ObservedGoal;
    isStalled?: boolean;
  },
): boolean | undefined => {
  if (!snapshot) return undefined;
  if (snapshot.stakingProgramId !== current.stakingProgramId) return undefined;
  if (snapshot.stalled && !current.isStalled) return undefined;
  if (!snapshot.done) {
    const ageMs = current.nowMs - snapshot.readAt;
    return ageMs <= REWARDS_POLL_SECONDS * 1000 ? false : undefined;
  }
  const { observedGoal } = current;
  if (
    observedGoal &&
    observedGoal.observedAt > snapshot.readAt &&
    !isSnapshotGoal(snapshot, observedGoal.goal)
  ) {
    return undefined;
  }
  return isStakingEpochExpired(snapshot) ? undefined : true;
};

type ActivityGoalRead = { ok: true; goal: ActivityGoal | null } | { ok: false };

const readActivityGoal = async (
  serviceConfigId: string,
  logMessage: (message: string) => void,
  onRewardsFetchError?: () => void,
): Promise<ActivityGoalRead> => {
  try {
    const performance = await ServicesService.getAgentPerformance({
      serviceConfigId,
    });
    const goal = parseActivityGoal(performance?.activity_goal, (issues) =>
      logMessage(`activity goal malformed: ${serviceConfigId}: ${issues}`),
    );
    return { ok: true, goal };
  } catch (error) {
    onRewardsFetchError?.();
    logMessage(`activity goal fetch error: ${serviceConfigId}: ${error}`);
    return { ok: false };
  }
};

const formatGoalForLog = (
  read: ActivityGoalRead | undefined,
  periodStartFloor: number,
) => {
  if (!read) return 'goal=unread';
  if (!read.ok) return 'goal=unavailable';
  if (!read.goal) return 'goal=none';
  const { progress, target, is_met, no_markets_left } = read.goal;
  return (
    `goal=${progress}/${target} goalMet=${is_met} ` +
    `goalCurrent=${isActivityGoalCurrent(read.goal, periodStartFloor)}` +
    (no_markets_left ? ' noMarketsLeft=true' : '')
  );
};

/** Only time the agent could have progressed counts toward a stall. */
export const updateStallClock = (
  clocks: Partial<Record<string, StallClock>>,
  serviceConfigId: string,
  {
    isRunning,
    epochTargetMet,
    goal,
    tsCheckpoint,
    nowMs,
  }: {
    isRunning: boolean;
    epochTargetMet: boolean;
    goal: ActivityGoal | null;
    tsCheckpoint: number;
    nowMs: number;
  },
): boolean => {
  if (
    !isRunning ||
    !epochTargetMet ||
    !goal ||
    goal.is_met ||
    !isActivityGoalCurrent(goal, tsCheckpoint)
  ) {
    delete clocks[serviceConfigId];
    return false;
  }
  const clock = clocks[serviceConfigId];
  if (
    !clock ||
    !isStallClockRead(clock, nowMs) ||
    clock.progress !== goal.progress ||
    clock.target !== goal.target ||
    clock.periodStart !== goal.period_start
  ) {
    clocks[serviceConfigId] = {
      since: nowMs,
      readAt: nowMs,
      progress: goal.progress,
      target: goal.target,
      periodStart: goal.period_start,
    };
    return false;
  }
  clock.readAt = nowMs;
  return isStallClockExpired(clock, nowMs);
};

const isStallClockRead = (clock: StallClock, nowMs: number) =>
  nowMs - clock.readAt <= STALL_CLOCK_MAX_READ_GAP_SECONDS * 1000;

export const isStallClockExpired = (
  clock: StallClock | undefined,
  nowMs: number,
) =>
  !!clock &&
  isStallClockRead(clock, nowMs) &&
  nowMs - clock.since >= ACTIVITY_GOAL_STALL_SECONDS * 1000;

/**
 * Format eligibility into a human-readable reason for logs/UI.
 *  * @example
 * - { reason: 'Loading', loadingReason: 'Balances' } → "Loading: Balances"
 * - { reason: 'Low balance' }                         → "Low balance"
 * - {}                                                → "unknown"
 */
export const formatEligibilityReason = (eligibility: {
  reason?: string;
  loadingReason?: string;
}) => {
  if (
    eligibility.reason === ELIGIBILITY_REASON.LOADING &&
    eligibility.loadingReason
  ) {
    return `Loading: ${eligibility.loadingReason}`;
  }
  return eligibility.reason ?? 'unknown';
};

/** Epoch fields for an agent without staking: an epoch that never expires. */
const NO_EPOCH: Pick<RewardSnapshot, 'tsCheckpoint' | 'livenessPeriod'> = {
  tsCheckpoint: 0,
  livenessPeriod: BigNumber.from(0),
};

/**
 * Fetch whether an instance is done for the epoch, throttled per serviceConfigId.
 *
 * "Done" is the same rule for every agent: the staking KPI is met (or the
 * agent has no staking), and its activity goal block is current and met; or
 * a current block reports no market left to try, with or without the KPI. An
 * unreadable goal leaves a staking agent whose KPI is met unknown, and Connect
 * not done. Only the freshness of the block differs:
 * a staking agent's must belong to the current epoch, Connect's must come from
 * the process last asked to start (`ServicesService.getStartRequestedAt`). A Connect
 * instance that is not running is never done, since its next process opens a
 * fresh window.
 *
 * Retries once on transient RPC failure (null response) before reporting
 * unknown. `onRewardsFetchError` fires only on the final failure
 * so the health-summary metric doesn't double-count a single transient blip.
 *
 * When `lastStartedAtRef` and `runningServiceConfigIdRef` are provided and the
 * target is NOT the currently-running agent, a stale on-chain
 * epoch-target-met=true is overridden to `false` if the service has not
 * been started locally since the last on-chain checkpoint. This addresses the
 * deadlock where an idle alternate keeps reporting `true` indefinitely because
 * its nonce delta from a prior active run persists on-chain. The running agent
 * is excluded from this override because its signal is what triggers rotation.
 *
 * Trade-off: `lastStartedAtRef` is ephemeral per Pearl session (plain useRef,
 * not persisted). After a Pearl restart every alternate has `lastStartedAt = 0`
 * so even a genuinely-earned alternate gets overridden to `false` on the first
 * poll after restart. The scanner may then try to start an already-earned
 * agent — which is a no-op on-chain (one wasted start cycle, no data loss).
 * This is intentional: Pearl cannot distinguish "genuinely earned this epoch"
 * from "stale nonce delta from a prior run" without cross-session history.
 *
 * @returns
 * - true      – agent is done for the current epoch (or Connect met its goal)
 * - false     – agent still has work to do
 * - undefined  – unknown: instance not found in configuredAgents, missing
 *               required staking data (multisig / serviceNftTokenId /
 *               stakingProgramId), the read failed on both attempts, a
 *               sleep/wake event was detected between retries, the staking KPI
 *               is met but the activity goal could not be read, or a throttled
 *               call found no usable snapshot
 */
export const refreshRewardsEligibility = async ({
  serviceConfigId,
  configuredAgents,
  lastRewardsFetchRef,
  lastStartedAtRef,
  runningServiceConfigIdRef,
  stallClockRef,
  getRewardSnapshot,
  setRewardSnapshot,
  getObservedGoal,
  logMessage,
  onRewardsFetchError,
}: {
  serviceConfigId: string;
  configuredAgents: AgentMeta[];
  lastRewardsFetchRef: MutableRefObject<Partial<Record<string, number>>>;
  lastStartedAtRef?: MutableRefObject<Partial<Record<string, number>>>;
  runningServiceConfigIdRef?: MutableRefObject<string | null>;
  stallClockRef: MutableRefObject<Partial<Record<string, StallClock>>>;
  getRewardSnapshot: (serviceConfigId: string) => RewardSnapshot | undefined;
  setRewardSnapshot: (
    serviceConfigId: string,
    snapshot: RewardSnapshot,
  ) => void;
  getObservedGoal: (serviceConfigId: string) => ObservedGoal | undefined;
  logMessage: (message: string) => void;
  onRewardsFetchError?: () => void;
}): Promise<boolean | undefined> => {
  const meta = configuredAgents.find(
    (agent) => agent.serviceConfigId === serviceConfigId,
  );
  const isRunning = runningServiceConfigIdRef?.current === serviceConfigId;
  const store = (
    stakingProgramId: StakingProgramId,
    done: boolean,
    epoch: Pick<RewardSnapshot, 'tsCheckpoint' | 'livenessPeriod'>,
    goal: ActivityGoal | null = null,
    stalled = false,
  ) => {
    setRewardSnapshot(serviceConfigId, {
      done,
      readAt: Date.now(),
      stakingProgramId,
      ...epoch,
      ...snapshotGoalFields(goal, epoch.tsCheckpoint),
      ...(stalled ? { stalled: true } : {}),
    });
    return done;
  };

  // An agent on minutes per run that is not running is never done: no fetch
  // needed, so it bypasses the throttle and the scanner never waits on its
  // snapshot.
  if (meta && runsOnMinutesPerRun(meta) && !isRunning) {
    return store(meta.stakingProgramId, false, NO_EPOCH);
  }

  const now = Date.now();
  const lastFetch = lastRewardsFetchRef.current[serviceConfigId] ?? 0;
  const snapshot = getRewardSnapshot(serviceConfigId);
  const stillStalled =
    isRunning &&
    isStallClockExpired(stallClockRef.current[serviceConfigId], now);
  // A stall ends a turn, not the epoch's work. Once stopped (or the clock
  // reset), re-read even inside the throttle so the fallback can restart it.
  if (
    now - lastFetch < REWARDS_POLL_SECONDS * 1000 &&
    !(snapshot?.stalled && !stillStalled)
  ) {
    if (!meta) return;
    return getUsableRewardStatus(snapshot, {
      stakingProgramId: meta.stakingProgramId,
      nowMs: now,
      observedGoal: getObservedGoal(serviceConfigId),
      isStalled: stillStalled,
    });
  }

  lastRewardsFetchRef.current[serviceConfigId] = now;
  if (!meta) return;

  if (runsOnMinutesPerRun(meta)) {
    const read = await readActivityGoal(
      serviceConfigId,
      logMessage,
      onRewardsFetchError,
    );
    if (!read.ok) {
      return store(meta.stakingProgramId, false, NO_EPOCH);
    }
    // The previous process's block, which may still say `is_met`, stays on
    // disk until the new process rewrites it at boot. The new process starts
    // only after the start request, so its `period_start` is never earlier.
    const periodStartFloor = Math.floor(
      (ServicesService.getStartRequestedAt(serviceConfigId) ?? 0) / 1000,
    );
    const doneForRun =
      deriveIsActivityGoalMet(read.goal, periodStartFloor) ?? false;
    logMessage(
      `${serviceConfigId}: minutes per run (${meta.stakingProgramId}), ` +
        `${formatGoalForLog(read, periodStartFloor)} → done=${doneForRun}`,
    );
    return store(meta.stakingProgramId, doneForRun, NO_EPOCH, read.goal);
  }

  if (
    !meta.multisig ||
    !isValidServiceId(meta.serviceNftTokenId) ||
    !meta.stakingProgramId
  ) {
    return;
  }

  // Retry once on transient failure. `fetchAgentStakingRewardsInfo` throws on
  // RPC errors and returns null when data is missing; both warrant a retry.
  // Metric + log fire only on the final failure so a single transient blip
  // doesn't double-count.
  let response: StakingRewardsInfo | null = null;
  let lastError: unknown;
  try {
    response = await fetchAgentStakingRewardsInfo({
      chainId: meta.chainId,
      multisig: meta.multisig,
      serviceNftTokenId: meta.serviceNftTokenId,
      stakingProgramId: meta.stakingProgramId,
      agentConfig: meta.agentConfig,
    });
  } catch (error) {
    lastError = error;
  }
  if (!response) {
    const waitOk = await sleepAwareDelay(REWARDS_RETRY_DELAY_SECONDS);
    // `sleepAwareDelay` returns false only on sleep/wake drift — not on
    // AutoRun being disabled. Bail so the retry doesn't run against a
    // potentially-stale view of on-chain state after a suspend/resume.
    if (!waitOk) return;
    try {
      response = await fetchAgentStakingRewardsInfo({
        chainId: meta.chainId,
        multisig: meta.multisig,
        serviceNftTokenId: meta.serviceNftTokenId,
        stakingProgramId: meta.stakingProgramId,
        agentConfig: meta.agentConfig,
      });
      // Success on retry — clear the prior error so we don't log it.
      lastError = undefined;
    } catch (error) {
      lastError = error;
    }
  }
  if (!response) {
    if (lastError !== undefined) {
      onRewardsFetchError?.();
      logMessage(`rewards fetch error: ${serviceConfigId}: ${lastError}`);
    }
    return;
  }

  // Regime-aware "epoch work done": decoupled programs compare on-chain activity
  // to the off-chain target; legacy programs use the on-chain staking KPI. This
  // is the rotation signal — NOT the raw staking KPI (which clears at ~1 request
  // on the new contracts and would otherwise rotate the agent almost instantly).
  const activityTarget = getStakingProgramActivityTarget(
    meta.chainId,
    meta.stakingProgramId,
  );
  const epochTargetMet = deriveIsEpochTargetMet(response, activityTarget);

  const epochExpired = isStakingEpochExpired(response);

  // The goal is read once the staking KPI is met, and before it only for an
  // agent that can report no markets left, which decides done without the KPI.
  // Once the KPI is met, an unreadable report leaves "done" unknown: a failure
  // must neither override a met goal nor fake a false → true rotation. Before
  // it, a failed read leaves the agent working, unless it was already done in
  // this epoch, which only no markets left can make it; then that verdict is
  // kept.
  const readsGoalBeforeKpi = !!meta.agentConfig.canReportNoMarketsLeft;
  const goalRead =
    epochTargetMet || readsGoalBeforeKpi
      ? await readActivityGoal(serviceConfigId, logMessage, onRewardsFetchError)
      : undefined;
  let isStalled = false;
  if (epochTargetMet && goalRead?.ok) {
    isStalled = updateStallClock(stallClockRef.current, serviceConfigId, {
      isRunning,
      epochTargetMet,
      goal: goalRead.goal,
      tsCheckpoint: response.tsCheckpoint,
      nowMs: Date.now(),
    });
  } else if (!epochTargetMet) {
    // Time before the staking KPI is met never counts toward a stall.
    delete stallClockRef.current[serviceConfigId];
  }
  const wasDoneThisEpoch =
    !!snapshot?.done && snapshot.tsCheckpoint === response.tsCheckpoint;
  let doneForEpoch: boolean | undefined =
    epochTargetMet || (readsGoalBeforeKpi && wasDoneThisEpoch)
      ? undefined
      : false;
  if (goalRead?.ok) {
    doneForEpoch = deriveIsDoneForEpoch(
      epochTargetMet,
      goalRead.goal,
      response.tsCheckpoint,
      isStalled,
    );
  }

  // Decision inputs — one line per evaluation (throttled to REWARDS_POLL_SECONDS),
  // so a Pearl log explains exactly why an agent did/didn't rotate, and lets us
  // cross-check the FE's on-chain count against the agent's own activity logs.
  logMessage(
    `${serviceConfigId}: activityThisEpoch=${response.activityThisEpoch} ` +
      `target=${activityTarget ?? 'on-chain-KPI'} ` +
      `stakingKpi=${response.isEligibleForRewards} ` +
      `epochExpired=${epochExpired} epochTargetMet=${epochTargetMet} ` +
      `${formatGoalForLog(goalRead, response.tsCheckpoint)} → done=${doneForEpoch}` +
      (isStalled ? ' stalled=true' : ''),
  );

  if (epochExpired && doneForEpoch) {
    logMessage(
      `${serviceConfigId}: epoch expired, stale epoch-target-met=true overridden to false so agent runs and triggers on-chain checkpoint`,
    );
  }
  // done=true → agent already did its epoch work → auto-run SKIPS it.
  // done=false → agent hasn't finished yet → auto-run STARTS it.
  // Epoch expired but checkpoint not yet called: true is stale, override to false so
  // auto-run starts the agent and triggers the on-chain checkpoint for the new epoch.
  let eligible = epochExpired ? false : doneForEpoch;

  // Stale-true override: when an idle alternate reports `true` but has not run
  // locally since the staking pool's last checkpoint, its `true` is residue
  // from a prior active run — not a current-epoch earn. Override to `false` so
  // rotation can proceed. Skipped for the currently-running agent because its
  // signal is what triggers rotation (`false → true` transition).
  if (
    eligible === true &&
    lastStartedAtRef &&
    runningServiceConfigIdRef &&
    runningServiceConfigIdRef.current !== serviceConfigId
  ) {
    const lastStartedAt = lastStartedAtRef.current[serviceConfigId] ?? 0;
    const tsCheckpointMs = (response.tsCheckpoint ?? 0) * 1000;
    if (lastStartedAt < tsCheckpointMs) {
      logMessage(
        `${serviceConfigId}: stale epoch-target-met=true — last local start predates epoch checkpoint, overriding to false`,
      );
      eligible = false;
    }
  }

  if (eligible === undefined) return;
  return store(
    meta.stakingProgramId,
    eligible,
    {
      tsCheckpoint: response.tsCheckpoint,
      livenessPeriod: response.livenessPeriod,
    },
    goalRead?.ok ? goalRead.goal : null,
    isStalled && eligible,
  );
};

/**
 * Normalize deployability output into auto-run behavior.
 *
 * Key policies:
 * - `Another agent running` is treated as transient loading so the scanner
 *   retries rather than blocking.
 * - Stale `Loading: Balances` is promoted to runnable when global balances are
 *   already ready, avoiding a false block during the brief re-render window.
 *
 * @example
 * normalizeEligibility({ canRun: false, reason: 'Loading', loadingReason: 'Balances' }, () => ({ ready: true, loading: false }))
 * // => { canRun: true }
 */
export const normalizeEligibility = (
  eligibility: { canRun: boolean; reason?: string; loadingReason?: string },
  getBalancesStatus: () => { ready: boolean; loading: boolean },
): { canRun: boolean; reason?: string; loadingReason?: string } => {
  if (eligibility.reason === ELIGIBILITY_REASON.ANOTHER_AGENT_RUNNING) {
    return {
      canRun: false,
      reason: ELIGIBILITY_REASON.LOADING,
      loadingReason: ELIGIBILITY_REASON.ANOTHER_AGENT_RUNNING,
    };
  }
  if (!isOnlyLoadingReason(eligibility, ELIGIBILITY_LOADING_REASON.BALANCES)) {
    return eligibility;
  }
  const balances = getBalancesStatus();
  if (balances.ready && !balances.loading) {
    return { canRun: true };
  }
  return eligibility;
};

/**
 * Check if the only reason for ineligibility is a specific loading reason.
 * Useful for conditionally showing loading states in the UI.
 */
export const isOnlyLoadingReason = (
  eligibility: { reason?: string; loadingReason?: string },
  reason: string,
) => {
  if (eligibility.reason !== ELIGIBILITY_REASON.LOADING) return false;

  const reasons = eligibility.loadingReason
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return !!reasons && reasons.length === 1 && reasons[0] === reason;
};

const ELIGIBILITY_WAIT_TIMEOUT_MS = AGENT_SELECTION_WAIT_TIMEOUT_SECONDS * 1000;

type Eligibility = { canRun: boolean; reason?: string; loadingReason?: string };

export type FetchDeployabilityContext = {
  runningServiceConfigId: string | null;
  canCreateSafeForChain: (chainId: EvmChainId) => {
    ok: boolean;
    reason?: string;
    isLoading?: boolean;
  };
  allowStartAgentByServiceConfigId: (serviceConfigId: string) => boolean;
  hasBalancesForServiceConfigId: (serviceConfigId: string) => boolean;
  isInstanceInitiallyFunded: (
    serviceConfigId: string,
    agentType: AgentType,
  ) => boolean;
  isGeoRestrictedForAgent: (agentType: AgentType) => boolean;
  /** The instance's Safe type, from `fetchIsPolySafeService`. Rejects when unreadable. */
  isPolySafeService: (agentMeta: AgentMeta) => Promise<boolean>;
  logMessage: (message: string) => void;
  /**
   * Skip the "Another agent running" gate, to ask whether an agent could take
   * over from the running one (Connect hand-over) before stopping it.
   */
  ignoreRunningAgent?: boolean;
};

export type DeployabilityCheckResult = {
  canRun: boolean;
  reason?: string;
  /** true → transient/loading; scanner uses short-retry delay instead of long block. */
  isTransient?: boolean;
  /**
   * true → the only thing blocking this agent is a drained staking reward pool.
   *
   * A structured discriminant rather than a `reason` string comparison: `reason`
   * is user-facing notification copy, and the scanner branches on this to decide
   * degraded-mode participation. Editing the copy must not be able to silently
   * disable degraded mode.
   */
  isEmptyRewardPool?: boolean;
  /**
   * true → the service is evicted on-chain in its current staking program.
   *
   * Surfaced alongside `isEligibleAfterEviction` rather than folded into
   * `canRun`, for the same reason as `isEmptyRewardPool`: the running-instance
   * watchdog has to tell an eviction it can recover (stop + start re-stakes it)
   * from one it cannot (rotate away), and `canRun` collapses both into `true`
   * and `false` respectively for reasons that are correct for a *start*
   * decision and wrong for a running one.
   */
  isAgentEvicted?: boolean;
  /** true → the eviction can be cleared by re-staking, i.e. past `minimumStakingDuration`. */
  isEligibleAfterEviction?: boolean;
  /**
   * true → the only thing blocking this agent is an eviction it cannot clear
   * yet, and its config lets it run evicted (see the scanner's fallbacks).
   */
  isEvictedRunnable?: boolean;
};

/**
 * Checks whether an agent instance is deployable without switching the UI
 * selection. Mirrors the logic in `useDeployability` but fetches staking state
 * directly via `serviceApi` — the same pattern used by `fetchAgentStakingRewardsInfo`.
 *
 * Enables `scanAndStartNext` to evaluate all candidates without touching the
 * React selection context, so the visible agent page never changes during a scan.
 *
 * @returns
 * - `{ canRun: true }` — agent is deployable
 * - `{ canRun: false, isTransient: true }` — transient/loading; retry shortly
 * - `{ canRun: false, isTransient: false/undefined }` — deterministic block
 */
export const fetchDeployabilityForAgent = async (
  agentMeta: AgentMeta,
  ctx: FetchDeployabilityContext,
): Promise<DeployabilityCheckResult> => {
  // The eviction facts are read in step 4 but are useful to a caller whatever
  // later gate ends up deciding `canRun`, so they are collected here and merged
  // into whichever result the checks return.
  const evictionFacts: EvictionFacts = {};
  const result = await runDeployabilityChecks(agentMeta, ctx, evictionFacts);
  return { ...evictionFacts, ...result };
};

type EvictionFacts = Pick<
  DeployabilityCheckResult,
  'isAgentEvicted' | 'isEligibleAfterEviction'
>;

/** The on-chain program while staked, else the stored one; rejects when the on-chain read fails. */
const getCurrentStakingProgramId = async (
  agentMeta: AgentMeta,
): Promise<StakingProgramId> => {
  if (
    !isValidServiceId(agentMeta.serviceNftTokenId) ||
    isNoStakingProgram(agentMeta.stakingProgramId)
  ) {
    return agentMeta.stakingProgramId;
  }
  const onChainProgramId =
    await agentMeta.agentConfig.serviceApi.getCurrentStakingProgramByServiceIdOrThrow(
      agentMeta.serviceNftTokenId,
      agentMeta.chainId,
    );
  return onChainProgramId ?? agentMeta.stakingProgramId;
};

/** One read of a service's place in a staking program, for the retired check and step 4. */
const readServiceStakingFacts = async (
  agentMeta: AgentMeta,
  serviceNftTokenId: number,
  stakingProgramId: StakingProgramId,
) => {
  const { serviceApi } = agentMeta.agentConfig;
  const [contractDetails, stakingDetails] = await Promise.all([
    serviceApi.getStakingContractDetails(stakingProgramId, agentMeta.chainId),
    serviceApi.getServiceStakingDetails(
      serviceNftTokenId,
      stakingProgramId,
      agentMeta.chainId,
    ),
  ]);
  const { serviceStakingState, serviceStakingStartTime } = stakingDetails;
  const minimumStakingDuration = contractDetails?.minimumStakingDuration;
  const evictionExpiresAt =
    isNil(serviceStakingStartTime) || isNil(minimumStakingDuration)
      ? undefined
      : serviceStakingStartTime + minimumStakingDuration;
  return {
    contractDetails,
    isAgentEvicted: serviceStakingState === StakingState.Evicted,
    isServiceStaked:
      !!serviceStakingStartTime && serviceStakingState === StakingState.Staked,
    isServiceStakedForMinimumDuration:
      !isNil(evictionExpiresAt) &&
      Math.round(Date.now() / 1000) >= evictionExpiresAt,
    evictionExpiresAt: evictionExpiresAt ?? 0,
  };
};

/** The instance's place in its retired program; rejects on missing contract details, as the provider does. */
const readRetiredProgramStakingDetails = async (
  agentMeta: AgentMeta,
  stakingProgramId: StakingProgramId,
): Promise<{
  stakingDetails: RetiredProgramStakingDetails;
  isAgentEvicted: boolean;
}> => {
  if (!isValidServiceId(agentMeta.serviceNftTokenId)) {
    return {
      stakingDetails: { state: 'loaded', placement: 'outOfContract' },
      isAgentEvicted: false,
    };
  }
  const facts = await readServiceStakingFacts(
    agentMeta,
    agentMeta.serviceNftTokenId,
    stakingProgramId,
  );
  if (!facts.contractDetails) {
    throw new Error(
      `getStakingContractDetails returned undefined for program ${stakingProgramId}`,
    );
  }
  return {
    stakingDetails: getLoadedRetiredProgramStakingDetails({
      isServiceInContract: facts.isAgentEvicted || facts.isServiceStaked,
      isServiceStakedForMinimumDuration:
        facts.isServiceStakedForMinimumDuration,
      cooldownEndsAt: facts.evictionExpiresAt,
    }),
    isAgentEvicted: facts.isAgentEvicted,
  };
};

/** The retired-contract alert's copy for this instance, as the skip reason. */
const getRetiredProgramSkip = async (
  agentMeta: AgentMeta,
  ctx: FetchDeployabilityContext,
  stakingProgramId: StakingProgramId,
  evictionFacts: EvictionFacts,
): Promise<DeployabilityCheckResult> => {
  let safeState: RetiredSafeState;
  try {
    const isPolySafeService = await ctx.isPolySafeService(agentMeta);
    safeState = toRetiredSafeState(isPolySafeService ? 'polySafe' : 'standard');
  } catch (error) {
    // The read's own log is renderer-only; this one reaches the saved logs.
    ctx.logMessage(
      `fetchDeployabilityForAgent: Safe type read failed for ${agentMeta.serviceConfigId} (multisig ${agentMeta.multisig} on chain ${agentMeta.chainId}): ${error}`,
    );
    safeState = 'error';
  }
  // Read even for a PolySafe: its copy ignores the details, but the watchdog needs the eviction.
  let stakingDetails: RetiredProgramStakingDetails;
  try {
    const read = await readRetiredProgramStakingDetails(
      agentMeta,
      stakingProgramId,
    );
    stakingDetails = read.stakingDetails;
    evictionFacts.isAgentEvicted = read.isAgentEvicted;
    // Start is blocked on a retired program, so the watchdog rotates it rather than restarting it.
    if (read.isAgentEvicted) evictionFacts.isEligibleAfterEviction = false;
  } catch (error) {
    ctx.logMessage(
      `fetchDeployabilityForAgent: retired-program staking details read failed for ${agentMeta.serviceConfigId}: ${error}`,
    );
    stakingDetails = { state: 'error' };
  }
  const status = getRetiredProgramStatus({ safeState, stakingDetails });
  return {
    canRun: false,
    reason:
      getRetiredProgramReason(status) ?? RETIRED_STAKING_PROGRAM_COPY.SWITCH,
    // Both unknowns clear once the read works.
    ...((status.kind === 'safeTypeUnknown' ||
      status.kind === 'stakingDetailsUnknown') && { isTransient: true }),
  };
};

const runDeployabilityChecks = async (
  agentMeta: AgentMeta,
  ctx: FetchDeployabilityContext,
  evictionFacts: EvictionFacts,
): Promise<DeployabilityCheckResult> => {
  // 1. Safe readiness (derived from cached wallet data — no API call).
  const safeEligibility = ctx.canCreateSafeForChain(agentMeta.chainId);
  if (safeEligibility.isLoading) {
    return {
      canRun: false,
      reason: safeEligibility.reason ?? 'Safe loading',
      isTransient: true,
    };
  }
  if (!safeEligibility.ok) {
    return {
      canRun: false,
      reason: safeEligibility.reason ?? 'Safe not ready',
    };
  }

  // 2. Static agent-config flags (no API needed).
  if (agentMeta.agentConfig.isPhasedOut) {
    return { canRun: false, reason: 'Phased out' };
  }

  // Withdrawal-only instances run only when the user starts them.
  if (isInWithdrawalOnlyMode(agentMeta.service)) {
    return {
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.WITHDRAWAL_ONLY,
    };
  }

  if (agentMeta.agentConfig.isUnderConstruction) {
    return { canRun: false, reason: 'Under construction' };
  }

  if (
    agentMeta.agentConfig.isGeoLocationRestricted &&
    ctx.isGeoRestrictedForAgent(agentMeta.agentType)
  ) {
    return { canRun: false, reason: 'Region restricted' };
  }

  // 3. Another agent already running (transient — rotation handles this).
  if (
    !ctx.ignoreRunningAgent &&
    ctx.runningServiceConfigId !== null &&
    ctx.runningServiceConfigId !== agentMeta.serviceConfigId
  ) {
    return {
      canRun: false,
      reason: 'Another agent running',
      isTransient: true,
    };
  }

  // A service whose current (on-chain, else stored) program is retired skips before the staking reads below.
  let currentStakingProgramId: StakingProgramId;
  try {
    currentStakingProgramId = await getCurrentStakingProgramId(agentMeta);
  } catch (error) {
    ctx.logMessage(
      `fetchDeployabilityForAgent: current staking program read failed for ${agentMeta.serviceConfigId}: ${error}`,
    );
    return {
      canRun: false,
      reason: 'Staking data unavailable',
      isTransient: true,
    };
  }
  if (isRetiredStakingProgram(agentMeta.chainId, currentStakingProgramId)) {
    return getRetiredProgramSkip(
      agentMeta,
      ctx,
      currentStakingProgramId,
      evictionFacts,
    );
  }

  // Reward-pool balance of the staking contract, read in step 4 but evaluated
  // last (step 7). Deferring it means an `EMPTY_REWARD_POOL_REASON` result
  // guarantees every other gate passed — which is what lets the scanner start
  // such an agent in degraded mode without re-running the remaining checks.
  let availableRewards: number | undefined;
  // An agent that can run evicted is still held to the setup and balance gates.
  let isEvictedRunnable = false;

  // 4. On-chain staking state via direct API calls (same endpoints as
  //    StakingContractDetailsProvider, but for any service, not just selected).
  //    Skip if the service hasn't been deployed yet (no NFT token ID or staking
  //    program), has no staking contract at all (`no_staking`), or runs on
  //    minutes per run, which no staking state stops.
  if (
    isValidServiceId(agentMeta.serviceNftTokenId) &&
    agentMeta.stakingProgramId &&
    !isNoStakingProgram(agentMeta.stakingProgramId) &&
    !runsOnMinutesPerRun(agentMeta)
  ) {
    try {
      const {
        contractDetails,
        isAgentEvicted,
        isServiceStaked,
        isServiceStakedForMinimumDuration: isEligibleAfterEviction,
        evictionExpiresAt,
      } = await readServiceStakingFacts(
        agentMeta,
        agentMeta.serviceNftTokenId,
        agentMeta.stakingProgramId,
      );

      const { availableRewards: contractAvailableRewards } =
        contractDetails ?? {};
      availableRewards = contractAvailableRewards;
      const hasEnoughServiceSlots = hasFreeServiceSlot(contractDetails);

      isEvictedRunnable =
        isAgentEvicted &&
        !isEligibleAfterEviction &&
        !!agentMeta.agentConfig.canRunWhileEvicted;
      const runsEvicted = runsInsideEvictionWindow({
        isAgentEvicted,
        canRunWhileEvicted: agentMeta.agentConfig.canRunWhileEvicted,
        evictionExpiresAt,
        nowSeconds: Math.round(Date.now() / 1000),
      });

      if (hasEnoughServiceSlots === false && !isServiceStaked && !runsEvicted) {
        return { canRun: false, reason: 'No available slots' };
      }

      evictionFacts.isAgentEvicted = isAgentEvicted;
      if (isAgentEvicted) {
        evictionFacts.isEligibleAfterEviction = isEligibleAfterEviction;
        if (!isEligibleAfterEviction && !isEvictedRunnable) {
          return { canRun: false, reason: 'Evicted' };
        }
      }
    } catch (error) {
      ctx.logMessage(
        `fetchDeployabilityForAgent: staking API error for ${agentMeta.serviceConfigId}: ${error}`,
      );
      return {
        canRun: false,
        reason: 'Staking data unavailable',
        isTransient: true,
      };
    }
  }

  // 5. Initial funding flag (from electron store — no API).
  if (
    !ctx.isInstanceInitiallyFunded(
      agentMeta.serviceConfigId,
      agentMeta.agentType,
    )
  ) {
    return { canRun: false, reason: 'Unfinished setup' };
  }

  // 6. Balance / refill requirements (cached per-service, not selection-keyed).
  //    Guard first: if data doesn't exist yet for this service, treat as transient.
  if (!ctx.hasBalancesForServiceConfigId(agentMeta.serviceConfigId)) {
    return { canRun: false, reason: 'Balance data loading', isTransient: true };
  }
  if (!ctx.allowStartAgentByServiceConfigId(agentMeta.serviceConfigId)) {
    return { canRun: false, reason: 'Low balance' };
  }

  // An evicted agent earns nothing, so an empty pool does not matter to it.
  if (isEvictedRunnable) {
    return { canRun: false, reason: 'Evicted', isEvictedRunnable: true };
  }

  // 7. Empty staking reward pool — evaluated last so this reason is only ever
  //    returned for an agent that is otherwise fully startable. `=== 0` (not
  //    `?? 0 <= 0`) matches the Overview-tab banner and fails open on missing
  //    data, consistent with `hasEnoughServiceSlots` above.
  if (availableRewards === 0) {
    return {
      canRun: false,
      reason: EMPTY_REWARD_POOL_REASON,
      isEmptyRewardPool: true,
    };
  }

  return { canRun: true };
};

/**
 * Shared eligibility-wait implementation used by both scanner and start operations.
 *
 * Polls every 2s until eligibility leaves the LOADING state, returns true.
 * Returns false on disable, sleep/wake detection, or hard timeout (60 s).
 *
 * Example:
 * - candidate eligibility is "Loading: Balances" → polls until balances resolve
 * - disabled mid-wait → returns false immediately
 */
export const waitForEligibilityReadyHelper = async ({
  enabledRef,
  getSelectedEligibility,
  normalizeEligibility,
  recordMetric,
  logMessage,
}: {
  enabledRef: MutableRefObject<boolean>;
  getSelectedEligibility: () => Eligibility;
  normalizeEligibility: (eligibility: Eligibility) => Eligibility;
  recordMetric: (metric: AutoRunScannerMetric) => void;
  logMessage: (message: string) => void;
}): Promise<boolean> => {
  const startedAt = Date.now();
  while (enabledRef.current) {
    const eligibility = normalizeEligibility(getSelectedEligibility());
    if (eligibility.reason !== ELIGIBILITY_REASON.LOADING) return true;
    if (Date.now() - startedAt > ELIGIBILITY_WAIT_TIMEOUT_MS) {
      recordMetric(AUTO_RUN_HEALTH_METRIC.ELIGIBILITY_TIMEOUTS);
      logMessage('eligibility wait timeout');
      return false;
    }
    const ok = await sleepAwareDelay(2);
    if (!ok) return false;
  }
  return false;
};
