import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { AGENT_CONFIG } from '@/config/agents';
import { AgentMap, REACT_QUERY_KEYS } from '@/constants';
import {
  isActiveDeploymentStatus,
  MiddlewareDeploymentStatusMap,
} from '@/constants/deployment';
import {
  ConnectChatLaunch,
  ConnectHarness,
  ConnectSessionErrorKind,
  ConnectSessionResult,
  PearlStore,
} from '@/types';
import {
  launchStatus,
  narrowConnectSessionResult,
} from '@/utils/connectBridge';
import { isServiceOfAgent } from '@/utils/service';

import { useAgentRunning } from './useAgentRunning';
import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';
import { useStore } from './useStore';

type OpenedSession = { harness?: ConnectHarness };

type Counters = { run: number; attempt: number };

/** Per service: `run` is bumped when the run stops, `attempt` by each chat hand-off; a launch resolving under older values is stale. */
const counters = new WeakMap<QueryClient, Map<string, Counters>>();

const countersOf = (queryClient: QueryClient, serviceConfigId: string) => {
  let byService = counters.get(queryClient);
  if (!byService) {
    byService = new Map();
    counters.set(queryClient, byService);
  }
  let current = byService.get(serviceConfigId);
  if (!current) {
    current = { run: 0, attempt: 0 };
    byService.set(serviceConfigId, current);
  }
  return current;
};

/** A launch's instance and the run it started in, taken when it starts. */
export type ConnectRunToken = Readonly<{
  serviceConfigId: string;
  run: number;
}>;

export const getConnectRunToken = (
  queryClient: QueryClient,
  serviceConfigId: string,
): ConnectRunToken => ({
  serviceConfigId,
  run: countersOf(queryClient, serviceConfigId).run,
});

/** End an instance's run: a later launch starts afresh, and nothing of this run stands. */
const endConnectRun = (queryClient: QueryClient, serviceConfigId: string) => {
  countersOf(queryClient, serviceConfigId).run += 1;
  queryClient.removeQueries({
    queryKey: REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId),
  });
  queryClient.removeQueries({
    queryKey: REACT_QUERY_KEYS.CONNECT_OPENED_SESSION_KEY(serviceConfigId),
  });
  // Lift the first-run suppression too: that is what turns a completed first
  // run into an auto-launching subsequent one.
  queryClient.removeQueries({
    queryKey: REACT_QUERY_KEYS.CONNECT_LAUNCH_SUPPRESSED_KEY(serviceConfigId),
  });
};

/**
 * Ends each Connect instance's run when its deployment goes from `DEPLOYED` to
 * a status that is no longer active. A missing entry or a transitional status
 * is not a stop, so neither ends a run.
 */
export const useEndStoppedConnectRuns = () => {
  const queryClient = useQueryClient();
  const { services, allDeployments } = useServices();
  const [deployed] = useState(() => new Set<string>());
  useEffect(() => {
    const connect = AGENT_CONFIG[AgentMap.Connect];
    (services ?? []).forEach((service) => {
      if (!isServiceOfAgent(service, connect)) return;
      const id = service.service_config_id;
      const status = allDeployments?.[id]?.status;
      if (status === undefined) return;
      if (status === MiddlewareDeploymentStatusMap.DEPLOYED) {
        deployed.add(id);
      } else if (!isActiveDeploymentStatus(status) && deployed.delete(id)) {
        endConnectRun(queryClient, id);
      }
    });
  }, [services, allDeployments, deployed, queryClient]);
};

const recordOpenedSession = (
  queryClient: QueryClient,
  serviceConfigId: string,
  result: ConnectSessionResult,
) => {
  if (!result.reachable || result.status !== 'launched') return;
  queryClient.setQueryData<OpenedSession>(
    REACT_QUERY_KEYS.CONNECT_OPENED_SESSION_KEY(serviceConfigId),
    { harness: result.harness },
  );
};

/** Records a chat hand-off's launch, unless the run it started in has ended. */
export const recordConnectChatLaunch = (
  queryClient: QueryClient,
  launch: ConnectChatLaunch,
  { serviceConfigId, run }: ConnectRunToken,
) => {
  const current = countersOf(queryClient, serviceConfigId);
  if (run !== current.run) return;
  // An auto-launch or Retry still in flight is now older than this result.
  current.attempt += 1;
  const key = REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId);
  const result: ConnectSessionResult = {
    reachable: true,
    status: launchStatus(launch.launched),
    harness: launch.harness,
    requested: launch.requested,
    reason: launch.reason,
    error: launch.error,
  };
  const previous = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
  queryClient.setQueryData<ConnectSessionResult>(key, result, {
    updatedAt: Math.max(Date.now(), previous + 1),
  });
  recordOpenedSession(queryClient, serviceConfigId, result);
};

