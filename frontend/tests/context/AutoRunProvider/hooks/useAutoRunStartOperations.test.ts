import { renderHook } from '@testing-library/react';
import { act, useState } from 'react';

import { AGENT_CONFIG } from '../../../../config/agents';
import { AgentMap } from '../../../../constants/agent';
import { MiddlewareDeploymentStatusMap } from '../../../../constants/deployment';
import {
  AutoRunHoldProvider,
  useAutoRunHold,
} from '../../../../context/AutoRunHoldProvider';
import {
  AUTO_RUN_HEALTH_METRIC,
  AUTO_RUN_HELD_REASON,
  AUTO_RUN_START_STATUS,
} from '../../../../context/AutoRunProvider/constants';
import { useAutoRunStartOperations } from '../../../../context/AutoRunProvider/hooks/useAutoRunStartOperations';
import {
  PrestartCheckFailedError,
  runPrestartCheck,
} from '../../../../hooks/useStartService';
import { ServicesService } from '../../../../service/Services';
import { AgentConfig } from '../../../../types/Agent';
import * as delayModule from '../../../../utils/delay';
import {
  SafeCreationError,
  SafeEligibilityError,
} from '../../../../utils/error';
import { BACKUP_SIGNER_STATUS } from '../../../../utils/safe';
import { makeUnheldAutoRunHold } from '../../../helpers/autoRunMocks';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  makeAutoRunAgentMeta,
  makeFailedPrestartCheck,
} from '../../../helpers/factories';
import { createTestQueryClient } from '../../../helpers/queryClient';

jest.mock('../../../../utils/delay', () =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../../../helpers/autoRunMocks').delayMockFactoryWithTimeout(),
);

jest.mock('../../../../service/Services', () => ({
  ServicesService: {
    getDeployment: jest.fn(),
    getPrestartCheck: jest.fn(),
  },
}));

const mockGetDeployment = ServicesService.getDeployment as jest.Mock;
const mockGetPrestartCheck = ServicesService.getPrestartCheck as jest.Mock;

const mockSleepAwareDelay = delayModule.sleepAwareDelay as jest.Mock;
const mockWithTimeout = delayModule.withTimeout as jest.Mock;

const makeHookParams = (
  overrides: Partial<Parameters<typeof useAutoRunStartOperations>[0]> = {},
) => ({
  ...makeUnheldAutoRunHold(),
  enabledRef: { current: true },
  configuredAgents: [
    makeAutoRunAgentMeta(
      AgentMap.PredictTrader,
      AGENT_CONFIG[AgentMap.PredictTrader],
    ),
  ],
  createSafeIfNeeded: jest.fn().mockResolvedValue(undefined),
  startService: jest.fn().mockResolvedValue(undefined),
  waitForBalancesReady: jest.fn().mockResolvedValue(true),
  waitForRunningInstance: jest.fn().mockResolvedValue(true),
  onAutoRunInstanceStarted: jest.fn(),
  onAutoRunStartStateChange: jest.fn(),
  showNotification: jest.fn(),
  notifySkipOnce: jest.fn(),
  recordMetric: jest.fn(),
  logMessage: jest.fn(),
  logVerbose: jest.fn(),
  ...overrides,
});

