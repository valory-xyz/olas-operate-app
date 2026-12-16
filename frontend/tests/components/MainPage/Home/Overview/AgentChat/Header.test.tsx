import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { AgentChatHeader } from '../../../../../../components/MainPage/Home/Overview/AgentChat/Header';
import { useCanManageStaking } from '../../../../../../components/MainPage/Home/Overview/Staking/Staking';
import { AGENT_CONFIG } from '../../../../../../config/agents';
import { AgentMap } from '../../../../../../constants/agent';
import { PAGES } from '../../../../../../constants/pages';
import {
  useAgentPerformance,
  usePageState,
  useService,
  useServices,
} from '../../../../../../hooks';
import { styledRulesOf } from '../../../../../helpers/styledRules';

const mockGoto = jest.fn();
const mockUseContentTransitionValue = jest.fn(<T,>(value: T) => value);

jest.mock('../../../../../../hooks', () => ({
  useAgentPerformance: jest.fn(),
  usePageState: jest.fn(),
  useService: jest.fn(),
  useServices: jest.fn(),
}));

jest.mock('../../../../../../context/AutoRunProvider', () => ({
  useAutoRunContext: () => ({ enabled: false }),
}));

jest.mock('../../../../../../components/ui', () => ({
  CardFlex: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  InfoTooltip: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="metric-info">{children}</div>
  ),
  LegacyTag: () => <span>Legacy</span>,
  Tooltip: ({
    children,
    isSingleLine,
  }: {
    children: React.ReactNode;
    isSingleLine?: boolean;
  }) => (
    <span data-single-line={isSingleLine ? 'true' : undefined}>{children}</span>
  ),
  useContentTransitionValue: <T,>(value: T) =>
    mockUseContentTransitionValue(value),
}));

jest.mock(
  '../../../../../../components/MainPage/Home/Overview/AgentInfo',
  () => ({
    AboutAgent: ({ isCompact }: { isCompact?: boolean }) => (
      <span data-testid="about-agent" data-compact={String(!!isCompact)} />
    ),
    HomeChainLogo: () => <span>chain logo</span>,
    AutoRunAlert: () => null,
    AgentInfoAlerts: () => <div>AgentInfo banners</div>,
    CompactIconButton: jest.requireActual(
      '../../../../../../components/MainPage/Home/Overview/AgentInfo',
    ).CompactIconButton,
  }),
);
jest.mock(
  '../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentRunButton',
  () => ({ AgentRunButton: () => <button>Pause Agent</button> }),
);
jest.mock(
  '../../../../../../components/MainPage/Home/Overview/Performance',
  () => ({
    MetricsCapturedTimestampAlert: () => <div>Data captured banner</div>,
    MetricsUnavailableAlert: () => <div>Metrics unavailable banner</div>,
    NoMetricsAlert: () => <div>No metrics banner</div>,
  }),
);
jest.mock(
  '../../../../../../components/MainPage/Home/Overview/Staking/Staking',
  () => ({
    StakingAlert: ({ withRunAgent = true }: { withRunAgent?: boolean }) => (
      <div>
        {withRunAgent ? 'Staking banner with run prompt' : 'Staking banner'}
      </div>
    ),
    useCanManageStaking: jest.fn(),
  }),
);
jest.mock(
  '../../../../../../components/MainPage/Home/Overview/Staking/Streak',
  () => ({
    Streak: ({ isCompact }: { isCompact?: boolean }) => (
      <span>{isCompact ? 'compact streak' : 'streak'}</span>
    ),
  }),
);

const mockUseServices = useServices as jest.Mock;
const mockUseService = useService as jest.Mock;
const mockUseAgentPerformance = useAgentPerformance as jest.Mock;
const mockUsePageState = usePageState as jest.Mock;
const mockUseCanManageStaking = useCanManageStaking as jest.Mock;

const METRICS = [
  { name: 'Prediction accuracy', value: '53%', is_primary: false },
  {
    name: 'Total ROI',
    value: '10.22%',
    is_primary: true,
    description: 'ROI <b>explained</b>',
  },
  { name: 'Trades', value: '12', is_primary: false },
];