/**
 * Whether the instance's first-run modal flow is complete. A store not yet
 * loaded, or an instance with no entry, is still on its first run.
 */
export const isConnectFirstRunComplete = (
  storeState: PearlStore | undefined,
  serviceConfigId: string | undefined,
) => storeState?.connect?.firstRunCompleted?.[serviceConfigId ?? ''] === true;

const toErrorKind = (
  res: ConnectSessionResult,
): ConnectSessionErrorKind | null => {
  // Couldn't reach the server, or a non-2xx (unknown harness / not-ready /
  // malformed body) — ambiguous, so keep it retryable rather than telling the
  // user to install Claude they may already have.
  if (!res.reachable || res.status === 'failed') return 'launch-failed';
  if (res.status === 'launched') return null;
  if (res.reason === 'install_pending') return 'ocb-install-pending';
  // Connect refused the hand-off before any tool was tried: a retry may open it.
  if (res.reason === 'not_opened') return 'launch-failed';
  // Connect named a tool Pearl doesn't know: no install advice for it.
  if (res.requested === 'unknown') return 'unknown-tool-failed';
  // OCB never falls back, and Connect installs it itself: tell an install
  // failure from a launch failure, and never send the user to download Claude.
  if (res.requested === 'ocb_cli') {
    return res.reason === 'install_failed'
      ? 'ocb-install-failed'
      : 'ocb-launch-failed';
  }
  // install advice only when no tool would open, or Connect gave no reason
  const isNotInstalled =
    !res.reason ||
    res.reason === 'not_installed' ||
    res.reason === 'none_opened';
  return isNotInstalled ? 'not-installed' : 'launch-failed';
};

