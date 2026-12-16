import { fireEvent, render, screen } from '@testing-library/react';
import { CSSProperties, ReactNode } from 'react';

import { AutoRunControl } from '../../../../components/MainPage/Sidebar/AutoRunControl';
import { SHADOW } from '../../../../constants/theme/shadows';
import { IncludedAgentInstance } from '../../../../context/AutoRunProvider/types';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockSetEnabled = jest.fn();
const mockIncludeInstance = jest.fn();
const mockExcludeInstance = jest.fn();

const mockUseAutoRunContext = jest.fn();
jest.mock('../../../../context/AutoRunProvider', () => ({
  useAutoRunContext: (...args: unknown[]) => mockUseAutoRunContext(...args),
}));

const mockUseAgentRunning = jest.fn();
const mockUseService = jest.fn();
const mockUseServices = jest.fn();
jest.mock('../../../../hooks', () => ({
  useAgentRunning: (...args: unknown[]) => mockUseAgentRunning(...args),
  useService: (...args: unknown[]) => mockUseService(...args),
  useServices: (...args: unknown[]) => mockUseServices(...args),
}));

jest.mock('../../../../config/agents', () => ({
  AGENT_CONFIG: {
    trader: { displayName: 'Omenstrat' },
    memeooorr: { displayName: 'Agents.fun' },
    modius: { displayName: 'Modius' },
    optimus: { displayName: 'Optimus' },
    pett_ai: { displayName: 'PettBro by Pett.ai' },
    polymarket_trader: { displayName: 'Polystrat' },
    connect: { displayName: 'Connect' },
  },
  ACTIVE_AGENTS: [
    [
      'trader',
      {
        displayName: 'Omenstrat',
        servicePublicId: 'valory/trader',
        evmHomeChainId: 100,
      },
    ],
    [
      'modius',
      {
        displayName: 'Modius',
        servicePublicId: 'valory/modius',
        evmHomeChainId: 8453,
      },
    ],
    [
      'memeooorr',
      {
        displayName: 'Agents.fun',
        servicePublicId: 'valory/memeooorr',
        evmHomeChainId: 8453,
      },
    ],
    [
      'connect',
      {
        displayName: 'Connect',
        servicePublicId: 'valory/connect',
        evmHomeChainId: 100,
      },
    ],
  ],
}));

// Mock the ui barrel's Tooltip so its title is rendered inline and assertable.
jest.mock('../../../../components/ui', () => ({
  Divider: jest.requireActual('../../../../components/ui/Divider').Divider,
  Tooltip: ({
    title,
    children,
    isSingleLine,
  }: {
    title?: ReactNode;
    children?: ReactNode;
    isSingleLine?: boolean;
  }) => (
    <>
      {children}
      {title ? (
        <div
          data-testid="tooltip-title"
          data-single-line={isSingleLine ? 'true' : undefined}
        >
          {title}
        </div>
      ) : null}
    </>
  ),
}));

jest.mock('../../../../utils', () => ({
  isServiceOfAgent: jest.fn(
    (
      service: { service_public_id: string },
      config: { servicePublicId: string },
    ) => service.service_public_id === config.servicePublicId,
  ),
  getServiceEvmChainId: jest.fn(
    (_service: unknown, config: { evmHomeChainId: number }) =>
      config.evmHomeChainId,
  ),
  getServiceInstanceName: jest.fn(
    (service: { service_config_id: string }) => service.service_config_id,
  ),
}));

