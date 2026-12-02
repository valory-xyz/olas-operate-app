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
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

const mockUseServices = jest.fn();

jest.mock('../../../../hooks', () => ({
  useServices: (...args: unknown[]) => mockUseServices(...args),
}));

// Mirrors the real config order and lifecycle flags.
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
});
