import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

import { AGENT_CONFIG } from '../../config/agents';
import { AgentMap } from '../../constants/agent';
import {
  MiddlewareDeploymentStatus,
  MiddlewareDeploymentStatusMap,
} from '../../constants/deployment';
import {
  getConnectRunToken,
  recordConnectChatLaunch,
  useConnectSession,
  useEndStoppedConnectRuns,
} from '../../hooks/useConnectSession';
import { ConnectChatLaunch } from '../../types/ConnectSession';
import {
  makeConnectChatLaunch,
  makeConnectDeployment,
  OCB_CANNOT_RUN_MESSAGES,
} from '../helpers/factories';

const recordLaunch = (queryClient: QueryClient, launch: ConnectChatLaunch) =>
  recordConnectChatLaunch(
    queryClient,
    launch,
    getConnectRunToken(queryClient, 'sc-1'),
  );

const NOT_INSTALLED_HAND_OFF: ConnectChatLaunch = {
  launched: false,
  requested: 'claude_code_cli',
  reason: 'not_installed',
  error: 'not installed',
};

// The launch goes through the Electron main process (the agent server enables
// no CORS) — mock the IPC bridge.
const mockStartSession = jest.fn();
const mockStoreSet = jest.fn();
let connectApi: Record<string, unknown> | undefined;
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ connect: connectApi, store: { set: mockStoreSet } }),
}));

// Controllable useServices return value.
let servicesValue: Record<string, unknown>;
jest.mock('../../hooks/useServices', () => ({
  useServices: () => servicesValue,
}));

// Controllable "another agent is running" signal.
let isAnotherAgentRunning = false;
jest.mock('../../hooks/useAgentRunning', () => ({
  useAgentRunning: () => ({ isAnotherAgentRunning }),
}));

// Controllable store state for first-run detection.
let storeStateValue: Record<string, unknown> | undefined;
jest.mock('../../hooks/useStore', () => ({
  useStore: () => ({ storeState: storeStateValue }),
}));

const DEPLOYED = MiddlewareDeploymentStatusMap.DEPLOYED;
const STOPPED = MiddlewareDeploymentStatusMap.STOPPED;

/** The selected Connect instance, and the same instance as the app-wide watcher reads it. */
const runningConnect = (over: Record<string, unknown> = {}) => {
  const value: Record<string, unknown> = {
    selectedAgentType: 'connect',
    selectedService: { service_config_id: 'sc-1', deploymentStatus: DEPLOYED },
    deploymentDetails: { healthcheck: { round: 'x' } },
    ...over,
  };
  const selected = value.selectedService as
    | {
        service_config_id?: string;
        deploymentStatus?: MiddlewareDeploymentStatus;
      }
    | undefined;
  const id = selected?.service_config_id;
  if (value.services === undefined && id) {
    Object.assign(value, makeConnectDeployment(id, selected?.deploymentStatus));
  }
  return value;
};

/** Holds the auto-launch in flight; returns what resolves it. */
const holdLaunch = () => {
  let resolveLaunch!: (value: unknown) => void;
  mockStartSession.mockReturnValue(
    new Promise((resolve) => {
      resolveLaunch = resolve;
    }),
  );
  return resolveLaunch;
};

// Each render gets its own QueryClient so the launch cache doesn't leak between
// tests; a single test keeps the same client across `rerender`.
const renderConnectSession = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  // the watcher is what ends a run, mounted app-wide beside the page's hook
  const useSessionWithWatcher = () => {
    useEndStoppedConnectRuns();
    return useConnectSession();
  };
  return { queryClient, ...renderHook(useSessionWithWatcher, { wrapper }) };
};

