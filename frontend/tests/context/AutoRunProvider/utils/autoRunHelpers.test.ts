import { AGENT_CONFIG } from '../../../../config/agents';
import { AgentMap } from '../../../../constants/agent';
import {
  EvmChainIdMap,
  MiddlewareChainMap,
} from '../../../../constants/chains';
import {
  RETIRED_STAKING_PROGRAM_COPY,
  STAKING_PROGRAM_IDS,
} from '../../../../constants/stakingProgram';
import {
  ACTIVITY_GOAL_STALL_SECONDS,
  AUTO_RUN_HEALTH_METRIC,
  ELIGIBILITY_LOADING_REASON,
  ELIGIBILITY_REASON,
  EMPTY_REWARD_POOL_REASON,
  REWARDS_POLL_SECONDS,
  STALL_CLOCK_MAX_READ_GAP_SECONDS,
} from '../../../../context/AutoRunProvider/constants';
import {
  AgentMeta,
  RewardSnapshot,
  StallClock,
} from '../../../../context/AutoRunProvider/types';
import {
  FetchDeployabilityContext,
  fetchDeployabilityForAgent,
  formatEligibilityReason,
  getUsableRewardStatus,
  isOnlyLoadingReason,
  isStakingEpochExpired,
  isStallClockExpired,
  normalizeEligibility,
  refreshRewardsEligibility,
  updateStallClock,
  waitForEligibilityReadyHelper,
} from '../../../../context/AutoRunProvider/utils/autoRunHelpers';
import { ServicesService } from '../../../../service/Services';
import { StakingState } from '../../../../types';
import * as delayModule from '../../../../utils/delay';
import { fetchAgentStakingRewardsInfo } from '../../../../utils/stakingRewards';
import { formatToShortDateTime } from '../../../../utils/time';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  DEFAULT_STAKING_PROGRAM_ID,
  DEFAULT_TS_CHECKPOINT,
  makeActivityGoal,
  makeAutoRunAgentMeta,
  makeStakingRewardsInfo,
} from '../../../helpers/factories';

jest.mock('../../../../service/Services', () => ({
  ServicesService: {
    getAgentPerformance: jest.fn(),
    getStartRequestedAt: jest.fn(),
  },
}));

jest.mock('../../../../utils/stakingRewards', () => ({
  fetchAgentStakingRewardsInfo: jest.fn(),
  // Legacy programs (used in these tests) have no off-chain target, so the
  // derived signal falls back to the on-chain staking KPI.
  getStakingProgramActivityTarget: jest.fn(() => undefined),
  deriveIsEpochTargetMet: (
    info: { isEligibleForRewards: boolean; activityThisEpoch: number },
    activityTarget?: number,
  ) =>
    activityTarget === undefined
      ? info.isEligibleForRewards
      : info.activityThisEpoch >= activityTarget,
}));

jest.mock('../../../../utils/delay', () =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../../../helpers/autoRunMocks').delayMockFactory(),
);

const mockSleepAwareDelay = delayModule.sleepAwareDelay as jest.Mock;

const mockFetchRewards = fetchAgentStakingRewardsInfo as jest.MockedFunction<
  typeof fetchAgentStakingRewardsInfo
>;
const mockGetAgentPerformance =
  ServicesService.getAgentPerformance as jest.Mock;
const mockGetStartRequestedAt =
  ServicesService.getStartRequestedAt as jest.Mock;

/** Agent performance report as the middleware returns it. */
const makePerformance = (activityGoal?: unknown) => ({
  timestamp: null,
  metrics: [],
  last_activity: null,
  agent_behavior: null,
  ...(activityGoal === undefined ? {} : { activity_goal: activityGoal }),
});

/** Matches a stored rewards snapshot by its decision only. */
const withDone = (done: boolean) => expect.objectContaining({ done });

/** A moment inside the epoch opened at `DEFAULT_TS_CHECKPOINT`, in ms. */
const IN_EPOCH_NOW_MS = (DEFAULT_TS_CHECKPOINT + 3_600) * 1000;

/** A stored read of the default instance, inside the current epoch. */
const makeRewardSnapshot = (
  overrides: Partial<RewardSnapshot> = {},
): RewardSnapshot => {
  const { tsCheckpoint, livenessPeriod } = makeStakingRewardsInfo();
  return {
    done: false,
    readAt: IN_EPOCH_NOW_MS,
    stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
    tsCheckpoint,
    livenessPeriod,
    goalUnit: null,
    goalTarget: null,
    goalPeriodStart: null,
    ...overrides,
  };
};

describe('isStakingEpochExpired', () => {
  const makeArgs = (livenessPeriod: unknown, tsCheckpoint: number) =>
    ({ livenessPeriod, tsCheckpoint }) as Parameters<
      typeof isStakingEpochExpired
    >[0];

  it('returns false when livenessPeriod <= 0', () => {
    expect(isStakingEpochExpired(makeArgs(0, 0))).toBe(false);
    expect(isStakingEpochExpired(makeArgs(-1, 0))).toBe(false);
  });

  it('returns true when elapsed time >= livenessPeriod', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isStakingEpochExpired(makeArgs(100, now - 200))).toBe(true);
  });

  it('returns false when elapsed time < livenessPeriod', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isStakingEpochExpired(makeArgs(10000, now - 10))).toBe(false);
  });

  it('returns false (fail closed) when livenessPeriod is malformed', () => {
    expect(isStakingEpochExpired(makeArgs('not-a-number', 0))).toBe(false);
  });
});

describe('formatEligibilityReason', () => {
  it('formats Loading + sub-reason as "Loading: <sub>"', () => {
    expect(
      formatEligibilityReason({
        reason: ELIGIBILITY_REASON.LOADING,
        loadingReason: 'Balances',
      }),
    ).toBe('Loading: Balances');
  });

  it('returns reason directly when not Loading', () => {
    expect(formatEligibilityReason({ reason: 'Low balance' })).toBe(
      'Low balance',
    );
  });

  it('returns Loading without sub-reason when loadingReason is undefined', () => {
    expect(
      formatEligibilityReason({ reason: ELIGIBILITY_REASON.LOADING }),
    ).toBe(ELIGIBILITY_REASON.LOADING);
  });

  it('returns "unknown" when no reason provided', () => {
    expect(formatEligibilityReason({})).toBe('unknown');
  });
});

describe('isOnlyLoadingReason', () => {
  it('returns true when reason is Loading and only sub-reason matches', () => {
    expect(
      isOnlyLoadingReason(
        {
          reason: ELIGIBILITY_REASON.LOADING,
          loadingReason: ELIGIBILITY_LOADING_REASON.BALANCES,
        },
        ELIGIBILITY_LOADING_REASON.BALANCES,
      ),
    ).toBe(true);
  });

  it('returns false when reason is not Loading', () => {
    expect(
      isOnlyLoadingReason(
        { reason: 'Low balance', loadingReason: 'Balances' },
        'Balances',
      ),
    ).toBe(false);
  });

  it('returns false when multiple loading reasons present', () => {
    expect(
      isOnlyLoadingReason(
        { reason: ELIGIBILITY_REASON.LOADING, loadingReason: 'Balances, Safe' },
        'Balances',
      ),
    ).toBe(false);
  });

  it('returns false when loadingReason does not match target', () => {
    expect(
      isOnlyLoadingReason(
        { reason: ELIGIBILITY_REASON.LOADING, loadingReason: 'Safe' },
        ELIGIBILITY_LOADING_REASON.BALANCES,
      ),
    ).toBe(false);
  });

  it('returns false when loadingReason is undefined', () => {
    expect(
      isOnlyLoadingReason(
        { reason: ELIGIBILITY_REASON.LOADING },
        ELIGIBILITY_LOADING_REASON.BALANCES,
      ),
    ).toBe(false);
  });
});

describe('normalizeEligibility', () => {
  const balancesReady = () => ({ ready: true, loading: false });
  const balancesLoading = () => ({ ready: false, loading: true });
  const balancesNotReady = () => ({ ready: false, loading: false });

  it('converts "Another agent running" to transient Loading', () => {
    const result = normalizeEligibility(
      {
        canRun: false,
        reason: ELIGIBILITY_REASON.ANOTHER_AGENT_RUNNING,
      },
      balancesReady,
    );
    expect(result).toEqual({
      canRun: false,
      reason: ELIGIBILITY_REASON.LOADING,
      loadingReason: ELIGIBILITY_REASON.ANOTHER_AGENT_RUNNING,
    });
  });

  it('promotes stale "Loading: Balances" to canRun=true when balances are ready', () => {
    const result = normalizeEligibility(
      {
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
        loadingReason: ELIGIBILITY_LOADING_REASON.BALANCES,
      },
      balancesReady,
    );
    expect(result).toEqual({ canRun: true });
  });

  it('keeps "Loading: Balances" when balances are still loading', () => {
    const eligibility = {
      canRun: false,
      reason: ELIGIBILITY_REASON.LOADING,
      loadingReason: ELIGIBILITY_LOADING_REASON.BALANCES,
    };
    const result = normalizeEligibility(eligibility, balancesLoading);
    expect(result).toBe(eligibility);
  });

  it('keeps "Loading: Balances" when balances not ready and not loading', () => {
    const eligibility = {
      canRun: false,
      reason: ELIGIBILITY_REASON.LOADING,
      loadingReason: ELIGIBILITY_LOADING_REASON.BALANCES,
    };
    const result = normalizeEligibility(eligibility, balancesNotReady);
    expect(result).toBe(eligibility);
  });

  it('passes through non-Loading eligibility unchanged', () => {
    const eligibility = { canRun: false, reason: 'Low balance' };
    const result = normalizeEligibility(eligibility, balancesReady);
    expect(result).toBe(eligibility);
  });

  it('passes through canRun=true eligibility unchanged', () => {
    const eligibility = { canRun: true };
    const result = normalizeEligibility(eligibility, balancesReady);
    expect(result).toBe(eligibility);
  });

  it('does not promote Loading with multiple sub-reasons', () => {
    const eligibility = {
      canRun: false,
      reason: ELIGIBILITY_REASON.LOADING,
      loadingReason: 'Balances, Safe',
    };
    const result = normalizeEligibility(eligibility, balancesReady);
    expect(result).toBe(eligibility);
  });
});