/** The run's Connect session: auto-launch, chat hand-offs, alerts and first-run gate. */
export const useConnectSession = () => {
  const { selectedAgentType, selectedService, deploymentDetails } =
    useServices();
  const { isAnotherAgentRunning } = useAgentRunning();
  const { connect, store } = useElectronApi();
  const { storeState } = useStore();
  const queryClient = useQueryClient();

  const isConnect = selectedAgentType === AgentMap.Connect;
  const isRunning =
    selectedService?.deploymentStatus ===
    MiddlewareDeploymentStatusMap.DEPLOYED;
  // The local agent server (which hosts /session) is only reachable once the
  // deployment reports a healthcheck — same signal the agent-UI iframe waits on.
  const isServerReady =
    Object.keys(deploymentDetails?.healthcheck || {}).length > 0;
  const serviceConfigId = selectedService?.service_config_id;

  // First-run gate: suppress auto-launch until the user has completed the
  // first-run modal flow.
  const isFirstRunComplete = isConnectFirstRunComplete(
    storeState,
    serviceConfigId,
  );

  // The `attempt` the alert was dismissed at; a newer hand-off re-shows it.
  const [dismissedAttempt, setDismissedAttempt] = useState<number | null>(null);

  // Everything the run needs before a session may be auto-launched.
  const isReady = Boolean(
    isConnect && isRunning && isServerReady && serviceConfigId,
  );
  const isStoreHydrated = storeState !== undefined;

  const { data: isLaunchSuppressed } = useQuery<boolean>({
    queryKey: REACT_QUERY_KEYS.CONNECT_LAUNCH_SUPPRESSED_KEY(serviceConfigId),
    // Never fetched — written directly by `markFirstRunComplete`.
    queryFn: () => false,
    enabled: false,
    initialData: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const enabled = isReady && isFirstRunComplete && !isLaunchSuppressed;

  const { data, isFetching, refetch } = useQuery({
    queryKey: REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId),
    // Launched from the Electron main process: the agent's local server enables
    // no CORS, so a renderer fetch to it is blocked before it is sent. Outside
    // Electron the bridge is absent and the launch is simply unreachable.
    queryFn: async (): Promise<ConnectSessionResult> => {
      // `retry` refetches, which runs even a disabled query.
      if (!serviceConfigId) return { reachable: false };
      const id = serviceConfigId;
      const started = { ...countersOf(queryClient, id) };
      const result = narrowConnectSessionResult(
        (await connect?.startSession?.()) ?? { reachable: false },
      );
      const now = countersOf(queryClient, id);
      // A session that opened belongs to the run, however new the answer.
      if (started.run === now.run) recordOpenedSession(queryClient, id, result);
      // A hand-off recorded meanwhile is newer: keep it, not this answer.
      if (started.attempt !== now.attempt) {
        return (
          queryClient.getQueryData<ConnectSessionResult>(
            REACT_QUERY_KEYS.CONNECT_SESSION_KEY(id),
          ) ?? result
        );
      }
      return result;
    },
    enabled,
    // Launch once per run and keep the result cached across navigation so the
    // session is not relaunched when the alert unmounts/remounts.
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    // `dataUpdatedAt` too: an identical recorded launch must still re-render.
    notifyOnChangeProps: ['data', 'dataUpdatedAt', 'isFetching'],
  });

  const attempt = serviceConfigId
    ? countersOf(queryClient, serviceConfigId).attempt
    : 0;
  const dismissed = dismissedAttempt === attempt;

  // When the agent isn't a running Connect instance, drop the cached launch (so
  // the next run launches again) and clear any dismissal.
  useEffect(() => {
    if (isConnect && isRunning) return;
    setDismissedAttempt(null);
    if (!serviceConfigId) return;
    endConnectRun(queryClient, serviceConfigId);
  }, [isConnect, isRunning, serviceConfigId, queryClient]);

  const error = useMemo(() => {
    if (!data) return null;
    const kind = toErrorKind(data);
    if (!kind) return null;
    return { kind, message: data.reachable ? data.error : undefined };
  }, [data]);

  const retry = useCallback(() => {
    setDismissedAttempt(null);
    refetch();
  }, [refetch]);

  const dismiss = useCallback(() => setDismissedAttempt(attempt), [attempt]);

  const { data: openedSession } = useQuery<OpenedSession | null>({
    queryKey: REACT_QUERY_KEYS.CONNECT_OPENED_SESSION_KEY(serviceConfigId),
    // Never fetched: written when a launch succeeds.
    queryFn: () => null,
    enabled: false,
    initialData: null,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  // Gate on `isRunning` too, so a result that resolves right after the agent
  // stops can't surface a stale alert on a stopped agent.
  const showAlert = Boolean(isConnect && isRunning && !dismissed && error);

  // Idle Connect agent (no active/transitioning deployment) — the UI nudges
  // the user to start it so the Claude Code session can launch. Once the agent
  // is DEPLOYED the nudge flips to pointing at the agent profile for new
  // sessions; during transitions (deploying/stopping) neither applies.
  // Suppressed while another agent is running, so the "another agent is
  // running" alert is the only one shown (one alert at a time, by priority).
  const showStartInfo =
    isConnect &&
    !isActiveDeploymentStatus(selectedService?.deploymentStatus) &&
    !isAnotherAgentRunning;
  const showRunningInfo = isConnect && isRunning;

  // First-run state, scoped to the run rather than read live off the store flag:
  // it stays true after the CTA writes `firstRunCompleted`, so the status strip
  // keeps the first-run copy for the rest of the run instead of flipping mid-run.
  const isFirstRun = Boolean(
    isConnect &&
      isRunning &&
      isStoreHydrated &&
      (!isFirstRunComplete || isLaunchSuppressed),
  );
  // The modal itself is dismissed by the CTA, so it does track the store flag.
  // `serviceConfigId` is required: without one `markFirstRunComplete` cannot
  // persist anything, and a non-dismissable modal that the CTA cannot dismiss
  // would trap the user.
  const showFirstRunModal =
    isFirstRun &&
    isServerReady &&
    Boolean(serviceConfigId) &&
    !isFirstRunComplete;

  const markFirstRunComplete = useCallback(() => {
    if (!serviceConfigId) return;
    // Suppress before persisting: the store write lands back in `storeState`,
    // which would otherwise open the auto-launch gate for the rest of this run.
    queryClient.setQueryData<boolean>(
      REACT_QUERY_KEYS.CONNECT_LAUNCH_SUPPRESSED_KEY(serviceConfigId),
      true,
    );
    const existing = storeState?.connect?.firstRunCompleted ?? {};
    store?.set?.('connect.firstRunCompleted', {
      ...existing,
      [serviceConfigId]: true,
    });
  }, [
    store,
    queryClient,
    serviceConfigId,
    storeState?.connect?.firstRunCompleted,
  ]);

  return {
    isConnect,
    showStartInfo,
    showRunningInfo,
    isFirstRun,
    showFirstRunModal,
    markFirstRunComplete,
    errorKind: error?.kind ?? null,
    errorMessage: error?.message,
    isLaunching: isFetching,
    hasSessionThisRun: Boolean(openedSession),
    sessionHarness: openedSession?.harness,
    showAlert,
    retry,
    dismiss,
  };
};