describe('useConnectSession', () => {
  afterEach(() => jest.restoreAllMocks());

  beforeEach(() => {
    jest.clearAllMocks();
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'launched',
    });
    connectApi = {
      startSession: (...args: unknown[]) => mockStartSession(...args),
    };
    servicesValue = runningConnect();
    isAnotherAgentRunning = false;
    // Default: subsequent run (first-run already completed).
    storeStateValue = {
      connect: { firstRunCompleted: { 'sc-1': true }, isInitialFunded: {} },
    };
  });

  it('auto-launches the session once when a running Connect server is ready', async () => {
    const { result } = renderConnectSession();
    await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.showAlert).toBe(false));
    expect(result.current.errorKind).toBeNull();
  });

  it('does not launch for a non-Connect agent', () => {
    servicesValue = runningConnect({ selectedAgentType: 'trader' });
    renderConnectSession();
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('does not launch until the local server (healthcheck) is ready', () => {
    servicesValue = runningConnect({ deploymentDetails: { healthcheck: {} } });
    renderConnectSession();
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('does not launch when the service is not running', () => {
    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    renderConnectSession();
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('surfaces the "not installed" state for a 200 that did not launch, with the server message', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'not-launched',
      error: 'No Claude found; install it or change the harness.',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.showAlert).toBe(true));
    expect(result.current.errorKind).toBe('not-installed');
    expect(result.current.errorMessage).toBe(
      'No Claude found; install it or change the harness.',
    );
  });

  it.each([
    ['install_failed', 'ocb-install-failed'],
    ['launch_failed', 'ocb-launch-failed'],
  ])(
    "surfaces OCB's own state when an ocb_cli launch fails with %s",
    async (reason, kind) => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        requested: 'ocb_cli',
        reason,
        error: 'uv download failed',
      });
      const { result } = renderConnectSession();
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.errorKind).toBe(kind);
    },
  );

  it('never reads a failed OCB launch as "Claude isn\'t installed"', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'not-launched',
      requested: 'ocb_cli',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.showAlert).toBe(true));
    expect(result.current.errorKind).toBe('ocb-launch-failed');
  });

  it.each([
    ['codex_cli', 'not_installed', 'not-installed'],
    ['claude_code_cli', 'none_opened', 'not-installed'],
    ['codex_cli', undefined, 'not-installed'],
    ['codex_cli', 'install_failed', 'launch-failed'],
    ['claude_code_cli', 'launch_failed', 'launch-failed'],
    ['claude_code_cli', 'not_opened', 'launch-failed'],
    ['ocb_cli', 'not_opened', 'launch-failed'],
    ['ocb_cli', 'install_pending', 'ocb-install-pending'],
    // only OCB's install is ever pending, whatever tool Connect names
    ['brand_new_tool', 'install_pending', 'ocb-install-pending'],
    ['codex_cli', 'install_pending', 'ocb-install-pending'],
    ['brand_new_tool', 'not_opened', 'launch-failed'],
    ['claude_code_desktop', 'brand_new_reason', 'launch-failed'],
  ])(
    'surfaces the state for a %s launch that failed with %s',
    async (requested, reason, kind) => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        requested,
        reason,
        error: 'Could not open a coding tool on this agent right now.',
      });
      const { result } = renderConnectSession();
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.errorKind).toBe(kind);
      expect(result.current.errorMessage).toBe(
        'Could not open a coding tool on this agent right now.',
      );
    },
  );

  describe.each(OCB_CANNOT_RUN_MESSAGES)('OCB refused with "%s"', (error) => {
    const refused = {
      requested: 'ocb_cli',
      reason: 'not_opened',
      error,
    } as const;

    it("keeps Connect's words, retryable, from the auto-launch", async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        ...refused,
      });
      const { result } = renderConnectSession();
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.errorKind).toBe('launch-failed');
      expect(result.current.errorMessage).toBe(error);
      expect(mockStartSession).toHaveBeenCalledTimes(1);
    });

    it("keeps Connect's words, retryable, from the chat hand-off", async () => {
      // a first run launches nothing, so only the hand-off can raise the alert
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();
      act(() => recordLaunch(queryClient, { launched: false, ...refused }));
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.errorKind).toBe('launch-failed');
      expect(result.current.errorMessage).toBe(error);
      expect(mockStartSession).not.toHaveBeenCalled();
    });
  });

  it('surfaces the "launch failed" state for a non-2xx response', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
      error: 'workspace not ready',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));
  });

  it('keeps a non-2xx retryable even when it names a tool Pearl does not know', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
      requested: 'brand_new_tool',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));
  });

  it('treats a missing Electron bridge as a retryable launch failure', async () => {
    connectApi = undefined;
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));
    expect(mockStartSession).not.toHaveBeenCalled();
  });

  it('treats an unreachable server as a retryable launch failure', async () => {
    mockStartSession.mockResolvedValue({ reachable: false });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));
  });

  it('treats a rejected launch call as a retryable launch failure', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockStartSession.mockRejectedValue(new Error('no handler'));
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('Connect launch IPC failed for'),
      'no handler',
    );
  });

  it('re-launches on retry and clears the alert on success', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.errorKind).toBe('launch-failed'));

    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'launched',
    });
    await act(async () => {
      result.current.retry();
    });
    await waitFor(() => expect(result.current.showAlert).toBe(false));
    expect(mockStartSession).toHaveBeenCalledTimes(2);
  });

  it('dismiss hides the alert without re-launching', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
    });
    const { result } = renderConnectSession();
    await waitFor(() => expect(result.current.showAlert).toBe(true));

    act(() => result.current.dismiss());
    expect(result.current.showAlert).toBe(false);
    expect(mockStartSession).toHaveBeenCalledTimes(1);
  });

  it("shows the next run's failed launch after this run's was dismissed", async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
    });
    const { result, rerender } = renderConnectSession();
    await waitFor(() => expect(result.current.showAlert).toBe(true));
    act(() => result.current.dismiss());

    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    rerender();
    servicesValue = runningConnect();
    rerender();

    await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.showAlert).toBe(true));
  });

  it('re-launches for a fresh run after the agent was stopped', async () => {
    const { rerender } = renderConnectSession();
    await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));

    // Agent stops → cached launch is cleared.
    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    rerender();

    // Agent starts again → launches a second time.
    servicesValue = runningConnect();
    rerender();
    await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(2));
  });

  it('flips from the start-agent info to the running info once the agent starts', async () => {
    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    const { result, rerender } = renderConnectSession();
    expect(result.current.showStartInfo).toBe(true);
    expect(result.current.showRunningInfo).toBe(false);

    // Agent starts → the idle nudge flips to the running one.
    servicesValue = runningConnect();
    rerender();
    expect(result.current.showStartInfo).toBe(false);
    expect(result.current.showRunningInfo).toBe(true);
    await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));
  });

  it('shows neither info while the deployment is transitioning', () => {
    servicesValue = runningConnect({
      selectedService: {
        service_config_id: 'sc-1',
        deploymentStatus: MiddlewareDeploymentStatusMap.DEPLOYING,
      },
    });
    const { result } = renderConnectSession();
    expect(result.current.showStartInfo).toBe(false);
    expect(result.current.showRunningInfo).toBe(false);
  });

  it('suppresses the start-agent info while another agent is running', () => {
    isAnotherAgentRunning = true;
    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    const { result } = renderConnectSession();
    expect(result.current.showStartInfo).toBe(false);
    expect(result.current.showRunningInfo).toBe(false);
  });

  it('does not show either info for a non-Connect agent', () => {
    servicesValue = runningConnect({
      selectedAgentType: 'trader',
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    const { result } = renderConnectSession();
    expect(result.current.showStartInfo).toBe(false);
    expect(result.current.showRunningInfo).toBe(false);
  });

  it('does not surface an error alert once the agent has stopped', async () => {
    mockStartSession.mockResolvedValue({
      reachable: true,
      status: 'failed',
    });
    const { result, rerender } = renderConnectSession();
    await waitFor(() => expect(result.current.showAlert).toBe(true));

    // Agent stops → the alert must not remain on a stopped agent.
    servicesValue = runningConnect({
      selectedService: { service_config_id: 'sc-1', deploymentStatus: STOPPED },
    });
    rerender();
    expect(result.current.showAlert).toBe(false);
  });

  describe("this run's session", () => {
    it('names the tool the auto-launch opened', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'launched',
        harness: 'claude_code_desktop',
      });
      const { result } = renderConnectSession();
      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));
      expect(result.current.sessionHarness).toBe('claude_code_desktop');
    });

    it('drops a harness Pearl has no label for from the auto-launch', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'launched',
        harness: 'brand_new_tool',
      });
      const { result } = renderConnectSession();
      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));
      expect(result.current.sessionHarness).toBeUndefined();
    });

    it('has no session while nothing launched (first run)', () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result } = renderConnectSession();
      expect(result.current.hasSessionThisRun).toBe(false);
      expect(result.current.sessionHarness).toBeUndefined();
    });

    it("takes a chat hand-off's launch as this run's session", async () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();

      act(() => {
        recordLaunch(queryClient, makeConnectChatLaunch());
      });

      await waitFor(() =>
        expect(result.current.sessionHarness).toBe('codex_cli'),
      );
      expect(result.current.showAlert).toBe(false);
    });

    it('raises the launch alert for a failed hand-off, even after a dismissed one', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        requested: 'claude_code_cli',
        error: 'not installed',
      });
      const { result, queryClient } = renderConnectSession();
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      act(() => result.current.dismiss());
      expect(result.current.showAlert).toBe(false);

      act(() => {
        recordLaunch(queryClient, {
          launched: false,
          requested: 'claude_code_cli',
          reason: 'not_installed',
          error: 'still not installed',
        });
      });

      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.errorKind).toBe('not-installed');
      expect(result.current.errorMessage).toBe('still not installed');
    });

    it('re-shows the alert when the same failed hand-off is recorded twice', async () => {
      // A frozen clock: the identical result still re-renders and re-shows.
      jest.spyOn(Date, 'now').mockReturnValue(1_000);
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();
      act(() => recordLaunch(queryClient, NOT_INSTALLED_HAND_OFF));
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      act(() => result.current.dismiss());
      expect(result.current.showAlert).toBe(false);

      act(() => recordLaunch(queryClient, { ...NOT_INSTALLED_HAND_OFF }));

      await waitFor(() => expect(result.current.showAlert).toBe(true));
    });

    it('keeps a dismissed hand-off alert hidden when a stale auto-launch resolves', async () => {
      const resolveLaunch = holdLaunch();
      const { result, queryClient } = renderConnectSession();
      await waitFor(() => expect(mockStartSession).toHaveBeenCalled());

      const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
      act(() => recordLaunch(queryClient, NOT_INSTALLED_HAND_OFF));
      await waitFor(() => expect(result.current.showAlert).toBe(true));
      act(() => result.current.dismiss());
      expect(result.current.showAlert).toBe(false);

      now.mockReturnValue(2_000);
      await act(async () => {
        resolveLaunch({
          reachable: true,
          status: 'not-launched',
          requested: 'claude_code_cli',
          error: 'not installed',
        });
      });
      await waitFor(() => expect(result.current.isLaunching).toBe(false));

      expect(result.current.showAlert).toBe(false);
    });

    it('writes nothing when the auto-launch resolves after the agent stopped', async () => {
      const resolveLaunch = holdLaunch();
      const { result, rerender, queryClient } = renderConnectSession();
      await waitFor(() => expect(mockStartSession).toHaveBeenCalled());

      servicesValue = runningConnect({
        selectedService: {
          service_config_id: 'sc-1',
          deploymentStatus: STOPPED,
        },
      });
      rerender();
      await act(async () => {
        resolveLaunch({
          reachable: true,
          status: 'launched',
          harness: 'claude_code_cli',
        });
      });

      expect(
        queryClient.getQueryData(['connectOpenedSession', 'sc-1']),
      ).toBeNull();
      expect(result.current.hasSessionThisRun).toBe(false);
    });

    it('ignores a hand-off from a run that has ended', async () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, rerender, queryClient } = renderConnectSession();
      const runToken = getConnectRunToken(queryClient, 'sc-1');

      servicesValue = runningConnect({
        selectedService: {
          service_config_id: 'sc-1',
          deploymentStatus: STOPPED,
        },
      });
      rerender();
      servicesValue = runningConnect();
      rerender();
      act(() =>
        recordConnectChatLaunch(queryClient, makeConnectChatLaunch(), runToken),
      );

      expect(
        queryClient.getQueryData(['connectSession', 'sc-1']),
      ).toBeUndefined();
      expect(
        queryClient.getQueryData(['connectOpenedSession', 'sc-1']),
      ).toBeNull();
      expect(result.current.hasSessionThisRun).toBe(false);
    });

    it("keeps one instance's session apart from another's", () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();

      act(() =>
        recordConnectChatLaunch(
          queryClient,
          makeConnectChatLaunch(),
          getConnectRunToken(queryClient, 'sc-2'),
        ),
      );

      expect(result.current.hasSessionThisRun).toBe(false);
      expect(
        queryClient.getQueryData(['connectOpenedSession', 'sc-2']),
      ).toEqual({ harness: 'codex_cli' });
    });

    it('keeps the opened session when a later hand-off fails', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'launched',
        harness: 'claude_code_desktop',
      });
      const { result, queryClient } = renderConnectSession();
      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));

      act(() =>
        recordLaunch(queryClient, {
          launched: false,
          requested: 'codex_cli',
          reason: 'not_installed',
          error: 'Codex is not installed',
        }),
      );

      await waitFor(() => expect(result.current.showAlert).toBe(true));
      expect(result.current.hasSessionThisRun).toBe(true);
      expect(result.current.sessionHarness).toBe('claude_code_desktop');
    });

    it("keeps the session through a failed Pause's STOPPING override", async () => {
      const { result, rerender } = renderConnectSession();
      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));

      // the UI's optimistic override; the deployment itself is still running
      servicesValue = {
        ...runningConnect(),
        selectedService: {
          service_config_id: 'sc-1',
          deploymentStatus: MiddlewareDeploymentStatusMap.STOPPING,
        },
      };
      rerender();
      servicesValue = runningConnect();
      rerender();

      expect(result.current.hasSessionThisRun).toBe(true);
      expect(mockStartSession).toHaveBeenCalledTimes(1);
    });

    it('forgets the opened session once the agent stops', async () => {
      const { result, rerender } = renderConnectSession();
      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));

      servicesValue = runningConnect({
        selectedService: {
          service_config_id: 'sc-1',
          deploymentStatus: STOPPED,
        },
      });
      rerender();

      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(false));
    });

    it('takes a hand-off that opened with an unknown harness as opened, not failed', async () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();

      // The reply parser reads a `requested: 'brand_new_tool'` as `'unknown'`.
      act(() =>
        recordLaunch(queryClient, { launched: true, requested: 'unknown' }),
      );

      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));
      expect(result.current.errorKind).toBeNull();
      expect(result.current.showAlert).toBe(false);
      expect(result.current.sessionHarness).toBeUndefined();
    });

    it('names no tool when a hand-off to a tool Pearl does not know fails', async () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();

      act(() =>
        recordLaunch(queryClient, {
          launched: false,
          requested: 'unknown',
          reason: 'install_failed',
        }),
      );

      await waitFor(() =>
        expect(result.current.errorKind).toBe('unknown-tool-failed'),
      );
    });

    it('takes an auto-launch that opened a tool Pearl does not know as opened', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'launched',
        harness: 'brand_new_tool',
        requested: 'brand_new_tool',
      });
      const { result } = renderConnectSession();

      await waitFor(() => expect(result.current.hasSessionThisRun).toBe(true));
      expect(result.current.errorKind).toBeNull();
    });

    it('offers the download when a 2xx names no tool (`requested: null`)', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        requested: null,
      });
      const { result } = renderConnectSession();

      await waitFor(() =>
        expect(result.current.errorKind).toBe('not-installed'),
      );
    });

    it('keeps a failed hand-off as the alert, and an overtaken launch that opened as the session', async () => {
      const resolveLaunch = holdLaunch();
      const { result, queryClient } = renderConnectSession();
      await waitFor(() => expect(mockStartSession).toHaveBeenCalled());

      act(() => recordLaunch(queryClient, NOT_INSTALLED_HAND_OFF));
      await act(async () => {
        resolveLaunch({
          reachable: true,
          status: 'launched',
          harness: 'codex_desktop',
          requested: 'codex_desktop',
        });
      });

      await waitFor(() =>
        expect(result.current.errorKind).toBe('not-installed'),
      );
      expect(result.current.hasSessionThisRun).toBe(true);
      expect(result.current.sessionHarness).toBe('codex_desktop');
    });

    it('names no tool when the auto-launch of a tool Pearl does not know fails', async () => {
      mockStartSession.mockResolvedValue({
        reachable: true,
        status: 'not-launched',
        requested: 'brand_new_tool',
        reason: 'install_failed',
      });
      const { result } = renderConnectSession();

      await waitFor(() =>
        expect(result.current.errorKind).toBe('unknown-tool-failed'),
      );
    });

    it('reads a hand-off that names no tool as an auto-launch 2xx that names none', async () => {
      storeStateValue = { connect: { firstRunCompleted: {} } };
      const { result, queryClient } = renderConnectSession();

      act(() => {
        recordLaunch(queryClient, {
          launched: false,
          error: 'workspace not ready',
        });
      });

      await waitFor(() =>
        expect(result.current.errorKind).toBe('not-installed'),
      );
    });
  });

  describe('first-run gate', () => {
    it('does not launch when storeState is undefined (store not yet hydrated)', () => {
      storeStateValue = undefined;
      renderConnectSession();
      expect(mockStartSession).not.toHaveBeenCalled();
    });

    it('does not launch on first run (firstRunCompleted entry absent)', () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      renderConnectSession();
      expect(mockStartSession).not.toHaveBeenCalled();
    });

    it('showFirstRunModal is true on first run (running + server ready + store hydrated)', () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result } = renderConnectSession();
      expect(result.current.showFirstRunModal).toBe(true);
      expect(result.current.isFirstRun).toBe(true);
    });

    it('showFirstRunModal is false while store is loading', () => {
      storeStateValue = undefined;
      const { result } = renderConnectSession();
      expect(result.current.showFirstRunModal).toBe(false);
      expect(result.current.isFirstRun).toBe(false);
    });

    it('launches on subsequent run (firstRunCompleted[serviceConfigId] is true)', async () => {
      storeStateValue = {
        connect: { firstRunCompleted: { 'sc-1': true }, isInitialFunded: {} },
      };
      renderConnectSession();
      await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));
    });

    it('markFirstRunComplete calls store.set with correct key and merged value', () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result } = renderConnectSession();
      act(() => result.current.markFirstRunComplete());
      expect(mockStoreSet).toHaveBeenCalledWith('connect.firstRunCompleted', {
        'sc-1': true,
      });
    });

    it('does not launch after markFirstRunComplete — the first run launches nothing', async () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result, rerender } = renderConnectSession();
      expect(result.current.showFirstRunModal).toBe(true);

      // CTA fires: the flag is written and the store state updates in place.
      act(() => result.current.markFirstRunComplete());
      storeStateValue = {
        connect: { firstRunCompleted: { 'sc-1': true }, isInitialFunded: {} },
      };
      rerender();

      // The modal goes away, but the run must still not launch a session.
      expect(result.current.showFirstRunModal).toBe(false);
      await waitFor(() => expect(result.current.isFirstRun).toBe(true));
      expect(mockStartSession).not.toHaveBeenCalled();
    });

    it('keeps the first-run status copy for the rest of the run after the CTA', async () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result, rerender } = renderConnectSession();

      act(() => result.current.markFirstRunComplete());
      storeStateValue = {
        connect: { firstRunCompleted: { 'sc-1': true }, isInitialFunded: {} },
      };
      rerender();

      // `isFirstRun` drives the "visit the agent Profile" wording — it must not
      // flip to the subsequent-run copy mid-run.
      expect(result.current.isFirstRun).toBe(true);
    });

    it('auto-launches on the run after a completed first run', async () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result, rerender } = renderConnectSession();
      act(() => result.current.markFirstRunComplete());
      storeStateValue = {
        connect: { firstRunCompleted: { 'sc-1': true }, isInitialFunded: {} },
      };
      rerender();
      expect(mockStartSession).not.toHaveBeenCalled();

      // Agent stops → the latched "suppress" decision is dropped.
      servicesValue = runningConnect({
        selectedService: {
          service_config_id: 'sc-1',
          deploymentStatus: STOPPED,
        },
      });
      rerender();

      // Agent starts again → this run is a subsequent one, so it launches.
      servicesValue = runningConnect();
      rerender();
      await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));
      expect(result.current.isFirstRun).toBe(false);
    });

    it("auto-launches another instance during the first instance's first run", async () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      const { result, rerender } = renderConnectSession();
      act(() => result.current.markFirstRunComplete());
      storeStateValue = {
        connect: {
          firstRunCompleted: { 'sc-1': true, 'sc-2': true },
          isInitialFunded: {},
        },
      };

      servicesValue = runningConnect({
        selectedService: {
          service_config_id: 'sc-2',
          deploymentStatus: DEPLOYED,
        },
      });
      rerender();

      await waitFor(() => expect(mockStartSession).toHaveBeenCalledTimes(1));
    });

    it('does not show the modal without a serviceConfigId — the CTA could not dismiss it', () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      servicesValue = runningConnect({
        selectedService: { deploymentStatus: DEPLOYED },
      });
      const { result } = renderConnectSession();
      expect(result.current.showFirstRunModal).toBe(false);
    });

    it('launches nothing on a retry without a serviceConfigId, though retry runs a disabled query', async () => {
      servicesValue = runningConnect({
        selectedService: { deploymentStatus: DEPLOYED },
      });
      const { result } = renderConnectSession();
      act(() => result.current.retry());
      await waitFor(() =>
        expect(result.current.errorKind).toBe('launch-failed'),
      );
      expect(mockStartSession).not.toHaveBeenCalled();
    });

    it('markFirstRunComplete is a no-op when serviceConfigId is null', () => {
      storeStateValue = { connect: { isInitialFunded: {} } };
      servicesValue = runningConnect({
        selectedService: { deploymentStatus: DEPLOYED },
      });
      const { result } = renderConnectSession();
      act(() => result.current.markFirstRunComplete());
      expect(mockStoreSet).not.toHaveBeenCalled();
    });
  });
});