describe('refreshRewardsEligibility', () => {
  const makeParams = (
    overrides: Partial<Parameters<typeof refreshRewardsEligibility>[0]> = {},
  ) => ({
    serviceConfigId: DEFAULT_SERVICE_CONFIG_ID,
    configuredAgents: [
      makeAutoRunAgentMeta(
        AgentMap.PredictTrader,
        AGENT_CONFIG[AgentMap.PredictTrader],
      ),
    ],
    lastRewardsFetchRef: { current: {} },
    stallClockRef: { current: {} as Partial<Record<string, StallClock>> },
    getRewardSnapshot: jest.fn().mockReturnValue(undefined),
    setRewardSnapshot: jest.fn(),
    getObservedGoal: jest.fn().mockReturnValue(undefined),
    logMessage: jest.fn(),
    onRewardsFetchError: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Older agent builds publish no goal block, so the staking KPI decides.
    mockGetAgentPerformance.mockResolvedValue(makePerformance());
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('within the throttle window', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(IN_EPOCH_NOW_MS);
    });

    const makeThrottledParams = (snapshot: RewardSnapshot | undefined) =>
      makeParams({
        lastRewardsFetchRef: {
          current: { [DEFAULT_SERVICE_CONFIG_ID]: IN_EPOCH_NOW_MS - 1_000 },
        },
        getRewardSnapshot: jest.fn().mockReturnValue(snapshot),
      });

    it('keeps a stored true from any earlier read of the open epoch', async () => {
      const params = makeThrottledParams(
        makeRewardSnapshot({ done: true, readAt: IN_EPOCH_NOW_MS - 3_000_000 }),
      );
      const result = await refreshRewardsEligibility(params);
      expect(result).toBe(true);
      expect(params.getRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
      );
      expect(mockFetchRewards).not.toHaveBeenCalled();
    });

    it('answers unknown from a stored true once another goal was seen', async () => {
      const params = makeParams({
        lastRewardsFetchRef: {
          current: { [DEFAULT_SERVICE_CONFIG_ID]: IN_EPOCH_NOW_MS - 1_000 },
        },
        getRewardSnapshot: jest.fn().mockReturnValue(
          makeRewardSnapshot({
            done: true,
            readAt: IN_EPOCH_NOW_MS - 60_000,
            goalUnit: 'trades',
            goalTarget: 8,
            goalPeriodStart: DEFAULT_TS_CHECKPOINT,
          }),
        ),
        getObservedGoal: jest.fn().mockReturnValue({
          goal: makeActivityGoal({ target: 12 }),
          observedAt: IN_EPOCH_NOW_MS - 30_000,
        }),
      });
      const result = await refreshRewardsEligibility(params);
      expect(result).toBeUndefined();
      expect(params.getObservedGoal).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });

    it('answers a recent stored false', async () => {
      const result = await refreshRewardsEligibility(
        makeThrottledParams(
          makeRewardSnapshot({ readAt: IN_EPOCH_NOW_MS - 60_000 }),
        ),
      );
      expect(result).toBe(false);
    });

    it('answers unknown, not false, from a stale stored false', async () => {
      const result = await refreshRewardsEligibility(
        makeThrottledParams(
          makeRewardSnapshot({
            readAt: IN_EPOCH_NOW_MS - (REWARDS_POLL_SECONDS * 1000 + 1),
          }),
        ),
      );
      expect(result).toBeUndefined();
      expect(mockFetchRewards).not.toHaveBeenCalled();
    });

    it('answers unknown when nothing was stored', async () => {
      const result = await refreshRewardsEligibility(
        makeThrottledParams(undefined),
      );
      expect(result).toBeUndefined();
    });

    it('answers unknown for an instance it no longer knows', async () => {
      const params = makeThrottledParams(makeRewardSnapshot({ done: true }));
      const result = await refreshRewardsEligibility({
        ...params,
        configuredAgents: [],
      });
      expect(result).toBeUndefined();
    });
  });

  it('stores every field of a successful read', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(IN_EPOCH_NOW_MS);
    const rewards = makeStakingRewardsInfo({ isEligibleForRewards: true });
    mockFetchRewards.mockResolvedValue(rewards);
    mockGetAgentPerformance.mockResolvedValue(
      makePerformance(makeActivityGoal({ is_met: true, target: 8 })),
    );
    const setRewardSnapshot = jest.fn();

    await refreshRewardsEligibility(makeParams({ setRewardSnapshot }));

    expect(setRewardSnapshot).toHaveBeenCalledTimes(1);
    expect(setRewardSnapshot).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
      expect.objectContaining({
        done: true,
        readAt: IN_EPOCH_NOW_MS,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        tsCheckpoint: DEFAULT_TS_CHECKPOINT,
        livenessPeriod: rewards.livenessPeriod,
        goalUnit: 'trades',
        goalTarget: 8,
        goalPeriodStart: DEFAULT_TS_CHECKPOINT,
      }),
    );
  });

  it('stores null goal fields when the agent publishes no block', async () => {
    mockFetchRewards.mockResolvedValue(
      makeStakingRewardsInfo({ isEligibleForRewards: false }),
    );
    const setRewardSnapshot = jest.fn();

    await refreshRewardsEligibility(makeParams({ setRewardSnapshot }));

    expect(setRewardSnapshot).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
      expect.objectContaining({
        done: false,
        goalUnit: null,
        goalTarget: null,
        goalPeriodStart: null,
      }),
    );
  });

  it('stores nothing when the rewards read fails', async () => {
    mockFetchRewards.mockRejectedValue(new Error('persistent RPC'));
    const setRewardSnapshot = jest.fn();

    const result = await refreshRewardsEligibility(
      makeParams({ setRewardSnapshot }),
    );

    expect(result).toBeUndefined();
    expect(setRewardSnapshot).not.toHaveBeenCalled();
  });

  it('returns undefined when agent not in configuredAgents', async () => {
    const params = makeParams({ configuredAgents: [] });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBeUndefined();
  });

  it('returns undefined when multisig is missing', async () => {
    const params = makeParams({
      configuredAgents: [
        {
          ...makeAutoRunAgentMeta(
            AgentMap.PredictTrader,
            AGENT_CONFIG[AgentMap.PredictTrader],
          ),
          multisig: undefined,
        },
      ],
    });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBeUndefined();
  });

  it('returns undefined when serviceNftTokenId is invalid (-1)', async () => {
    const params = makeParams({
      configuredAgents: [
        {
          ...makeAutoRunAgentMeta(
            AgentMap.PredictTrader,
            AGENT_CONFIG[AgentMap.PredictTrader],
          ),
          serviceNftTokenId: -1,
        },
      ],
    });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBeUndefined();
  });

  it('returns undefined when stakingProgramId is missing', async () => {
    const params = makeParams({
      configuredAgents: [
        {
          ...makeAutoRunAgentMeta(
            AgentMap.PredictTrader,
            AGENT_CONFIG[AgentMap.PredictTrader],
          ),
          stakingProgramId:
            '' as typeof STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3,
        },
      ],
    });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBeUndefined();
  });

  it('fetches and returns true when eligible', async () => {
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: true,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const setRewardSnapshot = jest.fn();
    const params = makeParams({ setRewardSnapshot });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBe(true);
    expect(setRewardSnapshot).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
      withDone(true),
    );
  });

  it('logs the decision inputs (activity / target / epochTargetMet) for diagnosis', async () => {
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: true,
      activityThisEpoch: 4,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const logMessage = jest.fn();
    await refreshRewardsEligibility(makeParams({ logMessage }));
    expect(logMessage).toHaveBeenCalledWith(
      expect.stringContaining('activityThisEpoch=4'),
    );
    expect(logMessage).toHaveBeenCalledWith(
      expect.stringContaining('epochTargetMet=true'),
    );
  });

  it('fetches and returns false when not eligible', async () => {
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: false,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const setRewardSnapshot = jest.fn();
    const params = makeParams({ setRewardSnapshot });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBe(false);
    expect(setRewardSnapshot).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
      withDone(false),
    );
  });

  it('calls onRewardsFetchError when fetchAgentStakingRewardsInfo throws', async () => {
    mockFetchRewards.mockRejectedValue(new Error('RPC timeout'));
    const onRewardsFetchError = jest.fn();
    const params = makeParams({ onRewardsFetchError });
    await refreshRewardsEligibility(params);
    expect(onRewardsFetchError).toHaveBeenCalled();
  });

  it('updates lastRewardsFetchRef timestamp after fetch', async () => {
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: false,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const lastRewardsFetchRef = {
      current: {} as Partial<Record<string, number>>,
    };
    const params = makeParams({ lastRewardsFetchRef });
    await refreshRewardsEligibility(params);
    expect(
      lastRewardsFetchRef.current[DEFAULT_SERVICE_CONFIG_ID],
    ).toBeDefined();
    const after = lastRewardsFetchRef.current[DEFAULT_SERVICE_CONFIG_ID] ?? 0;
    expect(Date.now() - after).toBeLessThan(1000);
  });

  it('uses throttle window from REWARDS_POLL_SECONDS', async () => {
    // Set fetch timestamp to just before throttle window expires
    const almostExpired = Date.now() - (REWARDS_POLL_SECONDS * 1000 - 100);
    const params = makeParams({
      lastRewardsFetchRef: {
        current: { [DEFAULT_SERVICE_CONFIG_ID]: almostExpired },
      },
    });
    await refreshRewardsEligibility(params);
    // Should still be throttled
    expect(mockFetchRewards).not.toHaveBeenCalled();
  });

  it('fetches when throttle window has expired', async () => {
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: false,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const expired = Date.now() - (REWARDS_POLL_SECONDS * 1000 + 100);
    const params = makeParams({
      lastRewardsFetchRef: {
        current: { [DEFAULT_SERVICE_CONFIG_ID]: expired },
      },
    });
    await refreshRewardsEligibility(params);
    expect(mockFetchRewards).toHaveBeenCalled();
  });

  it('overrides isEligibleForRewards=true to false when epoch expired', async () => {
    const now = Math.floor(Date.now() / 1000);
    mockFetchRewards.mockResolvedValue({
      isEligibleForRewards: true,
      livenessPeriod: 100,
      tsCheckpoint: now - 200, // epoch expired
    } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
    const setRewardSnapshot = jest.fn();
    const logMessage = jest.fn();
    const params = makeParams({ setRewardSnapshot, logMessage });
    const result = await refreshRewardsEligibility(params);
    expect(result).toBe(false);
    expect(setRewardSnapshot).toHaveBeenCalledWith(
      DEFAULT_SERVICE_CONFIG_ID,
      withDone(false),
    );
    expect(logMessage).toHaveBeenCalledWith(
      expect.stringContaining('epoch expired'),
    );
  });

  it('returns undefined silently when fetch throws', async () => {
    mockFetchRewards.mockRejectedValue(new Error('network error'));
    const params = makeParams();
    const result = await refreshRewardsEligibility(params);
    expect(result).toBeUndefined();
  });

  describe('RPC retry on transient failure (Change 3)', () => {
    it('retries once and returns value when second attempt succeeds', async () => {
      mockFetchRewards
        .mockRejectedValueOnce(new Error('transient RPC'))
        .mockResolvedValueOnce({
          isEligibleForRewards: true,
        } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const onRewardsFetchError = jest.fn();
      const logMessage = jest.fn();
      const params = makeParams({ onRewardsFetchError, logMessage });

      const result = await refreshRewardsEligibility(params);

      expect(result).toBe(true);
      expect(mockFetchRewards).toHaveBeenCalledTimes(2);
      // Success on retry clears the prior error — no metric or log fired.
      expect(onRewardsFetchError).not.toHaveBeenCalled();
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining('rewards fetch error'),
      );
    });

    it('fires onRewardsFetchError exactly once when both attempts fail', async () => {
      mockFetchRewards.mockRejectedValue(new Error('persistent RPC'));
      const onRewardsFetchError = jest.fn();
      const params = makeParams({ onRewardsFetchError });

      await refreshRewardsEligibility(params);

      expect(mockFetchRewards).toHaveBeenCalledTimes(2);
      expect(onRewardsFetchError).toHaveBeenCalledTimes(1);
    });

    it('bails without retry when sleepAwareDelay returns false', async () => {
      mockFetchRewards.mockResolvedValueOnce(null);
      mockSleepAwareDelay.mockResolvedValueOnce(false);
      const onRewardsFetchError = jest.fn();
      const params = makeParams({ onRewardsFetchError });

      const result = await refreshRewardsEligibility(params);

      expect(result).toBeUndefined();
      // Only the first attempt ran; retry was skipped because wait was interrupted.
      expect(mockFetchRewards).toHaveBeenCalledTimes(1);
      expect(onRewardsFetchError).not.toHaveBeenCalled();
    });

    it('retries when first attempt returns null', async () => {
      mockFetchRewards.mockResolvedValueOnce(null).mockResolvedValueOnce({
        isEligibleForRewards: false,
      } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const params = makeParams();

      const result = await refreshRewardsEligibility(params);

      expect(result).toBe(false);
      expect(mockFetchRewards).toHaveBeenCalledTimes(2);
    });
  });

  describe('stale-true local-activity override (Change 4)', () => {
    const now = Math.floor(Date.now() / 1000);
    const tsCheckpointRecent = now - 50; // 50s ago

    it('overrides stale true to false when idle agent predates last checkpoint', async () => {
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: tsCheckpointRecent,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const setRewardSnapshot = jest.fn();
      const logMessage = jest.fn();
      const params = makeParams({
        // Idle alternate — not currently running.
        runningServiceConfigIdRef: { current: 'sc-other' },
        // Last started long before the checkpoint — stale-true case.
        lastStartedAtRef: {
          current: {
            [DEFAULT_SERVICE_CONFIG_ID]: (tsCheckpointRecent - 100) * 1000,
          },
        },
        setRewardSnapshot,
        logMessage,
      });

      const result = await refreshRewardsEligibility(params);

      expect(result).toBe(false);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        withDone(false),
      );
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining(
          'stale epoch-target-met=true — last local start predates epoch checkpoint',
        ),
      );
    });

    it('does NOT override when the target is the currently-running agent', async () => {
      // Running agent just earned legitimately — its true must pass through
      // unchanged so the rotation trigger fires on the false→true transition.
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: tsCheckpointRecent,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const setRewardSnapshot = jest.fn();
      const params = makeParams({
        runningServiceConfigIdRef: { current: DEFAULT_SERVICE_CONFIG_ID },
        lastStartedAtRef: {
          // Started well before checkpoint (would otherwise match the override).
          current: {
            [DEFAULT_SERVICE_CONFIG_ID]: (tsCheckpointRecent - 100) * 1000,
          },
        },
        setRewardSnapshot,
      });

      const result = await refreshRewardsEligibility(params);

      expect(result).toBe(true);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        withDone(true),
      );
    });

    it('does NOT override when lastStartedAt is at or after tsCheckpoint', async () => {
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: tsCheckpointRecent,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const params = makeParams({
        runningServiceConfigIdRef: { current: 'sc-other' },
        lastStartedAtRef: {
          // Started AFTER last checkpoint — its true reflects current-epoch activity.
          current: {
            [DEFAULT_SERVICE_CONFIG_ID]: (tsCheckpointRecent + 10) * 1000,
          },
        },
      });

      const result = await refreshRewardsEligibility(params);
      expect(result).toBe(true);
    });

    it('does NOT override when refs are not provided (backward compat)', async () => {
      // Legacy callers that don't plumb the new refs still get the old behavior.
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: tsCheckpointRecent,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const params = makeParams();

      const result = await refreshRewardsEligibility(params);
      expect(result).toBe(true);
    });

    it('boundary: tsCheckpoint=0 does NOT trigger the stale-true override path', async () => {
      // tsCheckpointMs = 0; any `lastStartedAt >= 0` so `lastStartedAt < 0` is
      // never true → override never applied. (Another safeguard — epoch-expired
      // — may still set eligible=false; this test specifically asserts that the
      // stale-true override *code path* did not fire)
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: 0,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const logMessage = jest.fn();
      const params = makeParams({
        runningServiceConfigIdRef: { current: 'sc-other' },
        lastStartedAtRef: {
          current: { [DEFAULT_SERVICE_CONFIG_ID]: Date.now() },
        },
        logMessage,
      });

      await refreshRewardsEligibility(params);
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining(
          'stale isEligibleForRewards=true — last local start predates epoch checkpoint',
        ),
      );
    });

    it('boundary: lastStartedAt=0 AND tsCheckpoint=0 does NOT trigger the override (0 < 0 is false)', async () => {
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 3600,
        tsCheckpoint: 0,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const logMessage = jest.fn();
      const params = makeParams({
        runningServiceConfigIdRef: { current: 'sc-other' },
        lastStartedAtRef: { current: {} },
        logMessage,
      });

      await refreshRewardsEligibility(params);
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining(
          'stale isEligibleForRewards=true — last local start predates epoch checkpoint',
        ),
      );
    });

    it('when epoch is expired, epoch-expiry path handles it (override is a no-op because eligible is already false)', async () => {
      // Epoch-expired safeguard sets eligible=false BEFORE the stale-true
      // override check. Asserting on log messages confirms which path fired.
      const ancient = now - 10000;
      mockFetchRewards.mockResolvedValue({
        isEligibleForRewards: true,
        livenessPeriod: 100,
        tsCheckpoint: ancient,
      } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>);
      const logMessage = jest.fn();
      const params = makeParams({
        runningServiceConfigIdRef: { current: 'sc-other' },
        lastStartedAtRef: {
          current: { [DEFAULT_SERVICE_CONFIG_ID]: (ancient - 100) * 1000 },
        },
        logMessage,
      });

      const result = await refreshRewardsEligibility(params);
      expect(result).toBe(false);
      // Epoch-expiry log fired.
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining('epoch expired'),
      );
      // Stale-true override log did NOT fire (guarded by `eligible === true`
      // which is false by the time the override check runs).
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining(
          'stale isEligibleForRewards=true — last local start predates epoch checkpoint',
        ),
      );
    });
  });

  describe('activity goal (both conditions)', () => {
    const stakingMet = {
      isEligibleForRewards: true,
      livenessPeriod: 86_400,
      tsCheckpoint: DEFAULT_TS_CHECKPOINT,
    } as unknown as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>;
    const stakingUnmet = {
      ...stakingMet,
      isEligibleForRewards: false,
    } as Awaited<ReturnType<typeof fetchAgentStakingRewardsInfo>>;

    beforeEach(() => {
      // Keep the epoch open regardless of the fixed checkpoint.
      jest
        .spyOn(Date, 'now')
        .mockReturnValue((DEFAULT_TS_CHECKPOINT + 3_600) * 1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it.each([
      [
        'staking unmet',
        stakingUnmet,
        makeActivityGoal({ is_met: true }),
        false,
      ],
      ['staking met, no block (fallback)', stakingMet, undefined, true],
      [
        'staking met, current goal unmet',
        stakingMet,
        makeActivityGoal(),
        false,
      ],
      [
        'staking met, current goal met',
        stakingMet,
        makeActivityGoal({ is_met: true }),
        true,
      ],
      [
        'staking met, met goal from an earlier epoch',
        stakingMet,
        makeActivityGoal({
          is_met: true,
          period_start: DEFAULT_TS_CHECKPOINT - 86_400,
        }),
        false,
      ],
    ])('%s → done=%s', async (_, rewards, goal, expected) => {
      mockFetchRewards.mockResolvedValue(rewards);
      mockGetAgentPerformance.mockResolvedValue(makePerformance(goal));
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ setRewardSnapshot }),
      );

      expect(result).toBe(expected);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        withDone(expected),
      );
    });

    it('leaves done unknown when the performance fetch fails after the staking KPI is met', async () => {
      mockFetchRewards.mockResolvedValue(stakingMet);
      mockGetAgentPerformance.mockRejectedValue(new Error('backend down'));
      const logMessage = jest.fn();
      const onRewardsFetchError = jest.fn();
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ logMessage, onRewardsFetchError, setRewardSnapshot }),
      );

      expect(result).toBeUndefined();
      expect(setRewardSnapshot).not.toHaveBeenCalled();
      expect(onRewardsFetchError).toHaveBeenCalledTimes(1);
      expect(logMessage).toHaveBeenCalledWith(
        `activity goal fetch error: ${DEFAULT_SERVICE_CONFIG_ID}: Error: backend down`,
      );
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining('goal=unavailable'),
      );
    });

    it('reads the goal before the staking KPI is met and stays working', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(makeActivityGoal({ is_met: true, progress: 8 })),
      );
      const logMessage = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ logMessage }),
      );

      expect(result).toBe(false);
      expect(mockGetAgentPerformance).toHaveBeenCalledTimes(1);
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining('epochTargetMet=false goal=8/8'),
      );
    });

    it('does not read the goal before the staking KPI is met for an agent that cannot report no markets left', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      const logMessage = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({
          configuredAgents: [
            makeAutoRunAgentMeta(
              AgentMap.Polystrat,
              AGENT_CONFIG[AgentMap.Polystrat],
            ),
          ],
          logMessage,
        }),
      );

      expect(result).toBe(false);
      expect(mockGetAgentPerformance).not.toHaveBeenCalled();
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining('epochTargetMet=false goal=unread'),
      );
    });

    it.each([
      ['without the staking KPI', false],
      ['with the staking KPI', true],
    ])(
      'treats a current no_markets_left block as done %s',
      async (_label, kpiMet) => {
        mockFetchRewards.mockResolvedValue(kpiMet ? stakingMet : stakingUnmet);
        mockGetAgentPerformance.mockResolvedValue(
          makePerformance(makeActivityGoal({ no_markets_left: true })),
        );
        const setRewardSnapshot = jest.fn();

        const result = await refreshRewardsEligibility(
          makeParams({ setRewardSnapshot }),
        );

        expect(result).toBe(true);
        expect(setRewardSnapshot).toHaveBeenCalledWith(
          DEFAULT_SERVICE_CONFIG_ID,
          expect.objectContaining({
            done: true,
            noMarketsLeft: true,
            noMarketsStandby: true,
          }),
        );

        // the stored snapshot is reused until no_markets_left changes
        const stored = setRewardSnapshot.mock.calls[0][1];
        const current = {
          stakingProgramId: stored.stakingProgramId,
          nowMs: stored.readAt + 1,
        };
        const seen = (noMarketsLeft: boolean) => ({
          ...current,
          observedGoal: {
            goal: makeActivityGoal({ no_markets_left: noMarketsLeft }),
            observedAt: stored.readAt + 1,
          },
        });
        expect(getUsableRewardStatus(stored, seen(true))).toBe(true);
        expect(getUsableRewardStatus(stored, seen(false))).toBeUndefined();
      },
    );

    it('ignores no_markets_left from an earlier epoch', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(
          makeActivityGoal({
            no_markets_left: true,
            period_start: DEFAULT_TS_CHECKPOINT - 86_400,
          }),
        ),
      );
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ setRewardSnapshot }),
      );

      expect(result).toBe(false);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        expect.not.objectContaining({ noMarketsStandby: true }),
      );
    });

    it('keeps a no-markets done when a later read fails in the same epoch', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockRejectedValue(new Error('boom'));
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({
          setRewardSnapshot,
          getRewardSnapshot: jest.fn().mockReturnValue(
            makeRewardSnapshot({
              done: true,
              noMarketsStandby: true,
              tsCheckpoint: DEFAULT_TS_CHECKPOINT,
              readAt: 0,
            }),
          ),
        }),
      );

      expect(result).toBeUndefined();
      expect(setRewardSnapshot).not.toHaveBeenCalled();
    });

    it('keeps a not-done verdict of this epoch working when the read fails', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockRejectedValue(new Error('boom'));
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({
          setRewardSnapshot,
          getRewardSnapshot: jest.fn().mockReturnValue(
            makeRewardSnapshot({
              done: false,
              tsCheckpoint: DEFAULT_TS_CHECKPOINT,
              readAt: 0,
            }),
          ),
        }),
      );

      expect(result).toBe(false);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        expect.objectContaining({ done: false }),
      );
    });

    it('does not keep a done verdict from an earlier epoch when the read fails', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockRejectedValue(new Error('boom'));
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({
          setRewardSnapshot,
          getRewardSnapshot: jest.fn().mockReturnValue(
            makeRewardSnapshot({
              done: true,
              noMarketsStandby: true,
              tsCheckpoint: DEFAULT_TS_CHECKPOINT - 86_400,
              readAt: 0,
            }),
          ),
        }),
      );

      expect(result).toBe(false);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        expect.objectContaining({ done: false }),
      );
    });

    it('keeps an agent working when the goal read fails before the staking KPI is met', async () => {
      mockFetchRewards.mockResolvedValue(stakingUnmet);
      mockGetAgentPerformance.mockRejectedValue(new Error('boom'));
      const onRewardsFetchError = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ onRewardsFetchError }),
      );

      expect(result).toBe(false);
      expect(onRewardsFetchError).toHaveBeenCalledTimes(1);
    });

    it('logs the validation issues of a malformed block and falls back to the staking KPI', async () => {
      mockFetchRewards.mockResolvedValue(stakingMet);
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance({ ...makeActivityGoal(), is_met: 'yes' }),
      );
      const logMessage = jest.fn();

      const result = await refreshRewardsEligibility(
        makeParams({ logMessage }),
      );

      expect(result).toBe(true);
      expect(logMessage).toHaveBeenCalledWith(
        expect.stringMatching(
          new RegExp(
            `^activity goal malformed: ${DEFAULT_SERVICE_CONFIG_ID}: is_met: `,
          ),
        ),
      );
    });

    it('logs the goal fields alongside the staking inputs', async () => {
      mockFetchRewards.mockResolvedValue(stakingMet);
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(makeActivityGoal({ progress: 3, target: 8 })),
      );
      const logMessage = jest.fn();

      await refreshRewardsEligibility(makeParams({ logMessage }));

      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining(
          'epochTargetMet=true goal=3/8 goalMet=false goalCurrent=true → done=false',
        ),
      );
    });

    it('logs goal=none for agents that publish no block', async () => {
      mockFetchRewards.mockResolvedValue(stakingMet);
      const logMessage = jest.fn();

      await refreshRewardsEligibility(makeParams({ logMessage }));

      expect(logMessage).toHaveBeenCalledWith(
        expect.stringContaining('goal=none → done=true'),
      );
    });
  });

  describe('stalled activity goal', () => {
    const STALL_MS = ACTIVITY_GOAL_STALL_SECONDS * 1000;

    /** Reads the instance after `elapsedMs`, past the throttle window. */
    const readAfter = async (
      elapsedMs: number,
      overrides: Partial<Parameters<typeof refreshRewardsEligibility>[0]>,
    ) => {
      jest.setSystemTime(IN_EPOCH_NOW_MS + elapsedMs);
      return refreshRewardsEligibility(
        makeParams({ lastRewardsFetchRef: { current: {} }, ...overrides }),
      );
    };

    /** Reads once per poll period from 0, then at `elapsedMs`. */
    const readEachPollUntil = async (
      elapsedMs: number,
      overrides: Partial<Parameters<typeof refreshRewardsEligibility>[0]>,
    ) => {
      for (let at = 0; at < elapsedMs; at += REWARDS_POLL_SECONDS * 1000) {
        await readAfter(at, overrides);
      }
      return readAfter(elapsedMs, overrides);
    };

    beforeEach(() => {
      jest.useFakeTimers();
      mockFetchRewards.mockResolvedValue(
        makeStakingRewardsInfo({ isEligibleForRewards: true }),
      );
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(makeActivityGoal({ progress: 3, target: 8 })),
      );
    });

    it('reads a running instance as done once its unmet goal has not moved for the stall period', async () => {
      const stallClockRef = { current: {} };
      const logMessage = jest.fn();
      const setRewardSnapshot = jest.fn();
      const running = {
        runningServiceConfigIdRef: { current: DEFAULT_SERVICE_CONFIG_ID },
        stallClockRef,
        logMessage,
        setRewardSnapshot,
      };

      expect(await readAfter(0, running)).toBe(false);
      expect(await readEachPollUntil(STALL_MS, running)).toBe(true);

      expect(setRewardSnapshot).toHaveBeenLastCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
        withDone(true),
      );
      expect(logMessage).toHaveBeenLastCalledWith(
        expect.stringContaining(
          'goal=3/8 goalMet=false goalCurrent=true → done=true stalled=true',
        ),
      );
    });

    it.each(['stopped', 'clock reset'])(
      'rechecks a stalled agent after %s inside the throttle window',
      async (reason) => {
        let snapshot: RewardSnapshot | undefined;
        const lastRewardsFetchRef = { current: {} };
        const runningServiceConfigIdRef: { current: string | null } = {
          current: DEFAULT_SERVICE_CONFIG_ID,
        };
        const stallClockRef = { current: {} };
        const params = makeParams({
          lastRewardsFetchRef,
          runningServiceConfigIdRef,
          stallClockRef,
          getRewardSnapshot: () => snapshot,
          setRewardSnapshot: (_id, value) => {
            snapshot = value;
          },
        });
        jest.setSystemTime(IN_EPOCH_NOW_MS);
        expect(await refreshRewardsEligibility(params)).toBe(false);
        for (let at = 0; at < STALL_MS; at += REWARDS_POLL_SECONDS * 1000) {
          jest.setSystemTime(IN_EPOCH_NOW_MS + at);
          await refreshRewardsEligibility(params);
        }
        jest.setSystemTime(IN_EPOCH_NOW_MS + STALL_MS);
        expect(await refreshRewardsEligibility(params)).toBe(true);
        jest.setSystemTime(IN_EPOCH_NOW_MS + STALL_MS + 1_000);
        expect(await refreshRewardsEligibility(params)).toBe(true);
        if (reason === 'stopped') runningServiceConfigIdRef.current = null;
        else stallClockRef.current = {};
        jest.setSystemTime(IN_EPOCH_NOW_MS + STALL_MS + 20_000);
        expect(await refreshRewardsEligibility(params)).toBe(false);
      },
    );

    it('is not stalled one second before the stall period ends', async () => {
      const logMessage = jest.fn();
      const running = {
        runningServiceConfigIdRef: { current: DEFAULT_SERVICE_CONFIG_ID },
        stallClockRef: { current: {} },
        logMessage,
      };

      expect(await readEachPollUntil(STALL_MS - 1_000, running)).toBe(false);
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining('stalled=true'),
      );
    });

    it('does not count a gap between reads, such as system sleep, toward a stall', async () => {
      const logMessage = jest.fn();
      const running = {
        runningServiceConfigIdRef: { current: DEFAULT_SERVICE_CONFIG_ID },
        stallClockRef: { current: {} },
        logMessage,
      };

      await readAfter(0, running);
      expect(await readAfter(STALL_MS, running)).toBe(false);
      expect(logMessage).not.toHaveBeenCalledWith(
        expect.stringContaining('stalled=true'),
      );
    });

    it('never stalls an instance that is not running', async () => {
      const stallClockRef = { current: {} };
      const idle = {
        runningServiceConfigIdRef: { current: 'sc-other' },
        stallClockRef,
      };

      await readAfter(0, idle);
      expect(await readAfter(STALL_MS, idle)).toBe(false);
      expect(stallClockRef.current).toEqual({});
    });

    it('drops the clock of a running instance whose staking KPI is not met', async () => {
      const stallClockRef: { current: Partial<Record<string, StallClock>> } = {
        current: {
          [DEFAULT_SERVICE_CONFIG_ID]: {
            since: IN_EPOCH_NOW_MS - STALL_MS,
            readAt: IN_EPOCH_NOW_MS - REWARDS_POLL_SECONDS * 1000,
            progress: 3,
            target: 8,
            periodStart: DEFAULT_TS_CHECKPOINT,
          },
        },
      };
      mockFetchRewards.mockResolvedValue(
        makeStakingRewardsInfo({ isEligibleForRewards: false }),
      );

      const result = await readAfter(0, {
        runningServiceConfigIdRef: { current: DEFAULT_SERVICE_CONFIG_ID },
        stallClockRef,
      });

      expect(result).toBe(false);
      expect(stallClockRef.current).toEqual({});
    });
  });

  describe('agent on minutes per run (Connect, staked or not)', () => {
    const CONNECT_ID = 'sc-connect';
    const startRequestedAtSeconds = 1_800_000_000;
    const connectMeta = {
      ...makeAutoRunAgentMeta(
        AgentMap.Connect,
        AGENT_CONFIG[AgentMap.Connect],
        CONNECT_ID,
      ),
      stakingProgramId: 'no_staking',
    } as AgentMeta;
    // A block written by the process Auto-run started.
    const connectGoal = (
      overrides: Parameters<typeof makeActivityGoal>[0] = {},
    ) =>
      makeActivityGoal({
        unit: 'minutes',
        target: 15,
        progress: 15,
        is_met: true,
        period_start: startRequestedAtSeconds + 3,
        ...overrides,
      });

    const makeConnectParams = (
      overrides: Partial<Parameters<typeof refreshRewardsEligibility>[0]> = {},
    ) =>
      makeParams({
        serviceConfigId: CONNECT_ID,
        configuredAgents: [connectMeta],
        runningServiceConfigIdRef: { current: CONNECT_ID },
        ...overrides,
      });

    beforeEach(() => {
      mockGetStartRequestedAt.mockImplementation((id: string) =>
        id === CONNECT_ID ? startRequestedAtSeconds * 1000 + 999 : undefined,
      );
    });

    it('never reads staking rewards', async () => {
      mockGetAgentPerformance.mockResolvedValue(makePerformance(connectGoal()));
      await refreshRewardsEligibility(makeConnectParams());
      expect(mockFetchRewards).not.toHaveBeenCalled();
    });

    it('stays on minutes per run once the user staked it', async () => {
      const stakedConnect = { ...connectMeta, stakingProgramId: 'connect_i' };
      mockGetAgentPerformance.mockResolvedValue(makePerformance(connectGoal()));

      const result = await refreshRewardsEligibility(
        makeConnectParams({ configuredAgents: [stakedConnect as AgentMeta] }),
      );

      expect(result).toBe(true);
      expect(mockFetchRewards).not.toHaveBeenCalled();
    });

    it('is never done while a staked instance is not running', async () => {
      const stakedConnect = { ...connectMeta, stakingProgramId: 'connect_i' };

      const result = await refreshRewardsEligibility(
        makeConnectParams({
          configuredAgents: [stakedConnect as AgentMeta],
          runningServiceConfigIdRef: { current: null },
        }),
      );

      expect(result).toBe(false);
      expect(mockFetchRewards).not.toHaveBeenCalled();
      expect(mockGetAgentPerformance).not.toHaveBeenCalled();
    });

    it('is done when the running process met its goal', async () => {
      mockGetAgentPerformance.mockResolvedValue(makePerformance(connectGoal()));
      const setRewardSnapshot = jest.fn();

      const result = await refreshRewardsEligibility(
        makeConnectParams({ setRewardSnapshot }),
      );

      expect(result).toBe(true);
      expect(setRewardSnapshot).toHaveBeenCalledWith(
        CONNECT_ID,
        withDone(true),
      );
    });

    it.each([
      [
        'the target was lowered to the progress made',
        connectGoal({ target: 5, progress: 5, is_met: true }),
        true,
      ],
      [
        'the target is 0',
        connectGoal({ target: 0, progress: 0, is_met: true }),
        true,
      ],
      [
        'the goal is not met yet',
        connectGoal({ progress: 4, is_met: false }),
        false,
      ],
      [
        'the target was raised above the progress made',
        connectGoal({ target: 30, progress: 20, is_met: false }),
        false,
      ],
      [
        'the met block was left by the previous process',
        connectGoal({ period_start: startRequestedAtSeconds - 1 }),
        false,
      ],
      ['there is no block', undefined, false],
    ])('when %s, done is %s', async (_, goal, expected) => {
      mockGetAgentPerformance.mockResolvedValue(makePerformance(goal));
      const result = await refreshRewardsEligibility(makeConnectParams());
      expect(result).toBe(expected);
    });

    it('counts a block that opened in the same second as the start request', async () => {
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(connectGoal({ period_start: startRequestedAtSeconds })),
      );
      const result = await refreshRewardsEligibility(makeConnectParams());
      expect(result).toBe(true);
    });

    it('ignores the met block of a process the user stopped before restarting it', async () => {
      // The user's restart is a newer start request than the stopped
      // process's window.
      mockGetStartRequestedAt.mockReturnValue(
        (startRequestedAtSeconds + 900) * 1000,
      );
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(
          connectGoal({ period_start: startRequestedAtSeconds + 600 }),
        ),
      );
      const result = await refreshRewardsEligibility(makeConnectParams());
      expect(result).toBe(false);
    });

    it('counts any met block when no start was requested in this session', async () => {
      mockGetStartRequestedAt.mockReturnValue(undefined);
      mockGetAgentPerformance.mockResolvedValue(
        makePerformance(connectGoal({ period_start: 1 })),
      );
      const result = await refreshRewardsEligibility(makeConnectParams());
      expect(result).toBe(true);
    });

    it('is never done while not running, without fetching or throttling', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(IN_EPOCH_NOW_MS);
      const setRewardSnapshot = jest.fn();
      const lastRewardsFetchRef = {
        current: { [CONNECT_ID]: Date.now() } as Partial<
          Record<string, number>
        >,
      };

      const result = await refreshRewardsEligibility(
        makeConnectParams({
          runningServiceConfigIdRef: { current: 'sc-other' },
          lastRewardsFetchRef,
          setRewardSnapshot,
        }),
      );

      expect(result).toBe(false);
      expect(setRewardSnapshot).toHaveBeenCalledWith(CONNECT_ID, {
        done: false,
        readAt: Date.now(),
        stakingProgramId: 'no_staking',
        tsCheckpoint: 0,
        livenessPeriod: { _isBigNumber: true, _hex: '0x00' },
        goalUnit: null,
        goalTarget: null,
        goalPeriodStart: null,
      });
      expect(mockGetAgentPerformance).not.toHaveBeenCalled();
    });

    it('is not done when the performance fetch fails', async () => {
      mockGetAgentPerformance.mockRejectedValue(new Error('backend down'));
      const onRewardsFetchError = jest.fn();

      const result = await refreshRewardsEligibility(
        makeConnectParams({ onRewardsFetchError }),
      );

      expect(result).toBe(false);
      expect(onRewardsFetchError).toHaveBeenCalledTimes(1);
    });
  });
});