const renderHeader = ({
  agentType = 'polymarket_trader',
  metrics = METRICS,
  timestamp = null as number | null,
  isServiceActive = true,
  canManageStaking = true,
  arePerformanceMetricsUnavailable = false,
  hasStaking = true,
  isX402Enabled = true,
} = {}) => {
  mockUseServices.mockReturnValue({
    selectedAgentType: agentType,
    selectedAgentNameOrFallback: 'fafon-norlo48',
    selectedService: { service_config_id: 'sc-1' },
    selectedAgentConfig: {
      isX402Enabled,
      requiresSetup: true,
      arePerformanceMetricsUnavailable,
      hasStaking,
    },
  });
  mockUseService.mockReturnValue({ isServiceActive });
  mockUseAgentPerformance.mockReturnValue({
    data: { metrics, timestamp, agent_behavior: null },
    isLoading: false,
  });
  mockUsePageState.mockReturnValue({ goto: mockGoto });
  mockUseCanManageStaking.mockReturnValue(canManageStaking);
  return render(<AgentChatHeader />);
};

describe('AgentChatHeader', () => {
  afterEach(() => jest.restoreAllMocks());

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseContentTransitionValue.mockImplementation(<T,>(value: T) => value);
  });

  it('shows the agent name and run button', () => {
    renderHeader();

    expect(screen.getByText('fafon-norlo48')).toBeInTheDocument();
    expect(screen.getByText('Pause Agent')).toBeInTheDocument();
  });

  it('shows the chain logo next to the agent name', () => {
    renderHeader();

    expect(screen.getByText('fafon-norlo48').parentElement).toContainElement(
      screen.getByText('chain logo'),
    );
  });

  it.each(['trader', 'optimus', 'basius'])(
    'shows the Legacy tag beside the name of a %s instance',
    (agentType) => {
      renderHeader({ agentType });

      const legacyTag = screen.getByText('Legacy');
      expect(screen.getByText('fafon-norlo48').parentElement).toContainElement(
        legacyTag,
      );
      expect(
        screen.getByText('chain logo').compareDocumentPosition(legacyTag) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it.each(['polymarket_trader', 'connect', 'modius'])(
    'shows no Legacy tag for a %s instance',
    (agentType) => {
      renderHeader({ agentType });

      expect(screen.queryByText('Legacy')).toBeNull();
    },
  );

  it('shows no Legacy tag for a legacy agent that is blocked', () => {
    jest.replaceProperty(
      AGENT_CONFIG[AgentMap.Optimus],
      'isAddingNewBlocked',
      true,
    );
    renderHeader({ agentType: AgentMap.Optimus });

    expect(screen.queryByText('Legacy')).toBeNull();
  });

  it('follows the agent still shown during the content transition', () => {
    mockUseContentTransitionValue.mockImplementation(
      <T,>(value: T) => (value === 'polymarket_trader' ? 'trader' : value) as T,
    );
    renderHeader({ agentType: 'polymarket_trader' });

    expect(screen.getByText('Legacy')).toBeInTheDocument();
  });

  it("shows the agent's two key metrics, primary first, with its tooltip", () => {
    renderHeader();

    expect(screen.getByText('Total ROI:')).toBeInTheDocument();
    expect(screen.getByText('10.22%')).toBeInTheDocument();
    expect(screen.getByText('Prediction accuracy:')).toBeInTheDocument();
    expect(screen.queryByText('Trades:')).toBeNull();
    expect(screen.getByTestId('metric-info')).toHaveTextContent(
      'ROI explained',
    );
  });

  it('opens the Agent Wallet from the wallet icon', () => {
    renderHeader();

    fireEvent.click(screen.getByRole('button', { name: 'Agent Wallet' }));

    expect(mockGoto).toHaveBeenCalledWith(PAGES.AgentWallet);
  });

  it('gives the one-line Agent Wallet tooltip the smaller radius (row 17d)', () => {
    renderHeader();
    expect(
      screen
        .getByRole('button', { name: 'Agent Wallet' })
        .closest('[data-single-line="true"]'),
    ).not.toBeNull();
  });

  it('starts the name block at the top of the avatar (row 133b)', () => {
    renderHeader();

    expect(screen.getByAltText('polymarket_trader').parentElement).toHaveClass(
      'ant-flex-align-flex-start',
    );
  });

  it('shows the small About Agent button (rows 133c-133g)', () => {
    renderHeader();

    expect(screen.getByTestId('about-agent')).toHaveAttribute(
      'data-compact',
      'true',
    );
  });

  it('gives the wallet button a 16 px icon (row 133f)', () => {
    renderHeader();

    expect(
      screen.getByRole('button', { name: 'Agent Wallet' }).querySelector('svg'),
    ).toHaveAttribute('font-size', '16');
  });

  it('shows the Agent settings button small, with a 16 px icon (row 133k)', () => {
    renderHeader({ isX402Enabled: false });

    const button = screen.getByRole('button', { name: 'Agent settings' });
    expect(button).toHaveClass('ant-btn-sm');
    expect(button.closest('[data-single-line="true"]')).not.toBeNull();
    expect(button.querySelector('.anticon-setting')).not.toBeNull();
    expect(styledRulesOf(button)).toMatch(
      /\.([\w-]+)\.\1\.\1 \.anticon\{font-size:16px/,
    );
  });

  it('opens the agent settings from the settings button', () => {
    renderHeader({ isX402Enabled: false });

    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(mockGoto).toHaveBeenCalledWith(PAGES.UpdateAgentTemplate);
  });

  it('pads the streak button 4 px by 8 px (row 133h)', () => {
    renderHeader();

    // Three classes, to tie CompactIconButton's 6 px rule and win as the later one.
    const streakRule = styledRulesOf(
      screen.getByRole('button', { name: 'Manage Staking' }),
    )
      .split('\n')
      .find((rule) => rule.includes('padding:4px 8px'));
    expect(streakRule).toMatch(/^\.([\w-]+)\.\1\.\1\{/);
  });

  it('sets the metric values in semibold, without a strong element (row 133j)', () => {
    renderHeader();

    const value = screen.getByText('10.22%');
    expect(value.tagName).not.toBe('STRONG');
    expect(value).toHaveClass('font-weight-600');
  });

  it('opens Manage Staking from the streak flame', () => {
    renderHeader();

    fireEvent.click(screen.getByRole('button', { name: 'Manage Staking' }));

    expect(mockGoto).toHaveBeenCalledWith(PAGES.AgentStaking);
  });

  it('fits the streak to the icon row', () => {
    renderHeader();

    expect(
      screen.getByRole('button', { name: 'Manage Staking' }),
    ).toHaveTextContent('compact streak');
  });

  it('shows no streak for an agent without staking, such as Connect', () => {
    renderHeader({ hasStaking: false });

    expect(
      screen.queryByRole('button', { name: 'Manage Staking' }),
    ).not.toBeInTheDocument();
  });

  it('does not open Manage Staking when staking cannot be managed', () => {
    renderHeader({ canManageStaking: false });

    fireEvent.click(screen.getByRole('button', { name: 'Manage Staking' }));

    expect(mockGoto).not.toHaveBeenCalled();
  });

  it("shows today's Overview banners at the bottom of the header", () => {
    renderHeader();

    expect(screen.getByText('AgentInfo banners')).toBeInTheDocument();
    expect(screen.getByText('Staking banner')).toBeInTheDocument();
  });

  it('does not show when the metrics were captured, even while stopped', () => {
    renderHeader({ isServiceActive: false, timestamp: 1_760_000_000 });

    expect(screen.queryByText('Data captured banner')).toBeNull();
  });

  it('shows the no-metrics banner when the agent has no metrics yet', () => {
    renderHeader({ metrics: [] });

    expect(screen.getByText('No metrics banner')).toBeInTheDocument();
  });

  it('shows the metrics-unavailable banner instead of metrics when flagged', () => {
    renderHeader({ arePerformanceMetricsUnavailable: true });

    expect(screen.getByText('Metrics unavailable banner')).toBeInTheDocument();
    expect(screen.queryByText('Total ROI:')).toBeNull();
  });
});
