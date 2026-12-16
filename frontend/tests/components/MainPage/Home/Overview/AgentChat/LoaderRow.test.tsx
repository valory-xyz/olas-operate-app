import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { LoaderRow } from '../../../../../../components/MainPage/Home/Overview/AgentChat/LoaderRow';
import { COLOR } from '../../../../../../constants/colors';
import {
  MiddlewareDeploymentStatus,
  MiddlewareDeploymentStatusMap,
} from '../../../../../../constants/deployment';
import {
  useActivityGoal,
  useAgentActivity,
  useConnectSession,
  useEpochWorkStatus,
  useRewardContext,
  useServices,
} from '../../../../../../hooks';
import { EpochWorkStatus } from '../../../../../../hooks/useEpochWorkStatus';
import { ActivityGoal } from '../../../../../../types/Agent';

jest.mock('../../../../../../hooks', () => ({
  useActivityGoal: jest.fn(),
  useAgentActivity: jest.fn(),
  useConnectSession: jest.fn(),
  useEpochWorkStatus: jest.fn(),
  useRewardContext: jest.fn(),
  useServices: jest.fn(),
}));

jest.mock('../../../../../../components/ui', () => ({
  Tooltip: ({
    title,
    styles,
    children,
  }: {
    title: React.ReactNode;
    styles?: { body?: { width?: number } };
    children: React.ReactNode;
  }) => (
    <div>
      <div data-testid="badges-tooltip" data-width={styles?.body?.width}>
        {title}
      </div>
      {children}
    </div>
  ),
}));

jest.mock(
  '../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentActivity/AgentActivityModal',
  () => ({
    AgentActivityModal: ({ open }: { open: boolean }) =>
      open ? <div>Agent Activity modal</div> : null,
  }),
);

const mockUseServices = useServices as jest.Mock;
const mockUseAgentActivity = useAgentActivity as jest.Mock;
const mockUseEpochWorkStatus = useEpochWorkStatus as jest.Mock;
const mockUseRewardContext = useRewardContext as jest.Mock;
const mockUseActivityGoal = useActivityGoal as jest.Mock;
const mockUseConnectSession = useConnectSession as jest.Mock;

const TS_CHECKPOINT = 1_760_000_000;

/** The value shown on the same tooltip line as the label. */
const statusValue = (label: string) =>
  screen.getByText(label).nextElementSibling as HTMLElement;

const makeGoal = (overrides: Partial<ActivityGoal> = {}): ActivityGoal => ({
  unit: 'trades',
  target: 5,
  progress: 2,
  is_met: false,
  period_start: TS_CHECKPOINT,
  last_met_at: null,
  updated_at: TS_CHECKPOINT,
  ...overrides,
});

type Setup = {
  deploymentStatus?: MiddlewareDeploymentStatus;
  isAgentActive?: boolean;
  isAgentStarting?: boolean;
  workStatus?: EpochWorkStatus;
  rounds?: string[];
  isPending?: boolean;
  isStillThinking?: boolean;
  isMessagesOnly?: boolean;
  isEpochTargetMet?: boolean;
  activityGoal?: ActivityGoal | null;
  connect?: {
    isConnect: boolean;
    hasSessionThisRun?: boolean;
    sessionHarness?: string;
  };
  hasStaking?: boolean;
};

const renderRow = ({
  deploymentStatus = MiddlewareDeploymentStatusMap.DEPLOYED,
  isAgentActive = true,
  isAgentStarting = false,
  workStatus = 'working',
  rounds = ['sampling_round'],
  isPending = false,
  isStillThinking = false,
  isMessagesOnly = false,
  isEpochTargetMet = false,
  activityGoal = makeGoal(),
  connect = { isConnect: false },
  hasStaking = !connect.isConnect,
}: Setup = {}) => {
  mockUseConnectSession.mockReturnValue(connect);
  mockUseServices.mockReturnValue({
    selectedService: { service_config_id: 'sc-1', deploymentStatus },
    selectedAgentConfig: { hasStaking },
  });
  mockUseAgentActivity.mockReturnValue({
    isAgentActive,
    isAgentStarting,
    isServiceDeploying:
      deploymentStatus === MiddlewareDeploymentStatusMap.DEPLOYING,
    deploymentDetails: {
      healthcheck: {
        rounds,
        rounds_info: { sampling_round: { name: 'Sampling a trade...' } },
      },
    },
  });
  mockUseEpochWorkStatus.mockReturnValue({ workStatus });
  mockUseRewardContext.mockReturnValue({
    isEpochTargetMet,
    stakingRewardsDetails: { tsCheckpoint: TS_CHECKPOINT },
  });
  mockUseActivityGoal.mockReturnValue({ activityGoal });
  return render(
    <LoaderRow
      isPending={isPending}
      isStillThinking={isStillThinking}
      isMessagesOnly={isMessagesOnly}
    />,
  );
};