describe('getUsableRewardStatus', () => {
  const current = {
    stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
    nowMs: IN_EPOCH_NOW_MS,
  };
  const pollMs = REWARDS_POLL_SECONDS * 1000;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(IN_EPOCH_NOW_MS);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is unknown without a snapshot', () => {
    expect(getUsableRewardStatus(undefined, current)).toBeUndefined();
  });

  it.each([true, false])(
    'is unknown when the instance moved to another staking program (done=%s)',
    (done) => {
      expect(
        getUsableRewardStatus(
          makeRewardSnapshot({
            done,
            stakingProgramId: STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3,
          }),
          {
            ...current,
            stakingProgramId: STAKING_PROGRAM_IDS.PearlBetaMechMarketplace4,
          },
        ),
      ).toBeUndefined();
    },
  );

  it('keeps a false for the poll interval, inclusive', () => {
    expect(
      getUsableRewardStatus(
        makeRewardSnapshot({ readAt: IN_EPOCH_NOW_MS - pollMs }),
        current,
      ),
    ).toBe(false);
  });

  it('is unknown once a false is older than the poll interval', () => {
    expect(
      getUsableRewardStatus(
        makeRewardSnapshot({ readAt: IN_EPOCH_NOW_MS - pollMs - 1 }),
        current,
      ),
    ).toBeUndefined();
  });

  it('keeps a true at any age while its epoch is open', () => {
    expect(
      getUsableRewardStatus(
        makeRewardSnapshot({ done: true, readAt: IN_EPOCH_NOW_MS - 3_000_000 }),
        current,
      ),
    ).toBe(true);
  });

  describe('a true read with one goal, after another goal was seen', () => {
    const doneWithGoal = makeRewardSnapshot({
      done: true,
      readAt: IN_EPOCH_NOW_MS - 60_000,
      goalUnit: 'trades',
      goalTarget: 8,
      goalPeriodStart: DEFAULT_TS_CHECKPOINT,
    });
    const seenLater = (goal: ReturnType<typeof makeActivityGoal> | null) => ({
      ...current,
      observedGoal: { goal, observedAt: IN_EPOCH_NOW_MS - 1_000 },
    });

    it.each([
      ['target', makeActivityGoal({ target: 12 })],
      ['unit', makeActivityGoal({ unit: 'rounds' })],
      [
        'period start',
        makeActivityGoal({ period_start: DEFAULT_TS_CHECKPOINT + 60 }),
      ],
      ['removal', null],
      ['no-markets', makeActivityGoal({ no_markets_left: true })],
    ])('is unknown after a goal %s change', (_, goal) => {
      expect(
        getUsableRewardStatus(doneWithGoal, seenLater(goal)),
      ).toBeUndefined();
    });

    it.each([
      ['before the goal', { is_met: false }],
      ['after the goal', { is_met: true, progress: 8 }],
    ])(
      'is unknown once a market is back for an agent that had none left, %s',
      (_, goal) => {
        const doneNoMarkets = { ...doneWithGoal, noMarketsLeft: true };
        expect(
          getUsableRewardStatus(
            doneNoMarkets,
            seenLater(makeActivityGoal({ ...goal, no_markets_left: false })),
          ),
        ).toBeUndefined();
        expect(
          getUsableRewardStatus(
            doneNoMarkets,
            seenLater(makeActivityGoal({ ...goal, no_markets_left: true })),
          ),
        ).toBe(true);
      },
    );

    it('keeps the true when the goal seen is the one it was read with', () => {
      expect(
        getUsableRewardStatus(
          doneWithGoal,
          seenLater(makeActivityGoal({ progress: 8, is_met: true })),
        ),
      ).toBe(true);
    });

    it('keeps the true when the other goal was seen before the read', () => {
      expect(
        getUsableRewardStatus(doneWithGoal, {
          ...current,
          observedGoal: {
            goal: makeActivityGoal({ target: 12 }),
            observedAt: doneWithGoal.readAt - 1,
          },
        }),
      ).toBe(true);
    });
  });

  it('is unknown once the epoch of a true has expired', () => {
    expect(
      getUsableRewardStatus(
        makeRewardSnapshot({
          done: true,
          tsCheckpoint: DEFAULT_TS_CHECKPOINT - 86_400,
        }),
        current,
      ),
    ).toBeUndefined();
  });
});