describe('useEndStoppedConnectRuns', () => {
  const deploymentsAt = (status: MiddlewareDeploymentStatus) =>
    makeConnectDeployment('sc-1', status);
  const [connectService] = deploymentsAt(DEPLOYED).services;

  const renderWatcher = (
    services: unknown[] = [connectService],
    status: MiddlewareDeploymentStatus = DEPLOYED,
  ) => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    queryClient.setQueryData(['connectOpenedSession', 'sc-1'], {
      harness: 'codex_cli',
    });
    servicesValue = { services, allDeployments: { 'sc-1': { status } } };
    const { rerender } = renderHook(() => useEndStoppedConnectRuns(), {
      wrapper,
    });
    return { queryClient, rerender };
  };

  it("ends a stopped run on any page: a restart shows nothing of the old run's session", () => {
    // Home is not mounted: only the app-wide watcher sees the stop.
    const { queryClient, rerender } = renderWatcher();
    const oldRun = getConnectRunToken(queryClient, 'sc-1');
    servicesValue = deploymentsAt(STOPPED);
    rerender();
    servicesValue = deploymentsAt(DEPLOYED);
    rerender();

    expect(
      queryClient.getQueryData(['connectOpenedSession', 'sc-1']),
    ).toBeUndefined();
    recordConnectChatLaunch(queryClient, makeConnectChatLaunch(), oldRun);
    expect(
      queryClient.getQueryData(['connectSession', 'sc-1']),
    ).toBeUndefined();
  });

  it.each([
    ['its deployments entry is missing', { 'sc-1': undefined }],
    ['no deployments are loaded', undefined],
  ])("keeps a running instance's run when %s", (_, allDeployments) => {
    const { queryClient, rerender } = renderWatcher();
    servicesValue = { services: [connectService], allDeployments };
    rerender();
    expect(queryClient.getQueryData(['connectOpenedSession', 'sc-1'])).toEqual({
      harness: 'codex_cli',
    });
  });

  it('ends the run on a quick restart that never shows a stopped status', () => {
    const { queryClient, rerender } = renderWatcher();
    const oldRun = getConnectRunToken(queryClient, 'sc-1');
    const showStatus = (status: MiddlewareDeploymentStatus) => {
      servicesValue = {
        services: [connectService],
        allDeployments: { 'sc-1': { status } },
      };
      rerender();
    };

    showStatus(MiddlewareDeploymentStatusMap.STOPPING);
    expect(getConnectRunToken(queryClient, 'sc-1').run).toBe(oldRun.run + 1);

    showStatus(MiddlewareDeploymentStatusMap.DEPLOYING);
    showStatus(DEPLOYED);
    expect(
      queryClient.getQueryData(['connectOpenedSession', 'sc-1']),
    ).toBeUndefined();
    expect(getConnectRunToken(queryClient, 'sc-1').run).toBe(oldRun.run + 1);
  });

  it("ends nothing when another agent's service stops", () => {
    const traderService = {
      ...connectService,
      service_public_id: AGENT_CONFIG[AgentMap.PredictTrader].servicePublicId,
    };
    const { queryClient, rerender } = renderWatcher([traderService]);
    servicesValue = {
      services: [traderService],
      allDeployments: { 'sc-1': { status: STOPPED } },
    };
    rerender();
    expect(queryClient.getQueryData(['connectOpenedSession', 'sc-1'])).toEqual({
      harness: 'codex_cli',
    });
  });

  it('ends nothing for an instance it never saw running', () => {
    const { queryClient } = renderWatcher([connectService], STOPPED);
    expect(queryClient.getQueryData(['connectOpenedSession', 'sc-1'])).toEqual({
      harness: 'codex_cli',
    });
  });
});