describe('LoaderRow', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('Connect', () => {
    const CONNECT = { isConnect: true, hasSessionThisRun: false };

    it('says it is ready until a session starts this run', () => {
      renderRow({ connect: CONNECT });

      expect(
        screen.getByText('Ready. Start a session from Profile or ask me here.'),
      ).toBeInTheDocument();
    });

    it('names the tool a session opened in this run', () => {
      renderRow({
        connect: {
          ...CONNECT,
          hasSessionThisRun: true,
          sessionHarness: 'codex_desktop',
        },
      });

      expect(
        screen.getByText('Working in Codex Desktop...'),
      ).toBeInTheDocument();
    });

    it('falls back to a generic tool name when the harness is unknown', () => {
      renderRow({
        connect: {
          ...CONNECT,
          hasSessionThisRun: true,
          sessionHarness: 'unknown_tool',
        },
      });

      expect(
        screen.getByText('Working in your coding tool...'),
      ).toBeInTheDocument();
    });

    it.each([
      ['standby', false, 'Ready. Start a session from Profile or ask me here.'],
      ['standby', true, 'Working in Codex CLI...'],
      [
        'no-markets-standby',
        false,
        'Ready. Start a session from Profile or ask me here.',
      ],
      ['no-markets-standby', true, 'Working in Codex CLI...'],
    ] as const)(
      'ignores the epoch %s (session this run: %s)',
      (workStatus, hasSessionThisRun, text) => {
        renderRow({
          workStatus,
          connect: {
            ...CONNECT,
            hasSessionThisRun,
            sessionHarness: 'codex_cli',
          },
        });

        expect(screen.getByText(text)).toBeInTheDocument();
        expect(
          screen.queryByText('Standby until the next epoch'),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText('Agent is in standby until the next epoch'),
        ).not.toBeInTheDocument();
      },
    );

    it('is absent when Connect is stopped mid-session', () => {
      renderRow({
        deploymentStatus: MiddlewareDeploymentStatusMap.STOPPED,
        isAgentActive: false,
        connect: {
          ...CONNECT,
          hasSessionThisRun: true,
          sessionHarness: 'codex_cli',
        },
      });

      expect(screen.queryByTestId('loader-row')).toBeNull();
    });

    it('says the agent is loading while it starts', () => {
      renderRow({ connect: CONNECT, isAgentStarting: true });

      expect(screen.getByText('Agent is loading')).toBeInTheDocument();
    });

    it('says Thinking while a reply is pending, even after a session started', () => {
      renderRow({
        connect: { ...CONNECT, hasSessionThisRun: true },
        isPending: true,
      });

      expect(screen.getByText('Thinking...')).toBeInTheDocument();
    });

    it('says the agent is not running once it stops on its own', () => {
      renderRow({ connect: CONNECT, isAgentActive: false });

      expect(screen.getByText('Agent is not running')).toBeInTheDocument();
    });

    it('shows no reward badges and opens nothing when clicked', () => {
      renderRow({ connect: CONNECT });

      expect(screen.queryByTestId('badges-tooltip')).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('loader-row'));
      expect(
        screen.queryByText('Agent Activity modal'),
      ).not.toBeInTheDocument();
    });
  });

  describe('text by state', () => {
    it.each([
      MiddlewareDeploymentStatusMap.STOPPED,
      MiddlewareDeploymentStatusMap.CREATED,
    ])(
      'is absent when the agent is stopped or never run (%s)',
      (deploymentStatus) => {
        renderRow({ deploymentStatus, isAgentActive: false });

        expect(screen.queryByTestId('loader-row')).toBeNull();
      },
    );

    it('says the agent is loading while it starts', () => {
      renderRow({
        deploymentStatus: MiddlewareDeploymentStatusMap.DEPLOYING,
        isAgentActive: false,
      });

      expect(screen.getByText('Agent is loading')).toBeInTheDocument();
    });

    it('says the agent is loading while deployed but not answering yet', () => {
      renderRow({ isAgentStarting: true });

      expect(screen.getByText('Agent is loading')).toBeInTheDocument();
      expect(screen.queryByText('Sampling a trade...')).toBeNull();
    });

    it('says loading rather than standby while the agent is starting', () => {
      renderRow({ isAgentStarting: true, workStatus: 'standby' });

      expect(screen.getByText('Agent is loading')).toBeInTheDocument();
    });

    it.each([
      [
        'loading while it starts',
        { isAgentStarting: true },
        'Agent is loading',
      ],
      [
        'not running once stopped',
        { isAgentActive: false },
        'Agent is not running',
      ],
    ] as const)(
      'says %s rather than the no-markets standby',
      (_, setup, text) => {
        renderRow({ ...setup, workStatus: 'no-markets-standby' });

        expect(screen.getByText(text)).toBeInTheDocument();
        expect(
          screen.queryByText('Agent is in standby until the next epoch'),
        ).toBeNull();
      },
    );

    it('shows Thinking... over the starting state while a reply is pending', () => {
      renderRow({ isAgentStarting: true, isPending: true });

      expect(screen.getByText('Thinking...')).toBeInTheDocument();
    });

    it('shows the current step while working', () => {
      renderRow();

      expect(screen.getByText('Sampling a trade...')).toBeInTheDocument();
    });

    it('shows Thinking... while a reply is pending', () => {
      renderRow({ isPending: true });

      expect(screen.getByText('Thinking...')).toBeInTheDocument();
    });

    it('shows Still thinking... after 30 seconds', () => {
      renderRow({ isPending: true, isStillThinking: true });

      expect(screen.getByText('Still thinking...')).toBeInTheDocument();
    });

    it('shows standby once rewards and the target are reached', () => {
      renderRow({ workStatus: 'standby' });

      expect(
        screen.getByText('Standby until the next epoch'),
      ).toBeInTheDocument();
      expect(screen.getAllByTestId('badges-tooltip')).toHaveLength(1);
    });

    it.each([
      ['after earning the rewards', true],
      ['with no market from the epoch start', false],
    ])(
      'explains the standby when no market is left to trade, %s',
      (_, isEpochTargetMet) => {
        renderRow({ workStatus: 'no-markets-standby', isEpochTargetMet });

        expect(
          screen.getByText('Agent is in standby until the next epoch'),
        ).toBeInTheDocument();
        expect(
          screen.getByText(
            'No markets are left to trade in this epoch. If you keep the agent running, it collects winnings and tries again at the start of the next epoch.',
          ),
        ).toBeInTheDocument();
        expect(screen.queryByText('Standby until the next epoch')).toBeNull();
        const badges = screen.getAllByTestId(/badge-/);
        expect(badges.map((badge) => badge.dataset.testid)).toEqual([
          isEpochTargetMet ? 'badge-done' : 'badge-pending',
          'badge-pending',
        ]);
      },
    );

    it('says the agent is not running when it stopped on its own', () => {
      renderRow({ isAgentActive: false });

      expect(screen.getByText('Agent is not running')).toBeInTheDocument();
    });

    it('says the agent is running before it reports any step', () => {
      renderRow({ rounds: [] });

      expect(screen.getByText('Agent is running')).toBeInTheDocument();
    });

    it('is hidden in Messages only while no reply is pending', () => {
      renderRow({ isMessagesOnly: true });

      expect(screen.queryByTestId('loader-row')).toBeNull();
    });

    it('stays hidden in Messages only while the agent is starting', () => {
      renderRow({ isMessagesOnly: true, isAgentStarting: true });

      expect(screen.queryByTestId('loader-row')).toBeNull();
    });

    it('still shows Thinking... in Messages only', () => {
      renderRow({ isMessagesOnly: true, isPending: true });

      expect(screen.getByText('Thinking...')).toBeInTheDocument();
      expect(screen.queryByTestId('badge-pending')).toBeNull();
      expect(screen.queryByTestId('badge-done')).toBeNull();
    });
  });

  it('opens the Agent Activity modal from the current step', () => {
    renderRow();

    fireEvent.click(screen.getByTestId('loader-row'));

    expect(screen.getByText('Agent Activity modal')).toBeInTheDocument();
  });

  it('opens the Agent Activity modal while the agent is starting', () => {
    renderRow({ isAgentStarting: true });

    fireEvent.click(screen.getByTestId('loader-row'));

    expect(screen.getByText('Agent Activity modal')).toBeInTheDocument();
  });

  it.each([
    ['grey', { isAgentActive: false }, COLOR.TEXT_NEUTRAL_DISABLED],
    ['purple', {}, COLOR.PURPLE],
    ['purple starting', { isAgentStarting: true }, COLOR.PURPLE],
    [
      'grey no-markets standby',
      { workStatus: 'no-markets-standby' },
      COLOR.TEXT_NEUTRAL_DISABLED,
    ],
    [
      'grey Connect ready',
      { connect: { isConnect: true, hasSessionThisRun: false } },
      COLOR.TEXT_NEUTRAL_DISABLED,
    ],
    [
      'purple Connect working',
      {
        connect: {
          isConnect: true,
          hasSessionThisRun: true,
          sessionHarness: 'codex_cli',
        },
      },
      COLOR.PURPLE,
    ],
  ] as const)(
    'draws the %s dot icon as 5×5 whole dots (row 139d)',
    (_, setup, dotColor) => {
      renderRow(setup);

      const dots = screen.getByTestId('loader-status').firstElementChild!;
      expect(dots).toHaveStyle({
        width: '20px',
        height: '20px',
        backgroundSize: '4px 4px',
      });
      // jsdom drops gradients from computed style, so read the injected rule.
      const css = Array.from(document.querySelectorAll('style'))
        .map((style) => style.textContent ?? '')
        .join('')
        .replace(/\s*,\s*/g, ', ');
      const rules = Array.from(dots.classList).flatMap(
        (className) =>
          css.match(new RegExp(`\\.${className}\\{[^}]*\\}`, 'g')) ?? [],
      );
      expect(rules.join('').toLowerCase()).toContain(
        `${dotColor.toLowerCase()} 1.4px, transparent 1.6px`,
      );
    },
  );

  describe('look', () => {
    const rowStyle = () => getComputedStyle(screen.getByTestId('loader-row'));
    const statusStyle = () =>
      getComputedStyle(screen.getByTestId('loader-status'));

    it('is 28 px high, 16 px from the feed and the input, padded 0 18 0 24 (row 139a)', () => {
      renderRow({ isPending: true });

      expect(rowStyle().height).toBe('28px');
      expect(rowStyle().margin).toBe('16px 0px');
      expect(rowStyle().padding).toBe('0px 18px 0px 24px');
      expect(statusStyle().padding).toBe('0px');
    });

    it('spaces the dots 16 px from 14/20 text (rows 139b, 139c)', () => {
      renderRow();

      expect(screen.getByTestId('loader-status')).toHaveStyle({
        gap: '16px',
      });
      expect(screen.getByText('Sampling a trade...')).toHaveClass('text-sm');
    });

    it('frames the dots and text, still 24 px in, when a click opens the modal (row 139e)', () => {
      renderRow();

      expect(rowStyle().padding).toBe('0px 18px 0px 16px');
      expect(statusStyle().padding).toBe('0px 4px 0px 8px');
      expect(statusStyle().height).toBe('28px');
      expect(statusStyle().borderRadius).toBe('8px');
    });

    // jsdom has no :hover, so read the rule styled-components wrote.
    const hoverRules = () => {
      const css = Array.from(document.querySelectorAll('style'))
        .map((style) => style.textContent ?? '')
        .join('');
      return Array.from(screen.getByTestId('loader-row').classList)
        .flatMap(
          (className) =>
            css.match(
              new RegExp(`\\.${className}:hover[^{]*\\{[^}]*\\}`, 'g'),
            ) ?? [],
        )
        .join('')
        .toLowerCase();
    };

    it('turns the label deep purple on hover when a click opens the modal (row 139e)', () => {
      renderRow();

      expect(hoverRules()).toContain(COLOR.PURPLE_DEEP.toLowerCase());
    });

    it('has no hover when a click opens nothing (row 139e)', () => {
      renderRow({ isPending: true });

      expect(hoverRules()).toBe('');
    });
  });

  it('does not open the Agent Activity modal while a reply is pending', () => {
    renderRow({ isPending: true });

    fireEvent.click(screen.getByTestId('loader-row'));

    expect(screen.queryByText('Agent Activity modal')).toBeNull();
  });

  describe('reward badges', () => {
    it('are hidden for any agent that is not staked, not only Connect', () => {
      renderRow({ hasStaking: false });

      expect(screen.queryByTestId('badges-tooltip')).not.toBeInTheDocument();
    });

    it('are grey until reached', () => {
      renderRow();

      expect(screen.getAllByTestId('badge-pending')).toHaveLength(2);
      expect(statusValue('Activity rewards:')).toHaveTextContent(
        'not earned yet',
      );
      expect(statusValue('Daily activity target:')).toHaveTextContent(
        'not reached yet',
      );
    });

    it('fill in once activity rewards are earned and the target is reached', () => {
      renderRow({
        isEpochTargetMet: true,
        activityGoal: makeGoal({ is_met: true, progress: 5 }),
      });

      expect(screen.getAllByTestId('badge-done')).toHaveLength(2);
      expect(statusValue('Activity rewards:')).toHaveTextContent(/^earned$/);
      expect(statusValue('Daily activity target:')).toHaveTextContent(
        /^reached$/,
      );
    });

    it('sit 2 px apart in a 28 px frame padded 0 6 px at radius 8 (rows 140a, 140b)', () => {
      renderRow();

      const frame = screen.getByTestId('reward-badges');
      expect(frame).toHaveStyle({ gap: '2px' });
      const style = getComputedStyle(frame);
      expect(style.height).toBe('28px');
      expect(style.padding).toBe('0px 6px');
      expect(style.borderRadius).toBe('8px');
    });

    it('list label and value apart, the label grey and the value at 500 (rows 141a-141c)', () => {
      renderRow({ isEpochTargetMet: false });

      const label = screen.getByText('Activity rewards:');
      const line = label.parentElement as HTMLElement;
      expect(line).toHaveClass('ant-flex-justify-space-between');
      expect(line).toHaveStyle({ gap: '16px' });
      expect(label).toHaveStyle({ color: COLOR.TEXT_NEUTRAL_TERTIARY });
      expect(
        getComputedStyle(statusValue('Activity rewards:')).fontWeight,
      ).toBe('500');
    });

    it('space the status lines 4 px apart and 8 px above the hint (row 141d)', () => {
      renderRow();

      const lines = screen.getByText('Activity rewards:').parentElement
        ?.parentElement as HTMLElement;
      expect(lines).toHaveStyle({ gap: '4px' });
      expect(lines.parentElement).toHaveStyle({ gap: '8px' });
    });

    it('open a tooltip 348 px wide (row 141e)', () => {
      renderRow();

      expect(screen.getByTestId('badges-tooltip')).toHaveAttribute(
        'data-width',
        '348',
      );
    });

    it('treat a target met in an earlier epoch as not reached', () => {
      renderRow({
        isEpochTargetMet: true,
        activityGoal: makeGoal({
          is_met: true,
          period_start: TS_CHECKPOINT - 1,
        }),
      });

      expect(screen.getAllByTestId('badge-done')).toHaveLength(1);
      expect(screen.getAllByTestId('badge-pending')).toHaveLength(1);
    });
  });
});