describe('updateStallClock', () => {
  const ID = DEFAULT_SERVICE_CONFIG_ID;
  const STALL_MS = ACTIVITY_GOAL_STALL_SECONDS * 1000;
  const T0 = IN_EPOCH_NOW_MS;
  const qualifying = {
    isRunning: true,
    epochTargetMet: true,
    goal: makeActivityGoal({ progress: 3, target: 8 }),
    tsCheckpoint: DEFAULT_TS_CHECKPOINT,
  };
  const POLL_MS = REWARDS_POLL_SECONDS * 1000;
  const startedClock: StallClock = {
    since: T0,
    readAt: T0,
    progress: 3,
    target: 8,
    periodStart: DEFAULT_TS_CHECKPOINT,
  };
  /** The clock as last read just before `nowMs`, one poll period earlier. */
  const readBefore = (nowMs: number) => ({
    [ID]: { ...startedClock, readAt: nowMs - POLL_MS },
  });

  it('starts a clock on the first read of a running, unmet, current goal', () => {
    const clocks: Partial<Record<string, StallClock>> = {};
    expect(updateStallClock(clocks, ID, { ...qualifying, nowMs: T0 })).toBe(
      false,
    );
    expect(clocks[ID]).toEqual(startedClock);
  });

  it('reports a stall once the goal has not moved for the stall period', () => {
    const clocks = readBefore(T0 + STALL_MS - 1);
    expect(
      updateStallClock(clocks, ID, {
        ...qualifying,
        nowMs: T0 + STALL_MS - 1,
      }),
    ).toBe(false);
    expect(
      updateStallClock(clocks, ID, { ...qualifying, nowMs: T0 + STALL_MS }),
    ).toBe(true);
    expect(clocks[ID]).toEqual({ ...startedClock, readAt: T0 + STALL_MS });
  });

  it('keeps the clock running when only updated_at changes', () => {
    const nowMs = T0 + STALL_MS;
    const clocks = readBefore(nowMs);
    const goal = makeActivityGoal({
      progress: 3,
      target: 8,
      updated_at: DEFAULT_TS_CHECKPOINT + 3_600,
    });
    expect(updateStallClock(clocks, ID, { ...qualifying, goal, nowMs })).toBe(
      true,
    );
    expect(clocks[ID]).toEqual({ ...startedClock, readAt: nowMs });
  });

  it('restarts the clock when the previous read is too old, such as after system sleep', () => {
    const nowMs = T0 + STALL_MS;
    const clocks = {
      [ID]: {
        ...startedClock,
        readAt: nowMs - STALL_CLOCK_MAX_READ_GAP_SECONDS * 1000 - 1,
      },
    };
    expect(updateStallClock(clocks, ID, { ...qualifying, nowMs })).toBe(false);
    expect(clocks[ID]).toEqual({
      ...startedClock,
      since: nowMs,
      readAt: nowMs,
    });
  });

  it.each([
    ['progress', makeActivityGoal({ progress: 4, target: 8 })],
    ['target', makeActivityGoal({ progress: 3, target: 6 })],
    [
      'period start',
      makeActivityGoal({
        progress: 3,
        target: 8,
        period_start: DEFAULT_TS_CHECKPOINT + 10,
      }),
    ],
  ])('restarts the clock when the %s changes', (_, goal) => {
    const nowMs = T0 + STALL_MS;
    const clocks = readBefore(nowMs);
    expect(updateStallClock(clocks, ID, { ...qualifying, goal, nowMs })).toBe(
      false,
    );
    expect(clocks[ID]).toEqual({
      since: nowMs,
      readAt: nowMs,
      progress: goal.progress,
      target: goal.target,
      periodStart: goal.period_start,
    });
  });

  it.each([
    ['the instance is not running', { isRunning: false }],
    ['the staking KPI is not met', { epochTargetMet: false }],
    ['the agent publishes no block', { goal: null }],
    [
      'the goal is met',
      { goal: makeActivityGoal({ progress: 8, target: 8, is_met: true }) },
    ],
    [
      'the block belongs to an earlier epoch',
      {
        goal: makeActivityGoal({
          progress: 3,
          target: 8,
          period_start: DEFAULT_TS_CHECKPOINT - 86_400,
        }),
      },
    ],
  ])('clears the clock when %s', (_, overrides) => {
    const clocks = readBefore(T0 + STALL_MS);
    expect(
      updateStallClock(clocks, ID, {
        ...qualifying,
        ...overrides,
        nowMs: T0 + STALL_MS,
      }),
    ).toBe(false);
    expect(clocks).toEqual({});
  });

  it('leaves the clocks of other instances alone', () => {
    const clocks = { [ID]: { ...startedClock }, 'sc-other': startedClock };
    updateStallClock(clocks, ID, {
      ...qualifying,
      isRunning: false,
      nowMs: T0,
    });
    expect(clocks).toEqual({ 'sc-other': startedClock });
  });
});

