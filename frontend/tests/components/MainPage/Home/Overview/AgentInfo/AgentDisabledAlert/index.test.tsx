import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { AgentDisabledAlert } from '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert';
import { EvmChainIdMap } from '../../../../../../../constants/chains';
import { MiddlewareDeploymentStatusMap } from '../../../../../../../constants/deployment';
import {
  useActiveStakingContractDetails,
  useAgentFundingRequests,
  useAgentRunning,
  useCompleteAgentSetup,
  useIsAgentGeoRestricted,
  useIsInitiallyFunded,
  useMasterWalletContext,
  usePageState,
  usePrestartCheck,
  useRetiredProgramStatus,
  useServices,
  useStakingProgram,
} from '../../../../../../../hooks';
import { PrestartCheck } from '../../../../../../../hooks/usePrestartCheck';
import { AgentIssue } from '../../../../../../../types';
import {
  getRetiredProgramStatus,
  RetiredProgramStakingDetails,
  RetiredSafeState,
} from '../../../../../../../utils/stakingProgram';
import {
  makeAgentIssue,
  makeFailedPrestartCheck,
  makeMasterSafe,
} from '../../../../../../helpers/factories';

// ---------------------------------------------------------------------------
// Mocks — every branch is stubbed to a recognisable marker so precedence can be
// asserted by which marker renders.
// ---------------------------------------------------------------------------
jest.mock('../../../../../../../hooks', () => ({
  useActiveStakingContractDetails: jest.fn(),
  useAgentFundingRequests: jest.fn(),
  useAgentRunning: jest.fn(),
  useCompleteAgentSetup: jest.fn(),
  useIsAgentGeoRestricted: jest.fn(),
  useIsInitiallyFunded: jest.fn(),
  useRetiredProgramStatus: jest.fn(),
  useMasterWalletContext: jest.fn(),
  usePageState: jest.fn(),
  usePrestartCheck: jest.fn(),
  useRunsInsideEvictionWindow: jest.requireActual(
    '../../../../../../../hooks/useRunsInsideEvictionWindow',
  ).useRunsInsideEvictionWindow,
  useServices: jest.fn(),
  useStakingProgram: jest.fn(),
  isBlockingStatus: jest.requireActual(
    '../../../../../../../hooks/usePrestartCheck',
  ).isBlockingStatus,
  isPrestartCheckBlocking: jest.requireActual(
    '../../../../../../../hooks/usePrestartCheck',
  ).isPrestartCheckBlocking,
}));

jest.mock('../../../../../../../components/ui', () => ({
  AgentSetupCompleteModal: () => null,
  ContentTransition: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  FinishingSetupModal: () => null,
  MasterSafeCreationFailedModal: () => null,
  useContentTransitionValue: <T,>(value: T) => value,
}));

jest.mock('../../../../../../../components/AgentLowBalanceAlert', () => ({
  AgentLowBalanceAlert: () => <div>low-balance</div>,
}));
jest.mock('../../../../../../../components/NoStakingRewardsAlert', () => ({
  NoStakingRewardsAlert: () => <div>no-rewards</div>,
}));
jest.mock('../../../../../../../components/AgentWallet/types', () => ({
  STEPS: {},
}));

jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentGeoBlockedAlert',
  () => ({
    AgentGeoBlockedAlert: () => <div>geo-blocked</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentIssuesAlert',
  () => ({
    AgentIssuesAlert: ({ issues }: { issues: AgentIssue[] }) => (
      <div>
        {issues
          .map(({ title, description }) => `issue: ${title} / ${description}`)
          .join('\n')}
      </div>
    ),
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentPhasedOutAlert',
  () => ({
    AgentPhasedOutAlert: () => <div>phased-out</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentRunningAlert',
  () => ({
    AgentRunningAlert: () => <div>another-running</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/ContractDeprecatedAlert',
  () => ({
    ContractDeprecatedAlert: () => <div>contract-deprecated</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/RetiredContractAlert',
  () => ({
    RetiredContractAlert: ({
      stakingProgramName,
      state,
    }: {
      stakingProgramName?: string;
      state: {
        kind: string;
        endsAt?: number;
        onRetry?: () => void;
        isRetrying?: boolean;
      };
    }) => (
      <div>
        {`contract-retired: ${stakingProgramName ?? 'unnamed'} ${state.kind}${
          state.kind === 'cooldown' ? ` endsAt=${state.endsAt}` : ''
        }`}
        {state.onRetry && (
          <button onClick={state.onRetry}>
            {state.isRetrying ? 'retrying' : 'retry'}
          </button>
        )}
      </div>
    ),
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/EvictedAlert',
  () => ({
    EvictedAlert: () => <div>evicted-locked</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/MasterEoaLowBalanceAlert',
  () => ({
    MasterEoaLowBalanceAlert: () => <div>master-eoa-low-balance</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/NoSlotsAvailableAlert',
  () => ({
    NoSlotsAvailableAlert: () => <div>no-slots</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/UnderConstructionAlert',
  () => ({
    UnderConstructionAlert: () => <div>under-construction</div>,
  }),
);
jest.mock(
  '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/UnfinishedSetupAlert',
  () => ({
    UnfinishedSetupAlert: () => <div>unfinished-setup</div>,
  }),
);

const mockRefetchMultisigType = jest.fn();
const mockRefetchStakingDetails = jest.fn();

type StakingOverrides = {
  isSelectedStakingContractDetailsLoading?: boolean;
  isAgentEvicted?: boolean;
  isEligibleForStaking?: boolean;
  hasEnoughServiceSlots?: boolean | null;
  isServiceStaked?: boolean;
  stakingDetailsState?: RetiredProgramStakingDetails;
  isSelectedStakingContractDetailsFetching?: boolean;
  evictionExpiresAt?: number;
  availableRewards?: number;
};

const setup = ({
  staking = {},
  agentConfig = {},
  isInitialFunded = true,
  isStoreLoading = false,
  hasHomeChainSafe = true,
  isMasterWalletsLoaded = true,
  isAnotherAgentRunning = false,
  isAgentGeoRestricted = false,
  deprecatedStakingProgram = false,
  retiredStakingProgram = false,
  isWithdrawalOnly = false as boolean | 'unknown',
  hasProgramMeta = true,
  isMultisigTypeError = false,
  isMultisigTypeFetching = false,
  isRunning = false,
  agentIssues,
  prestartCheck,
  isChecking = false,
}: {
  staking?: StakingOverrides;
  agentConfig?: Record<string, unknown>;
  isInitialFunded?: boolean;
  isStoreLoading?: boolean;
  hasHomeChainSafe?: boolean;
  isMasterWalletsLoaded?: boolean;
  isAnotherAgentRunning?: boolean;
  isAgentGeoRestricted?: boolean;
  deprecatedStakingProgram?: boolean;
  retiredStakingProgram?: boolean;
  /** 'unknown': the Safe type is not known yet, so the hook returns undefined. */
  isWithdrawalOnly?: boolean | 'unknown';
  hasProgramMeta?: boolean;
  isMultisigTypeError?: boolean;
  isMultisigTypeFetching?: boolean;
  isRunning?: boolean;
  agentIssues?: AgentIssue[];
  prestartCheck?: PrestartCheck;
  isChecking?: boolean;
} = {}) => {
  const stakingDetailsState: RetiredProgramStakingDetails =
    staking.stakingDetailsState ?? {
      // Staked past its minimum period, as `isServiceStaked` below.
      state: 'loaded',
      placement: 'pastMinimumPeriod',
    };
  (useActiveStakingContractDetails as jest.Mock).mockReturnValue({
    isSelectedStakingContractDetailsLoading: false,
    isAgentEvicted: false,
    isEligibleForStaking: true,
    hasEnoughServiceSlots: true,
    isServiceStaked: true,
    evictionExpiresAt: 1_700_000_000,
    ...staking,
    selectedStakingContractDetails: {
      availableRewards: staking.availableRewards ?? 10,
    },
  });
  (useServices as jest.Mock).mockReturnValue({
    selectedAgentType: 'trader',
    selectedAgentConfig: {
      isPhasedOut: false,
      isUnderConstruction: false,
      isGeoLocationRestricted: false,
      displayName: 'Trader',
      evmHomeChainId: EvmChainIdMap.Gnosis,
      ...agentConfig,
    },
    selectedService: {
      service_config_id: 'sc-1',
      deploymentStatus: isRunning
        ? MiddlewareDeploymentStatusMap.DEPLOYED
        : MiddlewareDeploymentStatusMap.BUILT,
    },
    deploymentDetails: {
      healthcheck: {
        agent_health: agentIssues === undefined ? {} : { issues: agentIssues },
      },
    },
  });
  (usePrestartCheck as jest.Mock).mockReturnValue({
    result: prestartCheck,
    isChecking,
  });
  (useIsInitiallyFunded as jest.Mock).mockReturnValue({
    isInitialFunded: isStoreLoading ? undefined : isInitialFunded,
  });
  const masterSafes = hasHomeChainSafe
    ? [makeMasterSafe(EvmChainIdMap.Gnosis)]
    : [];
  (useMasterWalletContext as jest.Mock).mockReturnValue({
    masterWallets: isMasterWalletsLoaded ? masterSafes : undefined,
    getMasterSafeOf: (chainId: number) =>
      isMasterWalletsLoaded
        ? masterSafes.find((safe) => safe.evmChainId === chainId)
        : undefined,
  });
  (useAgentRunning as jest.Mock).mockReturnValue({ isAnotherAgentRunning });
  (useIsAgentGeoRestricted as jest.Mock).mockReturnValue({
    isAgentGeoRestricted,
  });
  (useStakingProgram as jest.Mock).mockReturnValue({
    selectedStakingProgramMeta: hasProgramMeta
      ? {
          deprecated: deprecatedStakingProgram,
          retired: retiredStakingProgram,
          name: 'Beta 3',
        }
      : null,
  });
  const safeState = ((): RetiredSafeState => {
    if (isWithdrawalOnly === 'unknown') {
      return isMultisigTypeError ? 'error' : 'loading';
    }
    return isWithdrawalOnly ? 'withdrawalOnly' : 'canSwitch';
  })();
  // The real classifier, so these tests pin the alert's mapping of each status.
  (useRetiredProgramStatus as jest.Mock).mockReturnValue({
    status: retiredStakingProgram
      ? getRetiredProgramStatus({
          safeState,
          stakingDetails: stakingDetailsState,
        })
      : null,
    stakingProgramName: hasProgramMeta ? 'Beta 3' : undefined,
    safeTypeRetry: {
      onRetry: mockRefetchMultisigType,
      isRetrying: isMultisigTypeFetching,
    },
    stakingDetailsRetry: {
      onRetry: mockRefetchStakingDetails,
      isRetrying: staking.isSelectedStakingContractDetailsFetching ?? false,
    },
  });
  return render(<AgentDisabledAlert />);
};

describe('AgentDisabledAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (usePageState as jest.Mock).mockReturnValue({ goto: jest.fn() });
    (useAgentFundingRequests as jest.Mock).mockReturnValue({
      agentTokenRequirements: {},
    });
    (useCompleteAgentSetup as jest.Mock).mockReturnValue({
      setupState: {},
      handleCompleteSetup: jest.fn(),
      modalToShow: null,
      dismissModal: jest.fn(),
      handleTryAgain: jest.fn(),
      handleContactSupport: jest.fn(),
    });
  });

  // The recoverable case renders no eviction alert at all: `AgentRunButton`
  // sits directly above this strip, so a stopped agent already shows
  // "Start agent", and auto-run recovers a running one on its own.
  describe('recoverable eviction', () => {
    it('renders only the low-balance alerts, no eviction alert', () => {
      setup({ staking: { isAgentEvicted: true, isEligibleForStaking: true } });

      expect(screen.getByText('low-balance')).toBeInTheDocument();
      expect(screen.getByText('master-eoa-low-balance')).toBeInTheDocument();
      expect(screen.queryByText('evicted-locked')).not.toBeInTheDocument();
    });

    it('still surfaces an empty reward pool', () => {
      setup({
        staking: {
          isAgentEvicted: true,
          isEligibleForStaking: true,
          availableRewards: 0,
        },
      });

      expect(screen.getByText('no-rewards')).toBeInTheDocument();
    });
  });

  describe('un-recoverable eviction', () => {
    it('pre-empts the low-balance alerts', () => {
      setup({ staking: { isAgentEvicted: true, isEligibleForStaking: false } });

      expect(screen.getByText('evicted-locked')).toBeInTheDocument();
      expect(screen.queryByText('low-balance')).not.toBeInTheDocument();
    });

    it('keeps the funding alerts under the banner of an agent that can run evicted', () => {
      setup({
        staking: {
          isAgentEvicted: true,
          isEligibleForStaking: false,
          availableRewards: 0,
        },
        agentConfig: { canRunWhileEvicted: true },
      });

      expect(screen.getByText('evicted-locked')).toBeInTheDocument();
      expect(screen.getByText('low-balance')).toBeInTheDocument();
      // An evicted agent earns nothing, so an empty pool is not news.
      expect(screen.queryByText('no-rewards')).not.toBeInTheDocument();
    });

    it.each([
      ['evicted with a day left', true, 86_400, 'evicted-locked', 'no-slots'],
      [
        'evicted inside the start margin',
        true,
        10 * 60,
        'no-slots',
        'evicted-locked',
      ],
      ['evicted past its window', true, -60, 'no-slots', 'evicted-locked'],
      ['not evicted', false, 86_400, 'no-slots', 'evicted-locked'],
    ])(
      'on a full contract, an agent that can run evicted and is %s shows %s',
      (_, isAgentEvicted, secondsLeft, shown, hidden) => {
        setup({
          staking: {
            isAgentEvicted,
            isEligibleForStaking: false,
            evictionExpiresAt: Math.round(Date.now() / 1000) + secondsLeft,
            isServiceStaked: false,
            hasEnoughServiceSlots: false,
          },
          agentConfig: { canRunWhileEvicted: true },
        });

        expect(screen.getByText(shown)).toBeInTheDocument();
        expect(screen.queryByText(hidden)).not.toBeInTheDocument();
      },
    );

    // A half-loaded `hasEnoughRewardsAndSlots` forces `isEligibleForStaking`
    // false, which would flash "evicted until <date>" at someone who can
    // re-stake right now.
    it('does not render while staking details are still loading', () => {
      setup({
        staking: {
          isSelectedStakingContractDetailsLoading: true,
          isAgentEvicted: true,
          isEligibleForStaking: false,
        },
      });

      expect(screen.queryByText('evicted-locked')).not.toBeInTheDocument();
    });
  });

  describe('unfinished setup without a home-chain Pearl Safe', () => {
    it('shows the unfinished-setup alert even when initially funded', () => {
      setup({ isInitialFunded: true, hasHomeChainSafe: false });

      expect(screen.getByText('unfinished-setup')).toBeInTheDocument();
      expect(screen.queryByText('low-balance')).not.toBeInTheDocument();
      expect(useCompleteAgentSetup).toHaveBeenLastCalledWith(true);
    });

    it('waits for master wallets to load before showing it', () => {
      setup({
        isInitialFunded: true,
        hasHomeChainSafe: false,
        isMasterWalletsLoaded: false,
      });

      expect(screen.queryByText('unfinished-setup')).not.toBeInTheDocument();
      expect(useCompleteAgentSetup).toHaveBeenLastCalledWith(false);
    });

    it('does not show it when the home chain has a Pearl Safe', () => {
      setup({ isInitialFunded: true, hasHomeChainSafe: true });

      expect(screen.queryByText('unfinished-setup')).not.toBeInTheDocument();
      expect(useCompleteAgentSetup).toHaveBeenLastCalledWith(false);
    });

    it('still shows it while the store is loading', () => {
      setup({ isStoreLoading: true, hasHomeChainSafe: true });

      expect(screen.getByText('unfinished-setup')).toBeInTheDocument();
      expect(useCompleteAgentSetup).toHaveBeenLastCalledWith(false);
    });

    it.each([
      ['phased-out', { agentConfig: { isPhasedOut: true } }],
      [
        'geo-blocked',
        {
          agentConfig: { isGeoLocationRestricted: true },
          isAgentGeoRestricted: true,
        },
      ],
      ['under-construction', { agentConfig: { isUnderConstruction: true } }],
    ])('comes after the %s alert', (expected, overrides) => {
      setup({ ...overrides, isInitialFunded: true, hasHomeChainSafe: false });

      expect(screen.getByText(expected)).toBeInTheDocument();
      expect(screen.queryByText('unfinished-setup')).not.toBeInTheDocument();
    });
  });

  describe('agent issues', () => {
    const issue = makeAgentIssue({ since: 1700000000 });

    it("shows a running agent's issues as the agent wrote them", () => {
      setup({ isRunning: true, agentIssues: [issue] });

      expect(
        screen.getByText(`issue: ${issue.title} / ${issue.description}`),
      ).toBeInTheDocument();
      expect(screen.queryByText('low-balance')).not.toBeInTheDocument();
    });

    it.each([
      ['under construction', { agentConfig: { isUnderConstruction: true } }],
      ['another agent running', { isAnotherAgentRunning: true }],
      ['a deprecated contract', { deprecatedStakingProgram: true }],
      [
        'an eviction',
        { staking: { isAgentEvicted: true, isEligibleForStaking: false } },
      ],
    ])('wins over %s', (_, overrides) => {
      setup({ ...overrides, isRunning: true, agentIssues: [issue] });

      expect(
        screen.getByText(`issue: ${issue.title} / ${issue.description}`),
      ).toBeInTheDocument();
    });

    it('gives way to a region block', () => {
      setup({
        agentConfig: { isGeoLocationRestricted: true },
        isAgentGeoRestricted: true,
        isRunning: true,
        agentIssues: [issue],
      });

      expect(screen.getByText('geo-blocked')).toBeInTheDocument();
      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
    });

    it.each([
      ['an agent that reports none', { isRunning: true, agentIssues: [] }],
      ['an agent that does not report them', { isRunning: true }],
      ['a stopped agent', { isRunning: false, agentIssues: [issue] }],
    ])('shows nothing for %s', (_, overrides) => {
      setup(overrides);

      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
      expect(screen.getByText('low-balance')).toBeInTheDocument();
    });
  });

  describe('prestart check of the last start', () => {
    const issue = makeAgentIssue();

    it('shows the issues of a failed check', () => {
      setup({ prestartCheck: makeFailedPrestartCheck([issue]) });

      expect(
        screen.getByText(`issue: ${issue.title} / ${issue.description}`),
      ).toBeInTheDocument();
      expect(screen.queryByText('low-balance')).not.toBeInTheDocument();
    });

    const POLYSTRAT = { displayName: 'Polystrat', hasPrestartCheck: true };

    it.each([
      [
        'a check that did not complete',
        { status: 'error', issues: [] } as PrestartCheck,
      ],
      [
        'a check request that failed',
        {
          status: 'error',
          issues: [],
          detail: 'Failed to fetch',
        } as PrestartCheck,
      ],
    ])(
      'shows that Pearl could not finish the check, for %s of Polystrat',
      (_, prestartCheck) => {
        setup({ agentConfig: POLYSTRAT, prestartCheck });

        expect(
          screen.getByText(
            "issue: Couldn't finish the check / Pearl couldn't finish checking whether Polystrat can reach Polymarket. Try starting the agent again. If this keeps happening, contact support.",
          ),
        ).toBeInTheDocument();
        expect(
          screen.queryByText(/internet connection/),
        ).not.toBeInTheDocument();
      },
    );

    it('shows no banner for an unfinished check of an agent without a prestart check', () => {
      setup({
        agentConfig: { hasPrestartCheck: false },
        prestartCheck: {
          status: 'error',
          issues: [],
          detail: 'Failed to fetch',
        },
      });

      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Polymarket/)).not.toBeInTheDocument();
      expect(screen.getByText('low-balance')).toBeInTheDocument();
    });

    it.each(['passed', 'not_supported'] as const)(
      'shows nothing after a %s check',
      (status) => {
        setup({ prestartCheck: { status, issues: [] } });

        expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
      },
    );

    it('hides the last result while the next start re-runs the check', () => {
      setup({
        isChecking: true,
        prestartCheck: makeFailedPrestartCheck([issue]),
      });

      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
    });

    it('shows nothing once the agent runs', () => {
      setup({
        isRunning: true,
        prestartCheck: makeFailedPrestartCheck([issue]),
      });

      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
    });

    it.each([
      ['under construction', { agentConfig: { isUnderConstruction: true } }],
      ['unfinished setup', { isInitialFunded: false }],
      ['another agent running', { isAnotherAgentRunning: true }],
      ['a deprecated contract', { deprecatedStakingProgram: true }],
      [
        'no free slots',
        { staking: { isServiceStaked: false, hasEnoughServiceSlots: false } },
      ],
      [
        'an eviction',
        { staking: { isAgentEvicted: true, isEligibleForStaking: false } },
      ],
    ])('wins over %s', (_, overrides) => {
      setup({
        ...overrides,
        prestartCheck: makeFailedPrestartCheck([issue]),
      });

      expect(
        screen.getByText(`issue: ${issue.title} / ${issue.description}`),
      ).toBeInTheDocument();
    });

    it('gives way to a region block', () => {
      setup({
        agentConfig: { isGeoLocationRestricted: true },
        isAgentGeoRestricted: true,
        prestartCheck: makeFailedPrestartCheck([issue]),
      });

      expect(screen.getByText('geo-blocked')).toBeInTheDocument();
      expect(screen.queryByText(/^issue:/)).not.toBeInTheDocument();
    });
  });

  describe('retired staking program', () => {
    const retiredAlert = (variant: string, name = 'Beta 3') =>
      screen.getByText(`contract-retired: ${name} ${variant}`);

    const UNSTAKED = {
      isServiceStaked: false,
      stakingDetailsState: {
        state: 'loaded',
        placement: 'outOfContract',
      } as RetiredProgramStakingDetails,
    };
    const inMinimumPeriod = (
      cooldownEndsAt = 1_800_000_000,
    ): RetiredProgramStakingDetails => ({
      state: 'loaded',
      placement: 'inMinimumPeriod',
      cooldownEndsAt,
    });

    it('pre-empts no-slots, eviction, empty-pool and agent low-balance alerts, keeping the Master EOA one', () => {
      setup({
        retiredStakingProgram: true,
        deprecatedStakingProgram: true,
        staking: {
          isServiceStaked: false,
          hasEnoughServiceSlots: false,
          isAgentEvicted: true,
          isEligibleForStaking: false,
          availableRewards: 0,
        },
      });

      expect(retiredAlert('awaitingUnstake')).toBeInTheDocument();
      expect(screen.getByText('master-eoa-low-balance')).toBeInTheDocument();
      for (const marker of [
        'contract-deprecated',
        'no-slots',
        'evicted',
        'no-rewards',
        'low-balance',
      ]) {
        expect(screen.queryByText(marker)).not.toBeInTheDocument();
      }
    });

    it('passes the end of the minimum staking period while the agent is inside it', () => {
      setup({
        retiredStakingProgram: true,
        staking: { stakingDetailsState: inMinimumPeriod() },
      });

      expect(retiredAlert('cooldown endsAt=1800000000')).toBeInTheDocument();
    });

    it('offers no switch once the period is over but the agent is still in the contract', () => {
      // The middleware unstakes it within the sweep interval.
      setup({ retiredStakingProgram: true });

      expect(retiredAlert('awaitingUnstake')).toBeInTheDocument();
    });

    it('offers the switch once the agent is unstaked', () => {
      setup({ retiredStakingProgram: true, staking: UNSTAKED });

      expect(retiredAlert('switch')).toBeInTheDocument();
    });

    it('shows the title only while the staking details are unknown', () => {
      setup({
        retiredStakingProgram: true,
        staking: {
          isServiceStaked: false,
          stakingDetailsState: { state: 'loading' },
        },
      });

      expect(retiredAlert('stakingDetailsLoading')).toBeInTheDocument();
    });

    it("offers a retry of the staking details when they couldn't be read", () => {
      setup({
        retiredStakingProgram: true,
        staking: {
          isServiceStaked: false,
          stakingDetailsState: { state: 'error' },
        },
      });

      expect(retiredAlert('stakingDetailsUnknown')).toBeInTheDocument();
      fireEvent.click(screen.getByText('retry'));
      expect(mockRefetchStakingDetails).toHaveBeenCalledTimes(1);
    });

    it('shows the staking-details retry as loading while it refetches', () => {
      setup({
        retiredStakingProgram: true,
        staking: {
          isServiceStaked: false,
          stakingDetailsState: { state: 'error' },
          isSelectedStakingContractDetailsFetching: true,
        },
      });

      expect(screen.getByText('retrying')).toBeInTheDocument();
    });

    it('shows the Safe-type retry as loading while it re-reads', () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: 'unknown',
        staking: UNSTAKED,
        isMultisigTypeError: true,
        isMultisigTypeFetching: true,
      });

      expect(screen.getByText('retrying')).toBeInTheDocument();
    });

    it('offers no switch while the Safe type loads', () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: 'unknown',
        staking: UNSTAKED,
      });

      // Not the switch copy: a PolySafe agent can never switch.
      expect(retiredAlert('safeTypeLoading')).toBeInTheDocument();
      expect(screen.queryByText('retry')).not.toBeInTheDocument();
    });

    it("offers a retry of the Safe type read when it couldn't be read", () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: 'unknown',
        staking: UNSTAKED,
        isMultisigTypeError: true,
      });

      expect(retiredAlert('safeTypeUnknown')).toBeInTheDocument();
      fireEvent.click(screen.getByText('retry'));
      expect(mockRefetchMultisigType).toHaveBeenCalledTimes(1);
    });

    it('keeps the cooldown date ahead of an unreadable Safe type', () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: 'unknown',
        staking: { stakingDetailsState: inMinimumPeriod() },
        isMultisigTypeError: true,
      });

      expect(retiredAlert('cooldown endsAt=1800000000')).toBeInTheDocument();
    });

    it('uses the withdrawal-only variant for a withdrawal-only service, even in its cooldown', () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: true,
        staking: { stakingDetailsState: inMinimumPeriod() },
      });

      expect(retiredAlert('withdrawalOnly')).toBeInTheDocument();
    });

    it('keeps the withdrawal-only alert after the unstake, when the program is stored as no_staking', () => {
      setup({
        retiredStakingProgram: true,
        isWithdrawalOnly: true,
        hasProgramMeta: false,
        // A `no_staking` service's details query is disabled.
        staking: {
          isServiceStaked: false,
          stakingDetailsState: { state: 'loading' },
        },
      });

      expect(retiredAlert('withdrawalOnly', 'unnamed')).toBeInTheDocument();
    });

    it('yields to the earlier blocking alerts', () => {
      setup({ retiredStakingProgram: true, isAnotherAgentRunning: true });

      expect(screen.getByText('another-running')).toBeInTheDocument();
    });
  });

  describe('branch precedence', () => {
    it.each([
      ['phased-out', { agentConfig: { isPhasedOut: true } }],
      [
        'geo-blocked',
        {
          agentConfig: { isGeoLocationRestricted: true },
          isAgentGeoRestricted: true,
        },
      ],
      ['under-construction', { agentConfig: { isUnderConstruction: true } }],
      ['unfinished-setup', { isInitialFunded: false }],
      [
        'unfinished-setup',
        {
          isInitialFunded: true,
          hasHomeChainSafe: false,
          isAnotherAgentRunning: true,
        },
      ],
      ['another-running', { isAnotherAgentRunning: true }],
      ['contract-deprecated', { deprecatedStakingProgram: true }],
      [
        'no-slots',
        { staking: { isServiceStaked: false, hasEnoughServiceSlots: false } },
      ],
    ])(
      '%s still wins when the agent is evicted but eligible',
      (expected, overrides) => {
        setup({
          ...overrides,
          staking: {
            isAgentEvicted: true,
            isEligibleForStaking: true,
            ...(overrides as { staking?: StakingOverrides }).staking,
          },
        });

        expect(screen.getByText(expected)).toBeInTheDocument();
        expect(screen.queryByText('low-balance')).not.toBeInTheDocument();
      },
    );
  });
});
