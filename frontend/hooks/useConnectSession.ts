import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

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
import { narrowConnectSessionResult } from '@/utils/connectBridge';

import { useAgentRunning } from './useAgentRunning';
import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';
import { useStore } from './useStore';

type OpenedSession = { harness?: ConnectHarness };

/** Bumped by the stop cleanup: a launch resolving under an older value is stale. */
const runTokens = new WeakMap<QueryClient, Map<string, number>>();

const tokensOf = (queryClient: QueryClient) => {
  let tokens = runTokens.get(queryClient);
  if (!tokens) {
    tokens = new Map();
    runTokens.set(queryClient, tokens);
  }
  return tokens;
};

/** The current run's token, taken when a launch starts. */
export const getConnectRunToken = (
  queryClient: QueryClient,
  serviceConfigId: string,
) => tokensOf(queryClient).get(serviceConfigId) ?? 0;

const endConnectRun = (queryClient: QueryClient, serviceConfigId: string) =>
  tokensOf(queryClient).set(
    serviceConfigId,
    getConnectRunToken(queryClient, serviceConfigId) + 1,
  );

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
  serviceConfigId: string,
  launch: ConnectChatLaunch,
  runToken: number,
) => {
  if (runToken !== getConnectRunToken(queryClient, serviceConfigId)) return;
  const key = REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId);
  const result: ConnectSessionResult = {
    reachable: true,
    status: launch.launched
      ? 'launched'
      : launch.reachedSession
        ? 'not-launched'
        : 'failed',
    harness: launch.harness,
    requested: launch.requested,
    isRequestedUnknown: launch.reachedSession && launch.requested === undefined,
    reason: launch.reason,
    error: launch.error,
  };
  // A strictly newer timestamp re-shows the alert even for an identical result.
  const previous = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
  queryClient.setQueryData<ConnectSessionResult>(key, result, {
    updatedAt: Math.max(Date.now(), previous + 1),
  });
  recordOpenedSession(queryClient, serviceConfigId, result);
};

/**
 * Set when the first-run modal's CTA completes the first run, and held for the
 * remainder of that run.
 *
 * Completing the first run writes `firstRunCompleted`, which on its own would
 * immediately satisfy the auto-launch gate and fire the very session the first
 * run exists to defer. This keeps the run suppressed regardless, so an
 * instance's first run launches nothing at all; the agent-stopped cleanup
 * clears it, and the next run auto-launches normally.
 *
 * Lives in the query cache rather than component state because
 * `useConnectSession` has several independent call sites that must agree on it.
 */
const CONNECT_LAUNCH_SUPPRESSED_QUERY_KEY = 'connectLaunchSuppressed';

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
  // Connect named a tool Pearl doesn't know: no install advice for it.
  if (res.isRequestedUnknown) return 'unknown-tool-failed';
  // OCB never falls back, and Connect installs it itself: tell an install
  // failure from a launch failure, and never send the user to download Claude.
  if (res.requested === 'ocb_cli') {
    return res.reason === 'install_failed'
      ? 'ocb-install-failed'
      : 'ocb-launch-failed';
  }
  // Well-formed `200 { launched: false }`: the only cause is the deep link not
  // opening, i.e. Claude isn't installed (or the wrong harness is selected).
  return 'not-installed';
};

/**
 * Drives the Connect agent's local Claude Code session.
 *
 * The auto-launch is a React Query keyed by `service_config_id`: it runs
 * `POST /session` once the agent is DEPLOYED and its local server is up
 * (healthcheck populated), and its cached result (`staleTime`/`gcTime:
 * Infinity`) is not refetched on navigation. A chat hand-off writes its own
 * launch into the same key mid-run (`recordConnectChatLaunch`). When the agent
 * stops, the cached entries are cleared so the next run launches again.
 *
 * An instance's *first* run launches nothing at all: the first-run modal takes
 * over, and the auto-launch stays suppressed for that entire run (see
 * `CONNECT_LAUNCH_SUPPRESSED_QUERY_KEY`). Auto-launch resumes on the next run.
 *
 * Exposes the failure (if any) plus `retry` / `dismiss` for the alert UI, and
 * whether a session opened this run (`hasSessionThisRun`, `sessionHarness`).
 */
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

  const [dismissed, setDismissed] = useState(false);

  // Everything the run needs before a session may be auto-launched.
  const isReady = Boolean(
    isConnect && isRunning && isServerReady && serviceConfigId,
  );
  const isStoreHydrated = storeState !== undefined;

  const { data: isLaunchSuppressed } = useQuery<boolean>({
    queryKey: [CONNECT_LAUNCH_SUPPRESSED_QUERY_KEY, serviceConfigId],
    // Never fetched — written directly by `markFirstRunComplete`.
    queryFn: () => false,
    enabled: false,
    initialData: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const enabled = isReady && isFirstRunComplete && !isLaunchSuppressed;

  const { data, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId),
    // Launched from the Electron main process: the agent's local server enables
    // no CORS, so a renderer fetch to it is blocked before it is sent. Outside
    // Electron the bridge is absent and the launch is simply unreachable.
    queryFn: async (): Promise<ConnectSessionResult> => {
      const id = serviceConfigId as string; // `enabled` requires it
      const runToken = getConnectRunToken(queryClient, id);
      const result = narrowConnectSessionResult(
        (await connect?.startSession?.()) ?? { reachable: false },
      );
      if (runToken === getConnectRunToken(queryClient, id)) {
        recordOpenedSession(queryClient, id, result);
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
  });

  // When the agent isn't a running Connect instance, drop the cached launch (so
  // the next run launches again) and clear any dismissal.
  useEffect(() => {
    if (isConnect && isRunning) return;
    setDismissed(false);
    if (!serviceConfigId) return;
    endConnectRun(queryClient, serviceConfigId);
    queryClient.removeQueries({
      queryKey: REACT_QUERY_KEYS.CONNECT_SESSION_KEY(serviceConfigId),
    });
    queryClient.removeQueries({
      queryKey: REACT_QUERY_KEYS.CONNECT_OPENED_SESSION_KEY(serviceConfigId),
    });
    // Lift the first-run suppression too — that is what turns a completed first
    // run into an auto-launching subsequent one.
    queryClient.removeQueries({
      queryKey: [CONNECT_LAUNCH_SUPPRESSED_QUERY_KEY, serviceConfigId],
    });
  }, [isConnect, isRunning, serviceConfigId, queryClient]);

  const error = useMemo(() => {
    if (!data) return null;
    const kind = toErrorKind(data);
    if (!kind) return null;
    return { kind, message: data.reachable ? data.error : undefined };
  }, [data]);

  const retry = useCallback(() => {
    setDismissed(false);
    refetch();
  }, [refetch]);

  const dismiss = useCallback(() => setDismissed(true), []);

  useEffect(() => setDismissed(false), [dataUpdatedAt]);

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
      [CONNECT_LAUNCH_SUPPRESSED_QUERY_KEY, serviceConfigId],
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