describe('isStallClockExpired', () => {
  const STALL_MS = ACTIVITY_GOAL_STALL_SECONDS * 1000;
  const clock: StallClock = {
    since: IN_EPOCH_NOW_MS,
    readAt: IN_EPOCH_NOW_MS + STALL_MS - REWARDS_POLL_SECONDS * 1000,
    progress: 3,
    target: 8,
    periodStart: DEFAULT_TS_CHECKPOINT,
  };

  it('is false without a clock', () => {
    expect(isStallClockExpired(undefined, IN_EPOCH_NOW_MS)).toBe(false);
  });

  it('is false before the stall period ends', () => {
    expect(isStallClockExpired(clock, IN_EPOCH_NOW_MS + STALL_MS - 1)).toBe(
      false,
    );
  });

  it('is true from the end of the stall period', () => {
    expect(isStallClockExpired(clock, IN_EPOCH_NOW_MS + STALL_MS)).toBe(true);
  });

  it('is false once the last read is too old, such as after system sleep', () => {
    expect(
      isStallClockExpired(
        clock,
        clock.readAt + STALL_CLOCK_MAX_READ_GAP_SECONDS * 1000 + 1,
      ),
    ).toBe(false);
  });
});

describe('waitForEligibilityReadyHelper', () => {
  const makeParams = (
    overrides: Partial<
      Parameters<typeof waitForEligibilityReadyHelper>[0]
    > = {},
  ) => ({
    enabledRef: { current: true },
    getSelectedEligibility: jest.fn().mockReturnValue({ canRun: true } as {
      canRun: boolean;
      reason?: string;
      loadingReason?: string;
    }),
    normalizeEligibility: jest
      .fn()
      .mockImplementation(
        (e: { canRun: boolean; reason?: string; loadingReason?: string }) => e,
      ),
    recordMetric: jest.fn(),
    logMessage: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockSleepAwareDelay.mockResolvedValue(true);
  });

  it('returns true immediately when eligibility is not Loading', async () => {
    const params = makeParams();
    const result = await waitForEligibilityReadyHelper(params);
    expect(result).toBe(true);
    expect(mockSleepAwareDelay).not.toHaveBeenCalled();
  });

  it('returns false immediately when auto-run is disabled', async () => {
    const params = makeParams({
      enabledRef: { current: false },
      getSelectedEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
      normalizeEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
    });
    const result = await waitForEligibilityReadyHelper(params);
    expect(result).toBe(false);
    expect(mockSleepAwareDelay).not.toHaveBeenCalled();
  });

  it('returns false on sleep detection (sleepAwareDelay returns false)', async () => {
    mockSleepAwareDelay.mockResolvedValueOnce(false);
    const params = makeParams({
      getSelectedEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
      normalizeEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
    });
    const result = await waitForEligibilityReadyHelper(params);
    expect(result).toBe(false);
    expect(params.recordMetric).not.toHaveBeenCalled();
  });

  it('returns false, records metric, and logs on 60s timeout', async () => {
    const start = 1_000_000;
    const dateNowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValueOnce(start) // startedAt
      .mockReturnValue(start + 61_000); // subsequent calls exceed timeout

    const params = makeParams({
      getSelectedEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
      normalizeEligibility: jest.fn().mockReturnValue({
        canRun: false,
        reason: ELIGIBILITY_REASON.LOADING,
      }),
    });

    const result = await waitForEligibilityReadyHelper(params);
    expect(result).toBe(false);
    expect(params.recordMetric).toHaveBeenCalledWith(
      AUTO_RUN_HEALTH_METRIC.ELIGIBILITY_TIMEOUTS,
    );
    expect(params.logMessage).toHaveBeenCalledWith('eligibility wait timeout');
    dateNowSpy.mockRestore();
  });

  it('polls every 2s until eligibility resolves out of Loading', async () => {
    let pollCount = 0;
    const params = makeParams({
      normalizeEligibility: jest.fn().mockImplementation(() => {
        pollCount += 1;
        // First two polls: still Loading. Third: resolved.
        if (pollCount <= 2) {
          return { canRun: false, reason: ELIGIBILITY_REASON.LOADING };
        }
        return { canRun: true };
      }),
    });

    const result = await waitForEligibilityReadyHelper(params);
    expect(result).toBe(true);
    expect(mockSleepAwareDelay).toHaveBeenCalledTimes(2);
    expect(mockSleepAwareDelay).toHaveBeenCalledWith(2);
  });
});

