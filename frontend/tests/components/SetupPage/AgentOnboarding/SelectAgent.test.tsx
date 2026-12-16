import { fireEvent, render, screen } from '@testing-library/react';

import { SelectAgent } from '../../../../components/SetupPage/AgentOnboarding/SelectAgent';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({
    alt,
    width,
    height,
    style,
    className,
  }: {
    alt: string;
    width?: number;
    height?: number;
    style?: React.CSSProperties;
    className?: string;
  }) => (
    <img
      alt={alt}
      width={width}
      height={height}
      style={style}
      className={className}
    />
  ),
}));

const mockUseServices = jest.fn();

jest.mock('../../../../hooks', () => ({
  useServices: (...args: unknown[]) => mockUseServices(...args),
}));

jest.mock('../../../../config/agents', () => ({
  ACTIVE_AGENTS: [
    ['trader', { displayName: 'Omenstrat', isLegacy: true }],
    ['polymarket_trader', { displayName: 'Polystrat' }],
    [
      'optimus',
      { displayName: 'Optimus', isLegacy: true, isAddingNewBlocked: false },
    ],
    ['basius', { displayName: 'Basius', isLegacy: true }],
    [
      'memeooorr',
      {
        displayName: 'Agents.fun',
        isAddingNewBlocked: true,
        isPhasedOut: true,
      },
    ],
    ['modius', { displayName: 'Modius', isUnderConstruction: true }],
    [
      'pett_ai',
      {
        displayName: 'PettBro by Pett.ai',
        isAddingNewBlocked: true,
        isPhasedOut: true,
        isFullyRetired: true,
      },
    ],
    ['connect', { displayName: 'Connect', isBeta: true }],
  ],
}));

// Mock ArchivedAgentsList to keep this test focused on SelectAgent
jest.mock(
  '../../../../components/SetupPage/AgentOnboarding/ArchivedAgentsList',
  () => ({
    ArchivedAgentsList: ({
      onSelectInstance,
    }: {
      onSelectInstance: (id: string) => void;
    }) => (
      <div data-testid="archived-agents-list">
        <button onClick={() => onSelectInstance('sc-archived-1')}>
          Agents.fun (archived)
        </button>
      </div>
    ),
  }),
);

const defaultProps = {
  selectedAgent: undefined,
  selectedArchivedInstance: undefined,
  activeTab: 'new' as const,
  onSelectYourAgent: jest.fn(),
  onSelectArchivedInstance: jest.fn(),
};

describe('SelectAgent', () => {
  afterEach(() => jest.restoreAllMocks());

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseServices.mockReturnValue({
      services: [{}],
      getInstancesOfAgentType: () => [],
    });
  });

  it('shows new agents list when activeTab is "new"', () => {
    mockUseServices.mockReturnValue({
      services: [],
      getInstancesOfAgentType: () => [],
    });
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.getByText('Omenstrat')).toBeInTheDocument();
    expect(
      screen.queryByTestId('archived-agents-list'),
    ).not.toBeInTheDocument();
  });

  it('shows archived agents list when activeTab is "archived"', () => {
    render(<SelectAgent {...defaultProps} activeTab="archived" />);
    expect(screen.getByTestId('archived-agents-list')).toBeInTheDocument();
  });

  it('calls onSelectArchivedInstance when an archived instance is selected', () => {
    const onSelectArchivedInstance = jest.fn();
    render(
      <SelectAgent
        {...defaultProps}
        activeTab="archived"
        onSelectArchivedInstance={onSelectArchivedInstance}
      />,
    );
    fireEvent.click(screen.getByText('Agents.fun (archived)'));
    expect(onSelectArchivedInstance).toHaveBeenCalledWith('sc-archived-1');
  });

  it('shows all agent types in the new agents list (no filtering by archive)', () => {
    mockUseServices.mockReturnValue({
      services: [],
      getInstancesOfAgentType: () => [],
    });
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.getByText('Omenstrat')).toBeInTheDocument();
    expect(screen.getByText('Agents.fun')).toBeInTheDocument();
  });

  it('renders a Beta tag only for agents flagged isBeta', () => {
    mockUseServices.mockReturnValue({
      services: [],
      getInstancesOfAgentType: () => [],
    });
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.getByText('Connect')).toBeInTheDocument();
    expect(screen.getAllByText('Beta')).toHaveLength(1);
  });

  it('does not render agents with isFullyRetired: true in the new-agents list', () => {
    mockUseServices.mockReturnValue({
      services: [],
      getInstancesOfAgentType: () => [],
    });
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.queryByText('PettBro by Pett.ai')).not.toBeInTheDocument();
  });

  it('lists Connect, current agents, legacy agents, then blocked agents', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    const names = screen
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt'));
    expect(names).toEqual([
      'Connect icon',
      'Polystrat icon',
      'Omenstrat icon',
      'Optimus icon',
      'Basius icon',
      'Agents.fun icon',
      'Modius icon',
    ]);
  });

  it('renders a Legacy tag beside exactly the legacy agents', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    const legacyRows = screen
      .getAllByText('Legacy')
      .map((tag) => tag.parentElement?.textContent);
    expect(legacyRows).toEqual([
      'OmenstratLegacy',
      'OptimusLegacy',
      'BasiusLegacy',
    ]);
  });

  it('replaces the Legacy tag when a legacy agent becomes blocked', () => {
    const { ACTIVE_AGENTS } = jest.requireMock('../../../../config/agents');
    const [, optimusConfig] = ACTIVE_AGENTS.find(
      ([agentType]: [string]) => agentType === 'optimus',
    );
    jest.replaceProperty(optimusConfig, 'isAddingNewBlocked', true);

    render(<SelectAgent {...defaultProps} activeTab="new" />);

    expect(screen.getAllByText('Legacy')).toHaveLength(2);
    const names = screen
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt'));
    expect(names.indexOf('Optimus icon')).toBeGreaterThan(
      names.indexOf('Basius icon'),
    );
  });

  it('shows a 40 px thumbnail with radius 8 and no border (row 90a)', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    const thumbnail = screen.getByAltText('Omenstrat icon');
    expect(thumbnail).toHaveAttribute('width', '40');
    expect(thumbnail).toHaveAttribute('height', '40');
    expect(thumbnail).toHaveClass('rounded-8');
    expect(thumbnail.style.border).toBe('');
  });

  it('spaces the thumbnail 16 px from the agent name (row 90b)', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.getByAltText('Omenstrat icon').parentElement).toHaveStyle({
      gap: '16px',
    });
  });

  it('spaces the agent name 12 px from the tags after it (row 90g)', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    expect(screen.getByText('Omenstrat').parentElement).toHaveStyle({
      gap: '12px',
    });
  });

  it('places the under-construction marker after the agent name (row 90d)', () => {
    render(<SelectAgent {...defaultProps} activeTab="new" />);
    const marker = screen.getAllByTestId('under-construction-tag');
    expect(marker.map((tag) => tag.parentElement?.textContent)).toEqual([
      'Agents.fun',
      'Modius',
    ]);
  });
});
