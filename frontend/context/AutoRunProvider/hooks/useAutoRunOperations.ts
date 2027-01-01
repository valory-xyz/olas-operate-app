import { MutableRefObject, useCallback, useEffect, useRef } from 'react';

import { AgentType } from '@/constants';
import { AutoRunHold } from '@/context/AutoRunHoldProvider';

import {
  AUTO_RUN_HEALTH_METRIC,
  AutoRunHealthMetricNoRotation,
} from '../constants';
import { AgentMeta, ObservedGoal, RewardSnapshot, StallClock } from '../types';
import { refreshRewardsEligibility as refreshRewardsEligibilityHelper } from '../utils/autoRunHelpers';
import {
  getInstanceDisplayNames,
  notifyGoalReached,
  notifySkipped,
} from '../utils/utils';
import { useAutoRunStartOperations } from './useAutoRunStartOperations';
import { useAutoRunStopOperations } from './useAutoRunStopOperations';
import { useAutoRunVerboseLogger } from './useAutoRunVerboseLogger';

type UseAutoRunOperationsParams = Pick<
  AutoRunHold,
  'isHeld' | 'trackAttempt'
> & {
  enabled: boolean;
  enabledRef: MutableRefObject<boolean>;
  runningServiceConfigIdRef: MutableRefObject<string | null>;
  stallClockRef: MutableRefObject<Partial<Record<string, StallClock>>>;
  configuredAgents: AgentMeta[];
  createSafeIfNeeded: (meta: AgentMeta) => Promise<void>;
  showNotification?: (title: string, body?: string) => void;
  onAutoRunInstanceStarted?: (serviceConfigId: string) => void;
  onAutoRunStartStateChange?: (isStarting: boolean) => void;
  startService: (params: {
    agentType: AgentType;
    agentConfig: AgentMeta['agentConfig'];
    service: AgentMeta['service'];
    stakingProgramId: AgentMeta['stakingProgramId'];
    createSafeIfNeeded: () => Promise<void>;
  }) => Promise<unknown>;
  waitForBalancesReady: () => Promise<boolean>;
  waitForRunningInstance: (
    serviceConfigId: string,
    timeoutSeconds: number,
  ) => Promise<boolean>;
  getRewardSnapshot: (serviceConfigId: string) => RewardSnapshot | undefined;
  setRewardSnapshot: (
    serviceConfigId: string,
    snapshot: RewardSnapshot,
  ) => void;
  getObservedGoal: (serviceConfigId: string) => ObservedGoal | undefined;
  recordMetric: (metric: AutoRunHealthMetricNoRotation) => void;
  logMessage: (message: string) => void;
};

/**
 * Composes operational primitives used by scanner/lifecycle:
 * - rewards refresh + skip notifications
 * - finished-its-run notification for a hand-over
 * - guarded start with retries
 * - stop with deployment confirmation and recovery retries
 */
export const useAutoRunOperations = ({
  isHeld,
  trackAttempt,
  enabled,
  enabledRef,
  runningServiceConfigIdRef,
  stallClockRef,
  configuredAgents,
  createSafeIfNeeded,
  showNotification,
  onAutoRunInstanceStarted,
  onAutoRunStartStateChange,
  startService,
  waitForBalancesReady,
  waitForRunningInstance,
  getRewardSnapshot,
  setRewardSnapshot,
  getObservedGoal,
  recordMetric,
  logMessage,
}: UseAutoRunOperationsParams) => {
  const logVerbose = useAutoRunVerboseLogger(logMessage);

  // Track per-instance skip reason to avoid spamming notifications.
  const skipNotifiedRef = useRef<Partial<Record<string, string>>>({});
  // Throttle rewards fetch per instance to avoid spamming the API.
  const lastRewardsFetchRef = useRef<Partial<Record<string, number>>>({});
  // Track when each instance was last started via AutoRun in this session.
  // Used by refreshRewardsEligibilityHelper to detect a stale
  // `epoch-target-met=true` that persists from a prior active run.
  const lastStartedAtRef = useRef<Partial<Record<string, number>>>({});

  useEffect(() => {
    if (!enabled) {
      skipNotifiedRef.current = {};
    }
  }, [enabled]);

  /** Sent once per hand-over that finished a run (decided in `rotateToNext`). */
  const notifyGoalReachedOnHandOver = useCallback(
    (serviceConfigId: string, body?: string) => {
      const { agentName, instanceName } = getInstanceDisplayNames(
        serviceConfigId,
        configuredAgents,
      );
      notifyGoalReached(showNotification, agentName, instanceName, body);
      logMessage(`goal reached, handed over: ${serviceConfigId}`);
    },
    [configuredAgents, logMessage, showNotification],
  );

  // Wrap the caller's optional start callback so lastStartedAtRef is updated
  // on every successful AutoRun start. Caller's callback still fires after.
  const wrappedOnAutoRunInstanceStarted = useCallback(
    (serviceConfigId: string) => {
      lastStartedAtRef.current[serviceConfigId] = Date.now();
      onAutoRunInstanceStarted?.(serviceConfigId);
    },
    [onAutoRunInstanceStarted],
  );

  const refreshRewardsEligibility = useCallback(
    (serviceConfigId: string) =>
      refreshRewardsEligibilityHelper({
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
        onRewardsFetchError: () =>
          recordMetric(AUTO_RUN_HEALTH_METRIC.REWARDS_ERRORS),
      }),
    [
      configuredAgents,
      getObservedGoal,
      getRewardSnapshot,
      logMessage,
      recordMetric,
      runningServiceConfigIdRef,
      setRewardSnapshot,
      stallClockRef,
    ],
  );

  const notifySkipOnce = useCallback(
    (serviceConfigId: string, reason?: string, isLoadingReason = false) => {
      if (!reason) return;
      if (isLoadingReason) return;
      if (skipNotifiedRef.current[serviceConfigId] === reason) return;
      skipNotifiedRef.current[serviceConfigId] = reason;
      const { agentName, instanceName } = getInstanceDisplayNames(
        serviceConfigId,
        configuredAgents,
      );
      notifySkipped(showNotification, agentName, instanceName, reason);
      logMessage(`skip ${serviceConfigId}: ${reason}`);
    },
    [configuredAgents, logMessage, showNotification],
  );

  const { startAgentWithRetries } = useAutoRunStartOperations({
    isHeld,
    trackAttempt,
    enabledRef,
    configuredAgents,
    createSafeIfNeeded,
    startService,
    waitForBalancesReady,
    waitForRunningInstance,
    onAutoRunInstanceStarted: wrappedOnAutoRunInstanceStarted,
    onAutoRunStartStateChange,
    showNotification,
    notifySkipOnce,
    recordMetric,
    logMessage,
    logVerbose,
  });

  const { stopAgentWithRecovery } = useAutoRunStopOperations({
    isHeld,
    trackAttempt,
    runningServiceConfigIdRef,
    recordMetric,
    logMessage,
    logVerbose,
  });

  return {
    refreshRewardsEligibility,
    notifyGoalReachedOnHandOver,
    notifySkipOnce,
    startAgentWithRetries,
    stopAgentWithRecovery,
  };
};