describe('fetchDeployabilityForAgent', () => {
  const mockGetStakingContractDetails = jest.fn();
  const mockGetServiceStakingDetails = jest.fn();
  const mockReadCurrentStakingProgramByServiceId = jest.fn();

  const makeAgentMeta = (): AgentMeta => {
    const base = makeAutoRunAgentMeta(
      AgentMap.PredictTrader,
      AGENT_CONFIG[AgentMap.PredictTrader],
    );
    return {
      ...base,
      // A live program: the shared default fixture is a retired one.
      stakingProgramId: STAKING_PROGRAM_IDS.OmenstratVIII,
      agentConfig: {
        ...base.agentConfig,
        serviceApi: {
          ...base.agentConfig.serviceApi,
          getStakingContractDetails: mockGetStakingContractDetails,
          getServiceStakingDetails: mockGetServiceStakingDetails,
          getCurrentStakingProgramByServiceIdOrThrow:
            mockReadCurrentStakingProgramByServiceId,
        },
      },
    } as unknown as AgentMeta;
  };

  const makeCtx = (
    overrides: Partial<FetchDeployabilityContext> = {},
  ): FetchDeployabilityContext => ({
    runningServiceConfigId: null,
    canCreateSafeForChain: jest.fn().mockReturnValue({ ok: true }),
    allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(true),
    hasBalancesForServiceConfigId: jest.fn().mockReturnValue(true),
    isInstanceInitiallyFunded: jest.fn().mockReturnValue(true),
    isGeoRestrictedForAgent: jest.fn().mockReturnValue(false),
    isPolySafeService: jest.fn().mockResolvedValue(false),
    logMessage: jest.fn(),
    ...overrides,
  });

  const makeOkStaking = () => ({
    contractDetails: {
      serviceIds: [1, 2],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
    },
    stakingDetails: {
      serviceStakingState: StakingState.Staked,
      serviceStakingStartTime: Math.floor(Date.now() / 1000) - 100,
    },
  });

  // Out of the contract: a retired-program skip then gives the switch copy.
  const setUnstaked = () =>
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.NotStaked,
      serviceStakingStartTime: 0,
    });

  beforeEach(() => {
    jest.clearAllMocks();
    const { contractDetails, stakingDetails } = makeOkStaking();
    mockGetStakingContractDetails.mockResolvedValue(contractDetails);
    mockGetServiceStakingDetails.mockResolvedValue(stakingDetails);
    // Not staked anywhere on-chain: the stored program decides.
    mockReadCurrentStakingProgramByServiceId.mockResolvedValue(null);
  });

  it('returns canRun=true when all checks pass', async () => {
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result).toEqual({ canRun: true, isAgentEvicted: false });
  });

  it.each([
    // A switch PATCH went through, but the service is still staked on the
    // retired program on-chain: skip, as Home does.
    [
      STAKING_PROGRAM_IDS.OmenstratIII,
      STAKING_PROGRAM_IDS.OmenstratVIII,
      false,
      RETIRED_STAKING_PROGRAM_COPY.SWITCH,
    ],
    // Stored on a retired program, but staked on a live one on-chain.
    [
      STAKING_PROGRAM_IDS.OmenstratVIII,
      STAKING_PROGRAM_IDS.OmenstratIII,
      true,
      undefined,
    ],
  ])(
    'decides "retired" from the on-chain program %s over the stored %s',
    async (onChainProgramId, storedProgramId, canRun, reason) => {
      mockReadCurrentStakingProgramByServiceId.mockResolvedValue(
        onChainProgramId,
      );
      if (!canRun) setUnstaked();
      const meta = { ...makeAgentMeta(), stakingProgramId: storedProgramId };

      const result = await fetchDeployabilityForAgent(meta, makeCtx());

      expect(mockReadCurrentStakingProgramByServiceId).toHaveBeenCalledWith(
        meta.serviceNftTokenId,
        meta.chainId,
      );
      expect(result.canRun).toBe(canRun);
      expect(result.reason).toBe(reason);
    },
  );

  it("defers, without falling back to the stored id, when the on-chain program can't be read", async () => {
    // The stored id is live, but the service may still be staked on a retired one.
    mockReadCurrentStakingProgramByServiceId.mockRejectedValue(
      new Error('multicall failed'),
    );
    const ctx = makeCtx();

    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);

    expect(result).toEqual({
      canRun: false,
      reason: 'Staking data unavailable',
      isTransient: true,
    });
    expect(ctx.logMessage).toHaveBeenCalledWith(
      expect.stringContaining('current staking program read failed'),
    );
    expect(mockGetStakingContractDetails).not.toHaveBeenCalled();
  });

  const RETIRED = STAKING_PROGRAM_IDS.OmenstratIII;

  it('skips an unstaked agent on a retired program with the switch copy, reading that program', async () => {
    setUnstaked();
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.SWITCH,
      isAgentEvicted: false,
    });
    expect(mockGetServiceStakingDetails).toHaveBeenCalledWith(
      meta.serviceNftTokenId,
      RETIRED,
      meta.chainId,
    );
  });

  it('skips with the unstaking copy once past the period but still staked', async () => {
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Staked,
      serviceStakingStartTime: Math.floor(Date.now() / 1000) - 90_000,
    });
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result.reason).toBe(RETIRED_STAKING_PROGRAM_COPY.UNSTAKING);
  });

  it('skips with the cooldown copy and end date inside the minimum period, as Home shows', async () => {
    const start = Math.floor(Date.now() / 1000) - 100;
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Staked,
      serviceStakingStartTime: start,
    });
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBeUndefined();
    expect(result.reason).toBe(
      `${RETIRED_STAKING_PROGRAM_COPY.COOLDOWN_PREFIX} ${formatToShortDateTime((start + 86400) * 1000)} (UTC)${RETIRED_STAKING_PROGRAM_COPY.COOLDOWN_SUFFIX}`,
    );
  });

  it("defers with the staking-status copy when the retired program's details can't be read", async () => {
    mockGetServiceStakingDetails.mockRejectedValue(new Error('rpc down'));
    const ctx = makeCtx();
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, ctx);

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.STAKING_DETAILS_UNKNOWN,
      isTransient: true,
    });
    expect(ctx.logMessage).toHaveBeenCalledWith(
      expect.stringContaining('retired-program staking details read failed'),
    );
  });

  it('reports an eviction on a retired program as one to rotate away from, not restart', async () => {
    // Past the period: a live program would report it eligible for a restart.
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: Math.floor(Date.now() / 1000) - 90_000,
    });
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBeUndefined();
    expect(result.isAgentEvicted).toBe(true);
    expect(result.isEligibleAfterEviction).toBe(false);
  });

  it('reports an eviction for a PolySafe on a retired program too, keeping its withdrawal-only copy', async () => {
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: Math.floor(Date.now() / 1000) - 100,
    });
    const meta = {
      ...makeAgentMeta(),
      chainId: EvmChainIdMap.Polygon,
      stakingProgramId: STAKING_PROGRAM_IDS.PolystratII,
    };

    const result = await fetchDeployabilityForAgent(
      meta,
      makeCtx({ isPolySafeService: jest.fn().mockResolvedValue(true) }),
    );

    expect(result.reason).toBe(RETIRED_STAKING_PROGRAM_COPY.WITHDRAWAL_ONLY);
    expect(result.isTransient).toBeUndefined();
    expect(result.isAgentEvicted).toBe(true);
    expect(result.isEligibleAfterEviction).toBe(false);
  });

  it("keeps a PolySafe's withdrawal-only copy, not transient, when its staking details can't be read", async () => {
    mockGetServiceStakingDetails.mockRejectedValue(new Error('rpc down'));
    const meta = {
      ...makeAgentMeta(),
      chainId: EvmChainIdMap.Polygon,
      stakingProgramId: STAKING_PROGRAM_IDS.PolystratII,
    };

    const result = await fetchDeployabilityForAgent(
      meta,
      makeCtx({ isPolySafeService: jest.fn().mockResolvedValue(true) }),
    );

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.WITHDRAWAL_ONLY,
    });
  });

  it('reports no eviction for a retired program it is still staked on', async () => {
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result.isAgentEvicted).toBe(false);
    expect(result.isEligibleAfterEviction).toBeUndefined();
  });

  it('gives the cooldown copy to an agent evicted inside its period', async () => {
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: Math.floor(Date.now() / 1000) - 100,
    });
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result.reason).toEqual(
      expect.stringContaining(RETIRED_STAKING_PROGRAM_COPY.COOLDOWN_PREFIX),
    );
  });

  it('leaves the cooldown exactly at the end of the minimum period', async () => {
    const start = 1_800_000_000;
    const now = jest.spyOn(Date, 'now').mockReturnValue((start + 86400) * 1000);
    try {
      mockGetServiceStakingDetails.mockResolvedValue({
        serviceStakingState: StakingState.Staked,
        serviceStakingStartTime: start,
      });
      const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

      const result = await fetchDeployabilityForAgent(meta, makeCtx());

      expect(result.reason).toBe(RETIRED_STAKING_PROGRAM_COPY.UNSTAKING);
    } finally {
      now.mockRestore();
    }
  });

  it('defers instead of reporting a past cooldown when the contract details are missing', async () => {
    mockGetStakingContractDetails.mockResolvedValue(undefined);
    const meta = { ...makeAgentMeta(), stakingProgramId: RETIRED };

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.STAKING_DETAILS_UNKNOWN,
      isTransient: true,
    });
  });

  it.each([
    [{ isPhasedOut: true }, {}, 'Phased out'],
    [{ isUnderConstruction: true }, {}, 'Under construction'],
    [
      {},
      { runningServiceConfigId: 'another-service' },
      'Another agent running',
    ],
  ])(
    'checks a retired program after the cheap gates (%o, %o)',
    async (agentConfigOverrides, ctxOverrides, reason) => {
      const base = makeAgentMeta();
      const meta = {
        ...base,
        stakingProgramId: RETIRED,
        agentConfig: { ...base.agentConfig, ...agentConfigOverrides },
      } as AgentMeta;

      const result = await fetchDeployabilityForAgent(
        meta,
        makeCtx(ctxOverrides),
      );

      expect(result.reason).toBe(reason);
      expect(mockReadCurrentStakingProgramByServiceId).not.toHaveBeenCalled();
    },
  );

  it.each([
    // Stored on a retired PolySafe program, but the Safe is a standard one
    // (e.g. never staked there): Home shows the switch variant, so must Auto-run.
    [
      STAKING_PROGRAM_IDS.PolystratII,
      false,
      RETIRED_STAKING_PROGRAM_COPY.SWITCH,
    ],
    [
      STAKING_PROGRAM_IDS.PolystratII,
      true,
      RETIRED_STAKING_PROGRAM_COPY.WITHDRAWAL_ONLY,
    ],
    // A retired standard-Safe program: a chain check alone would get this wrong.
    [
      STAKING_PROGRAM_IDS.PolystratIV,
      false,
      RETIRED_STAKING_PROGRAM_COPY.SWITCH,
    ],
  ])(
    'skips a Polygon agent on retired %s with a PolySafe=%s Safe with the matching alert copy',
    async (stakingProgramId, isPolySafe, reason) => {
      setUnstaked();
      const meta = {
        ...makeAgentMeta(),
        chainId: EvmChainIdMap.Polygon,
        stakingProgramId,
      };
      const isPolySafeService = jest.fn().mockResolvedValue(isPolySafe);

      const result = await fetchDeployabilityForAgent(
        meta,
        makeCtx({ isPolySafeService }),
      );

      expect(isPolySafeService).toHaveBeenCalledWith(meta);
      expect(result.canRun).toBe(false);
      expect(result.reason).toBe(reason);
      expect(result.isTransient).toBeUndefined();
    },
  );

  it("skips with the Safe-type copy, transient, when the Safe type can't be read", async () => {
    setUnstaked();
    const meta = {
      ...makeAgentMeta(),
      chainId: EvmChainIdMap.Polygon,
      stakingProgramId: STAKING_PROGRAM_IDS.PolystratII,
    };

    const ctx = makeCtx({
      isPolySafeService: jest.fn().mockRejectedValue(new Error('rpc down')),
    });

    const result = await fetchDeployabilityForAgent(meta, ctx);

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.SAFE_TYPE_UNKNOWN,
      isTransient: true,
      isAgentEvicted: false,
    });
    expect(ctx.logMessage).toHaveBeenCalledWith(
      expect.stringContaining('Safe type read failed for'),
    );
  });

  it('gives the cooldown copy over an unreadable Safe type, as Home does', async () => {
    const meta = {
      ...makeAgentMeta(),
      chainId: EvmChainIdMap.Polygon,
      stakingProgramId: STAKING_PROGRAM_IDS.PolystratIV,
    };

    const result = await fetchDeployabilityForAgent(
      meta,
      makeCtx({
        isPolySafeService: jest.fn().mockRejectedValue(new Error('rpc down')),
      }),
    );

    expect(result.reason).toEqual(
      expect.stringContaining(RETIRED_STAKING_PROGRAM_COPY.COOLDOWN_PREFIX),
    );
    expect(result.isTransient).toBeUndefined();
  });

  it('keeps skipping an agent already started withdrawal-only, now stored as no_staking', async () => {
    const base = makeAgentMeta();
    const meta = {
      ...base,
      chainId: EvmChainIdMap.Polygon,
      stakingProgramId: 'no_staking',
      service: {
        ...base.service,
        home_chain: MiddlewareChainMap.POLYGON,
        chain_configs: {
          [MiddlewareChainMap.POLYGON]: {
            chain_data: { user_params: { staking_program_id: 'no_staking' } },
          },
        },
        env_variables: {
          ...base.service.env_variables,
          DISABLE_TRADING: { value: 'true' },
        },
      },
    } as unknown as AgentMeta;

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result).toEqual({
      canRun: false,
      reason: RETIRED_STAKING_PROGRAM_COPY.WITHDRAWAL_ONLY,
    });
  });

  it('never reads staking details for a no-staking agent', async () => {
    const meta = {
      ...makeAgentMeta(),
      stakingProgramId: 'no_staking',
    } as AgentMeta;
    mockGetServiceStakingDetails.mockRejectedValue(
      new Error('Connect agent does not support staking (no_staking).'),
    );
    // Would defer it as 'Staking data unavailable' if it were read.
    mockReadCurrentStakingProgramByServiceId.mockRejectedValue(
      new Error('multicall failed'),
    );

    const result = await fetchDeployabilityForAgent(meta, makeCtx());

    expect(result).toEqual({ canRun: true });
    expect(mockReadCurrentStakingProgramByServiceId).not.toHaveBeenCalled();
    expect(mockGetServiceStakingDetails).not.toHaveBeenCalled();
    expect(mockGetStakingContractDetails).not.toHaveBeenCalled();
  });

  it.each([
    ['evicted', StakingState.Evicted, 10, 5],
    ['on an empty reward pool', StakingState.Staked, 0, 5],
    ['on a full contract', StakingState.NotStaked, 10, 0],
  ])(
    'runs a staked agent on minutes per run even when %s',
    async (_, serviceStakingState, availableRewards, freeSlots) => {
      const meta = {
        ...makeAgentMeta(),
        agentConfig: {
          ...makeAgentMeta().agentConfig,
          runsOnMinutesPerRun: true,
        },
        stakingProgramId: 'connect_i',
      } as AgentMeta;
      mockGetStakingContractDetails.mockResolvedValue({
        ...makeOkStaking().contractDetails,
        availableRewards,
        maxNumServices: 5,
        serviceIds: Array.from({ length: 5 - freeSlots }, (_, i) => i),
      });
      mockGetServiceStakingDetails.mockResolvedValue({
        serviceStakingState,
        serviceStakingStartTime: Math.floor(Date.now() / 1000) - 100,
      });

      const result = await fetchDeployabilityForAgent(meta, makeCtx());

      expect(result).toEqual({ canRun: true });
      expect(mockGetServiceStakingDetails).not.toHaveBeenCalled();

      // control: the same agent off minutes per run is held by that gate
      const gated = await fetchDeployabilityForAgent(
        {
          ...meta,
          agentConfig: { ...meta.agentConfig, runsOnMinutesPerRun: false },
        } as AgentMeta,
        makeCtx(),
      );
      expect(gated.canRun).toBe(false);
    },
  );

  it('bypasses the another-agent-running gate when asked to ignore it', async () => {
    const ctx = makeCtx({
      runningServiceConfigId: 'sc-running',
      ignoreRunningAgent: true,
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(true);
  });

  it('returns canRun=false isTransient=true when safe is loading', async () => {
    const ctx = makeCtx({
      canCreateSafeForChain: jest
        .fn()
        .mockReturnValue({ ok: false, isLoading: true }),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBe(true);
    expect(result.reason).toMatch(/safe/i);
  });

  it('keeps a waiting Safe check transient under its own reason', async () => {
    const ctx = makeCtx({
      canCreateSafeForChain: jest.fn().mockReturnValue({
        ok: false,
        isLoading: true,
        reason: 'Backup wallet check failed',
      }),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result).toEqual({
      canRun: false,
      reason: 'Backup wallet check failed',
      isTransient: true,
    });
  });

  it('returns canRun=false when safe is not ready', async () => {
    const ctx = makeCtx({
      canCreateSafeForChain: jest
        .fn()
        .mockReturnValue({ ok: false, reason: 'No wallet' }),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('No wallet');
  });

  it('returns canRun=false when agent is under construction', async () => {
    const meta = {
      ...makeAgentMeta(),
      agentConfig: {
        ...makeAgentMeta().agentConfig,
        isUnderConstruction: true,
      },
    };
    const result = await fetchDeployabilityForAgent(meta, makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Under construction');
  });

  it('returns canRun=false when agent is phased out', async () => {
    const meta = {
      ...makeAgentMeta(),
      agentConfig: {
        ...makeAgentMeta().agentConfig,
        isPhasedOut: true,
      },
    };
    const result = await fetchDeployabilityForAgent(meta, makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Phased out');
  });

  it('returns canRun=false when agent is geo-restricted', async () => {
    const meta = {
      ...makeAgentMeta(),
      agentConfig: {
        ...makeAgentMeta().agentConfig,
        isGeoLocationRestricted: true,
      },
    };
    const ctx = makeCtx({
      isGeoRestrictedForAgent: jest.fn().mockReturnValue(true),
    });
    const result = await fetchDeployabilityForAgent(meta, ctx);
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Region restricted');
  });

  it('returns canRun=false isTransient=true when another agent is running', async () => {
    const meta = makeAgentMeta();
    const ctx = makeCtx({ runningServiceConfigId: 'sc-other' });
    const result = await fetchDeployabilityForAgent(meta, ctx);
    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBe(true);
    expect(result.reason).toBe('Another agent running');
  });

  it('returns canRun=true when the running agent is itself', async () => {
    const meta = makeAgentMeta();
    const ctx = makeCtx({ runningServiceConfigId: meta.serviceConfigId });
    const result = await fetchDeployabilityForAgent(meta, ctx);
    expect(result.canRun).toBe(true);
  });

  it('returns canRun=false when no staking slots available and service not staked', async () => {
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1, 2, 3],
      maxNumServices: 3,
      minimumStakingDuration: 86400,
    });
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.NotStaked,
      serviceStakingStartTime: 0,
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('No available slots');
  });

  it('returns canRun=false when agent is evicted and not yet eligible', async () => {
    const now = Math.floor(Date.now() / 1000);
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
    });
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: now - 100, // only 100s since start, min is 86400
    });
    const base = makeAgentMeta();
    const meta = {
      ...base,
      agentConfig: { ...base.agentConfig, canRunWhileEvicted: false },
    };
    const result = await fetchDeployabilityForAgent(meta, makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Evicted');
    expect(result.isAgentEvicted).toBe(true);
    expect(result.isEligibleAfterEviction).toBe(false);
    expect(result.isEvictedRunnable).toBeUndefined();
  });

  describe('an agent that can run evicted, inside its minimum staking period', () => {
    beforeEach(() => {
      const now = Math.floor(Date.now() / 1000);
      mockGetStakingContractDetails.mockResolvedValue({
        serviceIds: [1],
        maxNumServices: 10,
        minimumStakingDuration: 86400,
        availableRewards: 0,
      });
      mockGetServiceStakingDetails.mockResolvedValue({
        serviceStakingState: StakingState.Evicted,
        serviceStakingStartTime: now - 100,
      });
    });

    it('is deferred as runnable evicted, whatever the reward pool', async () => {
      const result = await fetchDeployabilityForAgent(
        makeAgentMeta(),
        makeCtx(),
      );
      expect(result).toEqual(
        expect.objectContaining({
          canRun: false,
          reason: 'Evicted',
          isEvictedRunnable: true,
          isAgentEvicted: true,
          isEligibleAfterEviction: false,
        }),
      );
      expect(result.isEmptyRewardPool).toBeUndefined();
    });

    it('needs no slot on a full contract, since it does not re-stake', async () => {
      const now = Math.floor(Date.now() / 1000);
      mockGetStakingContractDetails.mockResolvedValue({
        serviceIds: [1, 2],
        maxNumServices: 2,
        minimumStakingDuration: 86400,
      });
      mockGetServiceStakingDetails.mockResolvedValue({
        serviceStakingState: StakingState.Evicted,
        serviceStakingStartTime: now - 100,
      });
      const result = await fetchDeployabilityForAgent(
        makeAgentMeta(),
        makeCtx(),
      );
      expect(result.isEvictedRunnable).toBe(true);
      expect(result.reason).toBe('Evicted');
    });

    it('needs a slot when the start could cross the end of the eviction', async () => {
      const now = Math.floor(Date.now() / 1000);
      mockGetStakingContractDetails.mockResolvedValue({
        serviceIds: [1, 2],
        maxNumServices: 2,
        minimumStakingDuration: 86400,
      });
      mockGetServiceStakingDetails.mockResolvedValue({
        serviceStakingState: StakingState.Evicted,
        // ten minutes of the eviction left
        serviceStakingStartTime: now - 86400 + 600,
      });
      const result = await fetchDeployabilityForAgent(
        makeAgentMeta(),
        makeCtx(),
      );
      expect(result.reason).toBe('No available slots');
    });

    it('is still held to the later gates', async () => {
      const ctx = makeCtx({
        allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(false),
      });
      const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
      expect(result.reason).toBe('Low balance');
      expect(result.isEvictedRunnable).toBeUndefined();
    });
  });

  it('returns canRun=true when agent is evicted but minimum duration elapsed', async () => {
    const now = Math.floor(Date.now() / 1000);
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
    });
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: now - 90000, // > 86400s elapsed
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(true);
    expect(result.isAgentEvicted).toBe(true);
    expect(result.isEligibleAfterEviction).toBe(true);
  });

  it('surfaces the eviction facts without changing canRun for a later gate', async () => {
    // `canRun` collapses an evicted-but-recoverable instance into `true`,
    // which is correct for a start decision and useless to the running-instance
    // watchdog. The discriminants must survive whichever gate decides.
    const now = Math.floor(Date.now() / 1000);
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
    });
    mockGetServiceStakingDetails.mockResolvedValue({
      serviceStakingState: StakingState.Evicted,
      serviceStakingStartTime: now - 90000,
    });
    const ctx = makeCtx({
      allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(false),
    });

    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);

    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Low balance');
    expect(result.isAgentEvicted).toBe(true);
    expect(result.isEligibleAfterEviction).toBe(true);
  });

  it('omits the eviction facts when the staking read never happened', async () => {
    // A transient read failure must not be mistaken for "not evicted".
    mockGetStakingContractDetails.mockRejectedValue(new Error('RPC error'));

    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());

    expect(result.isAgentEvicted).toBeUndefined();
    expect(result.isEligibleAfterEviction).toBeUndefined();
  });

  it('returns canRun=false isTransient=true when staking API throws', async () => {
    mockGetStakingContractDetails.mockRejectedValue(new Error('RPC error'));
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBe(true);
    expect(result.reason).toBe('Staking data unavailable');
  });

  it('returns canRun=false when not initially funded', async () => {
    const ctx = makeCtx({
      isInstanceInitiallyFunded: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Unfinished setup');
  });

  it('returns canRun=false isTransient=true when balance data not loaded yet', async () => {
    const ctx = makeCtx({
      hasBalancesForServiceConfigId: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(false);
    expect(result.isTransient).toBe(true);
    expect(result.reason).toBe('Balance data loading');
  });

  it('returns canRun=false when balance is insufficient', async () => {
    const ctx = makeCtx({
      allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe('Low balance');
  });

  it('skips staking API calls when service has no NFT token ID', async () => {
    const meta = { ...makeAgentMeta(), serviceNftTokenId: -1 };
    const result = await fetchDeployabilityForAgent(meta, makeCtx());
    expect(mockGetStakingContractDetails).not.toHaveBeenCalled();
    expect(mockGetServiceStakingDetails).not.toHaveBeenCalled();
    expect(result.canRun).toBe(true);
  });

  it('returns canRun=false when availableRewards is 0 (empty reward pool)', async () => {
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1, 2],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
      availableRewards: 0,
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(false);
    expect(result.reason).toBe(EMPTY_REWARD_POOL_REASON);
    expect(result.isTransient).toBeFalsy();
    // Structured discriminant — the scanner branches on this, not on the copy.
    expect(result.isEmptyRewardPool).toBe(true);
  });

  it('does not set isEmptyRewardPool on other deterministic blocks', async () => {
    const ctx = makeCtx({
      allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.reason).toBe('Low balance');
    expect(result.isEmptyRewardPool).toBeFalsy();
  });

  it('returns canRun=true when availableRewards > 0', async () => {
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1, 2],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
      availableRewards: 10,
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(true);
  });

  it('does NOT block when availableRewards is undefined (makeOkStaking base case)', async () => {
    // makeOkStaking does not include availableRewards → undefined === 0 is false
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), makeCtx());
    expect(result.canRun).toBe(true);
  });

  // The scanner's degraded-mode fallback starts empty-pool candidates without
  // re-running the other gates, which is only sound because the pool check is
  // evaluated last. These two pin that ordering.
  it('reports the funding blocker, not the empty pool, when both apply', async () => {
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1, 2],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
      availableRewards: 0,
    });
    const ctx = makeCtx({
      isInstanceInitiallyFunded: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.reason).toBe('Unfinished setup');
  });

  it('reports the balance blocker, not the empty pool, when both apply', async () => {
    mockGetStakingContractDetails.mockResolvedValue({
      serviceIds: [1, 2],
      maxNumServices: 10,
      minimumStakingDuration: 86400,
      availableRewards: 0,
    });
    const ctx = makeCtx({
      allowStartAgentByServiceConfigId: jest.fn().mockReturnValue(false),
    });
    const result = await fetchDeployabilityForAgent(makeAgentMeta(), ctx);
    expect(result.reason).toBe('Low balance');
  });
});