jest.mock('../../../../constants', () => ({
  ...jest.requireActual('../../../../constants/agent'),
  COLOR: { PURPLE_LIGHT_3: '#f0e6ff', GRAY_1: '#edf2f7' },
  SHADOW: jest.requireActual('../../../../constants/theme/shadows').SHADOW,
  POPOVER_BODY_STYLE: jest.requireActual('../../../../constants/theme/shadows')
    .POPOVER_BODY_STYLE,
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

// Mock Popover to render its content inline for testability.
let capturedPopoverProps: Record<string, unknown> = {};
jest.mock('antd', () => {
  const actual = jest.requireActual('antd');
  return {
    ...actual,
    Popover: ({
      content,
      children,
      ...rest
    }: {
      content: ReactNode;
      children: ReactNode;
    }) => {
      capturedPopoverProps = rest;
      return (
        <div data-testid="popover">
          {children}
          <div data-testid="popover-content">{content}</div>
        </div>
      );
    },
  };
});

// Mock next/image
jest.mock('next/image', () => {
  const MockImage = (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  );
  MockImage.displayName = 'MockImage';
  return MockImage;
});

// Mock AgentTree components to avoid deep import chain (constants/parseEther)
jest.mock('../../../../components/ui/AgentTree', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    AgentGroup: ({
      agentType,
      instances,
      renderInstanceTrailing,
    }: {
      agentType: string;
      instances: Array<{ serviceConfigId: string; name: string }>;
      renderInstanceTrailing?: (id: string) => React.ReactNode;
    }) => (
      <div data-testid={`agent-group-${agentType}`}>
        <span>
          {/* eslint-disable-next-line @typescript-eslint/no-var-requires */}
          {require('../../../../config/agents').AGENT_CONFIG[agentType]
            ?.displayName ?? agentType}
        </span>
        {instances.map((inst: { serviceConfigId: string; name: string }) => (
          <div
            key={inst.serviceConfigId}
            data-testid={`instance-${inst.serviceConfigId}`}
          >
            <span>{inst.name}</span>
            {renderInstanceTrailing?.(inst.serviceConfigId)}
          </div>
        ))}
      </div>
    ),
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type SetupOptions = {
  enabled?: boolean;
  includedInstances?: IncludedAgentInstance[];
  excludedInstances?: string[];
  configExcludedInstances?: string[];
  eligibilityByInstance?: Record<string, { canRun: boolean; reason?: string }>;
  isToggling?: boolean;
  runningServiceConfigId?: string | null;
  isServiceTransitioning?: boolean;
  selectedServiceConfigId?: string | undefined;
  services?: Array<{ service_config_id: string; service_public_id: string }>;
};

const defaultSetup = (overrides: SetupOptions = {}) => {
  const {
    enabled = true,
    includedInstances = [
      { serviceConfigId: 'sc-trader-1', order: 0 },
      { serviceConfigId: 'sc-modius-1', order: 1 },
    ],
    excludedInstances = ['sc-memeooorr-1'],
    configExcludedInstances = [],
    eligibilityByInstance = {},
    isToggling = false,
    runningServiceConfigId = null,
    isServiceTransitioning = false,
    selectedServiceConfigId = 'sc-trader-1',
    services = [
      { service_config_id: 'sc-trader-1', service_public_id: 'valory/trader' },
      { service_config_id: 'sc-modius-1', service_public_id: 'valory/modius' },
      {
        service_config_id: 'sc-memeooorr-1',
        service_public_id: 'valory/memeooorr',
      },
    ],
  } = overrides;

  mockUseAutoRunContext.mockReturnValue({
    enabled,
    includedInstances,
    excludedInstances,
    configExcludedInstances,
    eligibilityByInstance,
    isToggling,
    setEnabled: mockSetEnabled,
    includeInstance: mockIncludeInstance,
    excludeInstance: mockExcludeInstance,
  });

  mockUseAgentRunning.mockReturnValue({
    runningAgentType: null,
    isAnotherAgentRunning: false,
    runningServiceConfigId,
  });

  mockUseServices.mockReturnValue({
    services,
    selectedService: selectedServiceConfigId
      ? { service_config_id: selectedServiceConfigId }
      : undefined,
  });

  mockUseService.mockReturnValue({
    isServiceTransitioning,
  });
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('AutoRunControl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    defaultSetup();
  });

  // -----------------------------------------------------------------------
  // On / Off label
  // -----------------------------------------------------------------------

  describe('On/Off label', () => {
    it('shows "On" text when enabled is true', () => {
      defaultSetup({ enabled: true });
      render(<AutoRunControl />);
      expect(screen.getByText('On')).toBeInTheDocument();
    });

    it('shows "Off" text when enabled is false', () => {
      defaultSetup({ enabled: false });
      render(<AutoRunControl />);
      expect(screen.getByText('Off')).toBeInTheDocument();
    });

    it('sets the label at the small size (row 185g)', () => {
      render(<AutoRunControl />);
      expect(screen.getByText('On')).toHaveClass('text-sm', 'text-primary');
    });

    it('keeps 8px between the label and the refresh button (row 185h)', () => {
      render(<AutoRunControl />);
      expect(screen.getByText('On').parentElement).toHaveStyle({ gap: '8px' });
    });
  });

  describe('Refresh button', () => {
    it('is a small icon-only button without its own padding (row 185f)', () => {
      render(<AutoRunControl />);
      const button = screen
        .getByTestId('popover')
        .querySelector(':scope > button') as HTMLElement;
      expect(button).toHaveClass('ant-btn-sm', 'ant-btn-icon-only');
      expect(button.style.padding).toBe('');
    });
  });

  describe('Popover', () => {
    it('rounds the popover to 12px without an arrow (rows 131a, 131h)', () => {
      render(<AutoRunControl />);
      expect(capturedPopoverProps.arrow).toBe(false);
      expect(
        (capturedPopoverProps.styles as { body: CSSProperties }).body,
      ).toMatchObject({ padding: 0, borderRadius: 12 });
    });

    it('opens the popover 4 px clear of the pill and its rim (row 131h)', () => {
      render(<AutoRunControl />);
      expect(capturedPopoverProps.placement).toBe('rightTop');
      expect(capturedPopoverProps.align).toEqual({ offset: [11, 0] });
    });

    it('puts the white edge ring in front of the popover shadow (row 131b)', () => {
      render(<AutoRunControl />);
      expect(
        (capturedPopoverProps.styles as { body: CSSProperties }).body.boxShadow,
      ).toBe(SHADOW.POPOVER_EDGED);
    });

    it('sets the Auto-run title at the small size (row 131d)', () => {
      render(<AutoRunControl />);
      expect(
        screen.getByText('Auto-run').closest('.ant-typography'),
      ).toHaveClass('text-sm');
    });

    it('keeps 4px between the title and the subtitle (row 131e)', () => {
      render(<AutoRunControl />);
      expect(
        screen.getByText('Runs agents one after another, automatically.')
          .parentElement,
      ).toHaveStyle({ gap: '4px' });
    });
  });

  // -----------------------------------------------------------------------
  // Switch toggle
  // -----------------------------------------------------------------------

  describe('Switch toggle', () => {
    it('calls setEnabled on change', () => {
      defaultSetup({ enabled: false });
      render(<AutoRunControl />);

      const switchEl = screen.getByRole('switch');
      fireEvent.click(switchEl);
      expect(mockSetEnabled).toHaveBeenCalledTimes(1);
      expect(mockSetEnabled.mock.calls[0][0]).toBe(true);
    });

    it('shows loading state when isToggling is true', () => {
      defaultSetup({ isToggling: true });
      render(<AutoRunControl />);

      const switchEl = screen.getByRole('switch');
      expect(switchEl.querySelector('.ant-switch-loading-icon')).toBeTruthy();
    });

    it('shows loading state when isServiceTransitioning is true', () => {
      defaultSetup({ isServiceTransitioning: true });
      render(<AutoRunControl />);

      const switchEl = screen.getByRole('switch');
      expect(switchEl.querySelector('.ant-switch-loading-icon')).toBeTruthy();
    });
  });

  // -----------------------------------------------------------------------
  // Included instances section
  // -----------------------------------------------------------------------

  describe('Included instances section', () => {
    it('shows agent display names for each included group', () => {
      defaultSetup();
      render(<AutoRunControl />);

      expect(screen.getByText('Omenstrat')).toBeInTheDocument();
      expect(screen.getByText('Modius')).toBeInTheDocument();
    });

    it('shows "No agents enabled." when includedInstances is empty', () => {
      defaultSetup({ includedInstances: [], excludedInstances: [] });
      render(<AutoRunControl />);

      expect(screen.getByText('No agents enabled.')).toBeInTheDocument();
    });

    it('exclude button calls excludeInstance with service config id', () => {
      defaultSetup({
        includedInstances: [
          { serviceConfigId: 'sc-trader-1', order: 0 },
          { serviceConfigId: 'sc-modius-1', order: 1 },
        ],
        excludedInstances: [],
      });
      render(<AutoRunControl />);

      const popoverContent = screen.getByTestId('popover-content');
      const dangerButtons = popoverContent.querySelectorAll(
        'button.ant-btn-dangerous',
      );
      expect(dangerButtons.length).toBeGreaterThanOrEqual(2);

      fireEvent.click(dangerButtons[0]);
      expect(mockExcludeInstance).toHaveBeenCalledWith('sc-trader-1');

      fireEvent.click(dangerButtons[1]);
      expect(mockExcludeInstance).toHaveBeenCalledWith('sc-modius-1');
    });

    it('gives the one-line exclude tooltip the smaller radius (row 17d)', () => {
      defaultSetup({
        includedInstances: [
          { serviceConfigId: 'sc-trader-1', order: 0 },
          { serviceConfigId: 'sc-modius-1', order: 1 },
        ],
        excludedInstances: [],
      });
      render(<AutoRunControl />);

      const excludeTitles = screen
        .getAllByTestId('tooltip-title')
        .filter((el) => el.textContent === 'Exclude from auto-run');
      expect(excludeTitles.length).toBeGreaterThan(0);
      excludeTitles.forEach((el) =>
        expect(el).toHaveAttribute('data-single-line', 'true'),
      );
    });

    it('keeps the default radius on the longer cannot-exclude tooltips (row 17d)', () => {
      defaultSetup({
        includedInstances: [{ serviceConfigId: 'sc-trader-1', order: 0 }],
        excludedInstances: [],
        runningServiceConfigId: 'sc-trader-1',
      });
      render(<AutoRunControl />);

      const runningTitle = screen
        .getAllByTestId('tooltip-title')
        .find(
          (el) =>
            el.textContent === "Can't exclude: agent is currently running",
        );
      expect(runningTitle).toBeDefined();
      expect(runningTitle).not.toHaveAttribute('data-single-line');
    });

    it('keeps the default radius when the last enabled agent cannot be excluded (row 17d)', () => {
      defaultSetup({
        includedInstances: [{ serviceConfigId: 'sc-trader-1', order: 0 }],
        excludedInstances: [],
      });
      render(<AutoRunControl />);

      const lastTitle = screen
        .getAllByTestId('tooltip-title')
        .find(
          (el) => el.textContent === "Can't exclude the last enabled agent",
        );
      expect(lastTitle).toBeDefined();
      expect(lastTitle).not.toHaveAttribute('data-single-line');
    });
  });

  // -----------------------------------------------------------------------
  // Excluded instances section
  // -----------------------------------------------------------------------

  describe('Excluded instances section', () => {
    it('excluded section is not shown when excludedInstances is empty', () => {
      defaultSetup({ excludedInstances: [] });
      render(<AutoRunControl />);

      expect(
        screen.queryByText('Excluded from auto-run'),
      ).not.toBeInTheDocument();
    });

    it('shows excluded section when excludedInstances has entries', () => {
      defaultSetup({
        excludedInstances: ['sc-memeooorr-1'],
        eligibilityByInstance: {
          'sc-memeooorr-1': { canRun: true },
        },
      });
      render(<AutoRunControl />);

      expect(screen.getByText('Excluded from auto-run')).toBeInTheDocument();
    });
  });

  // -----------------------------------------------------------------------
  // Config-excluded (Connect) section
  // -----------------------------------------------------------------------

  describe('Config-excluded instances', () => {
    const connectSetup = (overrides: SetupOptions = {}) =>
      defaultSetup({
        excludedInstances: [],
        configExcludedInstances: ['sc-connect-1'],
        services: [
          {
            service_config_id: 'sc-trader-1',
            service_public_id: 'valory/trader',
          },
          {
            service_config_id: 'sc-modius-1',
            service_public_id: 'valory/modius',
          },
          {
            service_config_id: 'sc-connect-1',
            service_public_id: 'valory/connect',
          },
        ],
        ...overrides,
      });

    it('shows the excluded section when only config-excluded instances exist', () => {
      connectSetup();
      render(<AutoRunControl />);

      expect(screen.getByText('Excluded from auto-run')).toBeInTheDocument();
      expect(screen.getByTestId('instance-sc-connect-1')).toBeInTheDocument();
    });

    it('renders a disabled + button that never calls includeInstance', () => {
      connectSetup();
      render(<AutoRunControl />);

      const button = screen
        .getByTestId('instance-sc-connect-1')
        .querySelector('button')!;
      expect(button).toBeDisabled();

      fireEvent.click(button);
      expect(mockIncludeInstance).not.toHaveBeenCalled();
    });

    it('explains in the tooltip why Connect cannot be included', () => {
      connectSetup();
      render(<AutoRunControl />);

      expect(
        screen.getByText(
          /Connect is not an autonomous agent, so it can't be included in auto-run\./,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          /To use Connect, disable auto-run and start the agent manually\./,
        ),
      ).toBeInTheDocument();
    });
  });

  // -----------------------------------------------------------------------
  // Section visibility when disabled
  // -----------------------------------------------------------------------

  describe('Section visibility when disabled', () => {
    it('agent lists are not shown when enabled is false', () => {
      defaultSetup({
        enabled: false,
        includedInstances: [
          { serviceConfigId: 'sc-trader-1', order: 0 },
          { serviceConfigId: 'sc-modius-1', order: 1 },
        ],
        excludedInstances: ['sc-memeooorr-1'],
      });
      render(<AutoRunControl />);

      expect(screen.queryByText('Omenstrat')).not.toBeInTheDocument();
      expect(screen.queryByText('Modius')).not.toBeInTheDocument();
      expect(
        screen.queryByText('Excluded from auto-run'),
      ).not.toBeInTheDocument();
    });
  });

  // -----------------------------------------------------------------------
  // Include button — blocked only when canRun is false
  // -----------------------------------------------------------------------

  describe('Include button eligibility', () => {
    it('enables the + button when canRun is true', () => {
      defaultSetup({
        excludedInstances: ['sc-memeooorr-1'],
        eligibilityByInstance: {
          'sc-memeooorr-1': { canRun: true },
        },
      });
      render(<AutoRunControl />);

      const button = screen
        .getByTestId('instance-sc-memeooorr-1')
        .querySelector('button')!;

      expect(button).not.toBeDisabled();

      fireEvent.click(button);
      expect(mockIncludeInstance).toHaveBeenCalledWith('sc-memeooorr-1');
    });

    it('gives the one-line include tooltip the smaller radius (row 17d)', () => {
      defaultSetup({
        excludedInstances: ['sc-memeooorr-1'],
        eligibilityByInstance: {
          'sc-memeooorr-1': { canRun: true },
        },
      });
      render(<AutoRunControl />);

      expect(
        screen
          .getAllByTestId('tooltip-title')
          .find((el) => el.textContent === 'Include in auto-run'),
      ).toHaveAttribute('data-single-line', 'true');
    });

    it('disables the + button when canRun is false', () => {
      defaultSetup({
        excludedInstances: ['sc-memeooorr-1'],
        eligibilityByInstance: {
          'sc-memeooorr-1': { canRun: false, reason: 'Decommissioned' },
        },
      });
      render(<AutoRunControl />);

      const button = screen
        .getByTestId('instance-sc-memeooorr-1')
        .querySelector('button')!;

      expect(button).toBeDisabled();
    });
  });
});