describe('useAutoRunStartOperations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSleepAwareDelay.mockResolvedValue(true);
    mockWithTimeout.mockImplementation((promise: Promise<unknown>) => promise);
    // Default: deployment not active (BUILT) → forces a real start
    mockGetDeployment.mockResolvedValue({
      status: MiddlewareDeploymentStatusMap.BUILT,
    });
  });

  it('returns ABORTED when disabled before start', async () => {
    const params = makeHookParams({ enabledRef: { current: false } });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.ABORTED);
  });

  it('starts nothing while Auto-run is held', async () => {
    const params = makeHookParams({ isHeld: () => true });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    await expect(
      result.current.startAgentWithRetries(DEFAULT_SERVICE_CONFIG_ID),
    ).resolves.toEqual({
      status: AUTO_RUN_START_STATUS.ABORTED,
      reason: AUTO_RUN_HELD_REASON,
    });
    expect(params.startService).not.toHaveBeenCalled();
    expect(params.logMessage).toHaveBeenCalledWith(
      expect.stringContaining('status=held'),
    );
  });

  it('starts nothing when the hold begins during the last check before the start', async () => {
    let isHeld = false;
    const params = makeHookParams({ isHeld: () => isHeld });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
        {
          isStillDue: async () => {
            isHeld = true;
            return true;
          },
        },
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.ABORTED);
    expect(params.startService).not.toHaveBeenCalled();
  });

  it('lets a hold wait for the running attempt, which is not retried', async () => {
    let failStart: (error: Error) => void = () => {};
    const startService = jest.fn(
      () =>
        new Promise((_, reject) => {
          failStart = reject;
        }),
    );
    const { result } = renderHook(
      () => {
        const autoRunHold = useAutoRunHold();
        const [params] = useState(() =>
          makeHookParams({ ...autoRunHold, startService }),
        );
        return { ...useAutoRunStartOperations(params), autoRunHold };
      },
      { wrapper: AutoRunHoldProvider },
    );

    const start = result.current.startAgentWithRetries(
      DEFAULT_SERVICE_CONFIG_ID,
    );
    await act(async () => {});
    expect(startService).toHaveBeenCalledTimes(1);

    const onHeld = jest.fn();
    result.current.autoRunHold.hold().then(onHeld);
    await act(async () => {});
    expect(onHeld).not.toHaveBeenCalled();

    await act(async () => failStart(new Error('boom')));
    await expect(start).resolves.toEqual({
      status: AUTO_RUN_START_STATUS.ABORTED,
      reason: AUTO_RUN_HELD_REASON,
    });
    expect(onHeld).toHaveBeenCalledTimes(1);
    expect(startService).toHaveBeenCalledTimes(1);
  });

  it('returns AGENT_BLOCKED when agent is not configured', async () => {
    const params = makeHookParams({ configuredAgents: [] });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.AGENT_BLOCKED);
    expect(startResult?.reason).toBe('Not configured');
  });

  it('returns INFRA_FAILED when balance wait fails while still enabled', async () => {
    const params = makeHookParams({
      waitForBalancesReady: jest.fn().mockResolvedValue(false),
    });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    // Transient balance gate must stay continuable so the scanner falls back to
    // other eligible agents rather than pausing the whole rotation.
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
    expect(startResult?.reason).toBe('balances not ready');
  });

  it('returns ABORTED when balance wait fails because auto-run got disabled', async () => {
    const enabledRef = { current: true };
    const params = makeHookParams({
      enabledRef,
      waitForBalancesReady: jest.fn().mockImplementation(async () => {
        enabledRef.current = false;
        return false;
      }),
    });
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.ABORTED);
  });

  it('sends no start request once the agent is no longer due', async () => {
    const params = makeHookParams();
    const isStillDue = jest.fn().mockResolvedValue(false);
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
        { isStillDue },
      );
    });
    expect(isStillDue).toHaveBeenCalled();
    expect(params.startService).not.toHaveBeenCalled();
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.AGENT_BLOCKED);
  });

  it('asks again before each retried start request', async () => {
    const params = makeHookParams({
      startService: jest.fn().mockRejectedValue(new Error('boom')),
    });
    const isStillDue = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValue(false);
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
        { isStillDue },
      );
    });
    expect(params.startService).toHaveBeenCalledTimes(1);
    expect(isStillDue).toHaveBeenCalledTimes(2);
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.AGENT_BLOCKED);
  });

  it('returns STARTED on successful start and deploy confirmation', async () => {
    const params = makeHookParams();
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
    expect(params.onAutoRunInstanceStarted).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
    );
    expect(params.onAutoRunStartStateChange).toHaveBeenCalledWith(true);
  });

  it('returns STARTED immediately when deployment is genuinely active (DEPLOYED)', async () => {
    mockGetDeployment.mockResolvedValue({
      status: MiddlewareDeploymentStatusMap.DEPLOYED,
    });
    const params = makeHookParams();
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
    expect(params.startService).not.toHaveBeenCalled();
    expect(params.onAutoRunInstanceStarted).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
    );
  });

  it('returns INFRA_FAILED after all retries exhausted', async () => {
    const params = makeHookParams({
      waitForRunningInstance: jest.fn().mockResolvedValue(false),
    });
    mockWithTimeout.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
    expect(startResult?.reason).toBe('running timeout');
    expect(params.recordMetric).toHaveBeenCalled();
    expect(params.showNotification).toHaveBeenCalled();
  });

  it('returns ABORTED when disabled during retry loop', async () => {
    const enabledRef = { current: true };
    const params = makeHookParams({
      enabledRef,
      waitForRunningInstance: jest.fn().mockImplementation(async () => {
        enabledRef.current = false;
        return false;
      }),
    });
    mockWithTimeout.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.ABORTED);
  });

  it('calls onAutoRunStartStateChange(false) in finally block', async () => {
    const params = makeHookParams({
      waitForRunningInstance: jest.fn().mockResolvedValue(false),
    });
    mockWithTimeout.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAutoRunStartOperations(params));

    await act(async () => {
      await result.current.startAgentWithRetries(DEFAULT_SERVICE_CONFIG_ID);
    });

    const calls = (params.onAutoRunStartStateChange as jest.Mock).mock.calls;
    expect(calls[0][0]).toBe(true);
    expect(calls[calls.length - 1][0]).toBe(false);
  });

  it('retries with backoff when start throws but eventually fails', async () => {
    mockWithTimeout.mockRejectedValue(new Error('RPC error'));

    const params = makeHookParams();
    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
    expect(mockSleepAwareDelay).toHaveBeenCalled();
  });

  describe('backup wallet error_code on Safe creation', () => {
    const startWith = async (error: Error) => {
      const params = makeHookParams({
        startService: jest.fn().mockRejectedValue(error),
      });
      const { result } = renderHook(() => useAutoRunStartOperations(params));
      let startResult: { status: string; reason?: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      return { params, startResult };
    };

    it.each(['BACKUP_OWNER_NOT_LINKED', 'BACKUP_OWNER_INVALID'] as const)(
      'maps %s to a skipped agent, without retrying',
      async (code) => {
        const { params, startResult } = await startWith(
          new SafeCreationError('refused', code),
        );

        expect(startResult).toEqual({
          status: AUTO_RUN_START_STATUS.AGENT_BLOCKED,
          reason: 'Backup wallet not linked',
        });
        expect(params.startService).toHaveBeenCalledTimes(1);
        expect(mockSleepAwareDelay).not.toHaveBeenCalled();
        expect(params.showNotification).not.toHaveBeenCalled();
        expect(params.notifySkipOnce).toHaveBeenCalledWith(
          DEFAULT_SERVICE_CONFIG_ID,
          'A backup signer is required to create a new safe on the home chain. Please add a backup signer.',
        );
        expect(params.logMessage).toHaveBeenCalledWith(
          expect.stringContaining(`code=${code} error=refused`),
        );
        expect(params.recordMetric).not.toHaveBeenCalled();
      },
    );

    it('maps an owner check failure to skipping this turn only', async () => {
      const { params, startResult } = await startWith(
        new SafeCreationError('rpc', 'BACKUP_OWNER_CHECK_FAILED'),
      );

      expect(startResult).toEqual({
        status: AUTO_RUN_START_STATUS.INFRA_FAILED,
        reason: 'Backup wallet check failed',
      });
      expect(params.startService).toHaveBeenCalledTimes(1);
      expect(mockSleepAwareDelay).not.toHaveBeenCalled();
      expect(params.showNotification).not.toHaveBeenCalled();
      expect(params.notifySkipOnce).not.toHaveBeenCalled();
      expect(params.recordMetric).toHaveBeenCalledWith(
        AUTO_RUN_HEALTH_METRIC.START_ERRORS,
      );
    });

    it('maps an unreadable linked wallet to skipping this turn only', async () => {
      const { startResult } = await startWith(
        new SafeEligibilityError(BACKUP_SIGNER_STATUS.LinkedWalletUnreadable),
      );

      expect(startResult).toEqual({
        status: AUTO_RUN_START_STATUS.INFRA_FAILED,
        reason: 'Backup wallet check failed',
      });
      expect(mockSleepAwareDelay).not.toHaveBeenCalled();
    });

    it('retries any other eligibility stop like a start error', async () => {
      const { startResult } = await startWith(
        new SafeEligibilityError(BACKUP_SIGNER_STATUS.MissingBackupSigner),
      );

      expect(startResult).not.toEqual(
        expect.objectContaining({ reason: 'Backup wallet check failed' }),
      );
      expect(mockSleepAwareDelay).toHaveBeenCalled();
    });

    it('retries a Safe creation error with no code like any start error', async () => {
      const { params, startResult } = await startWith(
        new SafeCreationError('Failed to create safe'),
      );

      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
      expect(mockSleepAwareDelay).toHaveBeenCalled();
      expect(
        (params.startService as jest.Mock).mock.calls.length,
      ).toBeGreaterThan(1);
      expect(params.notifySkipOnce).not.toHaveBeenCalled();
    });
  });

  describe('prestart check', () => {
    it('skips the agent without retrying when its check fails', async () => {
      const params = makeHookParams({
        startService: jest
          .fn()
          .mockRejectedValue(
            new PrestartCheckFailedError(makeFailedPrestartCheck()),
          ),
      });
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string; reason?: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });

      expect(startResult).toEqual({
        status: AUTO_RUN_START_STATUS.AGENT_BLOCKED,
        reason: 'Prestart check failed: polymarket_unreachable',
      });
      expect(params.startService).toHaveBeenCalledTimes(1);
      expect(mockSleepAwareDelay).not.toHaveBeenCalled();
      expect(params.showNotification).not.toHaveBeenCalled();
      const issue = makeFailedPrestartCheck().issues[0];
      expect(params.notifySkipOnce).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        `${issue.title}. ${issue.description}`,
      );
      const calls = (params.onAutoRunStartStateChange as jest.Mock).mock.calls;
      expect(calls[calls.length - 1][0]).toBe(false);
    });

    describe('with the real gate auto-run starts through', () => {
      const runWithAgent = async (
        agentType: typeof AgentMap.PredictTrader | typeof AgentMap.Polystrat,
      ) => {
        mockGetPrestartCheck.mockRejectedValue(new Error('Failed to fetch'));
        const queryClient = createTestQueryClient();
        // The gate useStartService runs, with the config auto-run passes it.
        const startService = jest.fn(
          ({ agentConfig }: { agentConfig: AgentConfig }) =>
            runPrestartCheck(
              queryClient,
              DEFAULT_SERVICE_CONFIG_ID,
              agentConfig,
            ),
        );
        const params = makeHookParams({
          configuredAgents: [
            makeAutoRunAgentMeta(agentType, AGENT_CONFIG[agentType]),
          ],
          startService,
        });
        const { result } = renderHook(() => useAutoRunStartOperations(params));

        let startResult: { status: string; reason?: string } | undefined;
        await act(async () => {
          startResult = await result.current.startAgentWithRetries(
            DEFAULT_SERVICE_CONFIG_ID,
          );
        });
        return { startResult, params, startService };
      };

      it('starts an agent without a prestart check whose check request failed', async () => {
        const consoleSpy = jest
          .spyOn(console, 'error')
          .mockImplementation(() => {});

        const { startResult, params, startService } = await runWithAgent(
          AgentMap.PredictTrader,
        );

        expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
        expect(startService).toHaveBeenCalledTimes(1);
        expect(params.notifySkipOnce).not.toHaveBeenCalled();
        expect(params.recordMetric).not.toHaveBeenCalledWith(
          AUTO_RUN_HEALTH_METRIC.START_ERRORS,
        );
        expect(
          consoleSpy.mock.calls.some(([message]) =>
            String(message).includes('starts anyway'),
          ),
        ).toBe(true);
        consoleSpy.mockRestore();
      });

      it('retries Polystrat whose check request failed, without skipping it', async () => {
        const consoleSpy = jest
          .spyOn(console, 'error')
          .mockImplementation(() => {});

        const { startResult, params, startService } = await runWithAgent(
          AgentMap.Polystrat,
        );

        expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
        expect(startService.mock.calls.length).toBeGreaterThan(1);
        expect(params.notifySkipOnce).not.toHaveBeenCalled();
        consoleSpy.mockRestore();
      });
    });

    it('retries a check that could not complete, like any start error', async () => {
      const params = makeHookParams({
        startService: jest
          .fn()
          .mockRejectedValue(
            new PrestartCheckFailedError({ status: 'error', issues: [] }),
          ),
      });
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string; reason?: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });

      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
      expect(params.notifySkipOnce).not.toHaveBeenCalled();
      expect(mockSleepAwareDelay).toHaveBeenCalled();
      expect(
        (params.startService as jest.Mock).mock.calls.length,
      ).toBeGreaterThan(1);
    });
  });

  it('returns INFRA_FAILED with retry interrupted when sleepAwareDelay returns false but still enabled', async () => {
    const params = makeHookParams({
      waitForRunningInstance: jest.fn().mockResolvedValue(false),
    });
    mockWithTimeout.mockResolvedValue(undefined);
    mockSleepAwareDelay.mockResolvedValue(false);

    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string; reason?: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.INFRA_FAILED);
    expect(startResult?.reason).toBe('retry interrupted');
  });

  it('returns ABORTED when sleepAwareDelay returns false and enabledRef becomes false', async () => {
    const enabledRef = { current: true };
    const params = makeHookParams({
      enabledRef,
      waitForRunningInstance: jest.fn().mockResolvedValue(false),
    });
    mockWithTimeout.mockResolvedValue(undefined);
    mockSleepAwareDelay.mockImplementation(async () => {
      enabledRef.current = false;
      return false;
    });

    const { result } = renderHook(() => useAutoRunStartOperations(params));

    let startResult: { status: string } | undefined;
    await act(async () => {
      startResult = await result.current.startAgentWithRetries(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });
    expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.ABORTED);
  });

  describe('deployment liveness check (OPE-1741 regression)', () => {
    it('falls through to real start when getDeployment returns BUILT (agent stopped)', async () => {
      mockGetDeployment.mockResolvedValue({
        status: MiddlewareDeploymentStatusMap.BUILT,
      });
      const params = makeHookParams();
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
      expect(params.startService).toHaveBeenCalled();
    });

    it('short-circuits when getDeployment confirms DEPLOYED', async () => {
      mockGetDeployment.mockResolvedValue({
        status: MiddlewareDeploymentStatusMap.DEPLOYED,
      });
      const params = makeHookParams();
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
      expect(params.startService).not.toHaveBeenCalled();
      expect(params.onAutoRunInstanceStarted).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });

    it('falls through to real start when getDeployment throws (network error)', async () => {
      mockGetDeployment.mockRejectedValue(new Error('Network error'));
      const params = makeHookParams();
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
      expect(params.startService).toHaveBeenCalled();
    });

    it('short-circuits when getDeployment confirms DEPLOYING (transitional active state)', async () => {
      mockGetDeployment.mockResolvedValue({
        status: MiddlewareDeploymentStatusMap.DEPLOYING,
      });
      const params = makeHookParams();
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
      expect(params.startService).not.toHaveBeenCalled();
    });

    it('falls through to real start when getDeployment returns STOPPING (mid-stop is not running)', async () => {
      // Defends against a narrower variant of the same wedge: if a stop
      // is in flight when the start step probes, the deployment reads
      // STOPPING. Treating that as already-running would skip the start
      // POST entirely and leave nothing running once the stop completes.
      mockGetDeployment.mockResolvedValue({
        status: MiddlewareDeploymentStatusMap.STOPPING,
      });
      const params = makeHookParams();
      const { result } = renderHook(() => useAutoRunStartOperations(params));

      let startResult: { status: string } | undefined;
      await act(async () => {
        startResult = await result.current.startAgentWithRetries(
          DEFAULT_SERVICE_CONFIG_ID,
        );
      });
      expect(startResult?.status).toBe(AUTO_RUN_START_STATUS.STARTED);
      expect(params.startService).toHaveBeenCalled();
    });
  });
});
