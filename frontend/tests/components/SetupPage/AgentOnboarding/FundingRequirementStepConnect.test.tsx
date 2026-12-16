import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { FundingRequirementStep } from '../../../../components/SetupPage/AgentOnboarding/FundingRequirementStep';
import { AgentMap, EvmChainIdMap } from '../../../../constants';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../../../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
// Avoid loading config/chains (needs the real parseEther) via the constants
// barrel, since '@/utils' is mocked below.
jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

jest.mock('../../../../components/AgentIntroduction', () => ({
  IntroductionAnimatedContainer: ({
    children,
  }: {
    children: React.ReactNode;
  }) => <div>{children}</div>,
}));

jest.mock('../../../../components/ui', () => ({
  Alert: ({ message }: { message: React.ReactNode }) => (
    <div data-testid="alert">{message}</div>
  ),
  CompactTag: jest.requireActual('../../../../components/ui/CompactTag')
    .CompactTag,
  SelectChevron: () => <span data-testid="select-chevron" />,
}));

const mockUseServices = jest.fn();

jest.mock('../../../../hooks', () => ({
  useServices: (...args: unknown[]) => mockUseServices(...args),
  useInitialFundingRequirements: (_agentType: string, chainId: number) => ({
    [chainId]: { OLAS: 0, POL: 15, USDC: 5 },
  }),
}));

jest.mock('../../../../config/agents', () => ({
  AGENT_CONFIG: {
    connect: {
      displayName: 'Connect',
      servicePublicId: 'valory/connect:0.1.0',
      // what ships: the component lists the offered chains in this order
      supportedChains: jest.requireActual('../../../../config/agents')
        .AGENT_CONFIG.connect.supportedChains,
      evmHomeChainId: 100,
      middlewareHomeChainId: 'gnosis',
    },
  },
}));

const CHAIN_ID_BY_MIDDLEWARE: Record<string, number> = {
  gnosis: 100,
  base: 8453,
  polygon: 137,
};

jest.mock('../../../../utils', () => ({
  ...jest.requireActual('../../../../utils'),
  asEvmChainDetails: () => ({ name: 'gnosis', displayName: 'Gnosis' }),
  asEvmChainId: (chain: string) => CHAIN_ID_BY_MIDDLEWARE[chain],
  matchesAgentConfig: (
    service: { service_public_id: string; home_chain: string },
    config: { servicePublicId: string; supportedChains: number[] },
  ) =>
    service.service_public_id === config.servicePublicId &&
    config.supportedChains.includes(CHAIN_ID_BY_MIDDLEWARE[service.home_chain]),
}));

const getOptions = () =>
  Array.from(document.querySelectorAll<HTMLElement>('.ant-select-item-option'));

const findOption = (label: string) =>
  getOptions().find((el) => el.textContent?.includes(label));

const openDropdown = () => fireEvent.mouseDown(screen.getByRole('combobox'));

describe('FundingRequirementStep — Connect chain select', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseServices.mockReturnValue({ services: [] });
  });

  it('renders the chain-select placeholder and no funding before a chain is chosen', () => {
    render(<FundingRequirementStep agentType={AgentMap.Connect} />);
    expect(screen.getByText('Select a chain')).toBeInTheDocument();
    expect(
      screen.queryByText(/minimum funding requirements/i),
    ).not.toBeInTheDocument();
  });

  it('shows the chevron as the arrow of the closed chain select (row 62c)', () => {
    render(<FundingRequirementStep agentType={AgentMap.Connect} />);
    expect(
      document.querySelector(
        '.ant-select-arrow [data-testid="select-chevron"]',
      ),
    ).toBeInTheDocument();
  });

  it('lists the supported chains in their configured order', () => {
    render(<FundingRequirementStep agentType={AgentMap.Connect} />);
    openDropdown();
    expect(getOptions().map((el) => el.textContent?.trim())).toEqual([
      'Polygon',
      'Gnosis',
      'Robinhood',
      'Ethereum',
      'Celo',
      'Arbitrum',
      'Optimism',
      'Base',
    ]);
  });

  it('disables a chain that already has a Connect instance', () => {
    mockUseServices.mockReturnValue({
      services: [
        { service_public_id: 'valory/connect:0.1.0', home_chain: 'gnosis' },
      ],
    });
    render(<FundingRequirementStep agentType={AgentMap.Connect} />);
    openDropdown();

    expect(findOption('Gnosis')).toHaveClass('ant-select-item-option-disabled');
    expect(findOption('Polygon')).not.toHaveClass(
      'ant-select-item-option-disabled',
    );
    expect(screen.getByText('You own 1')).toBeInTheDocument();
  });

  it('calls onSelectChain when an enabled chain is picked', () => {
    const onSelectChain = jest.fn();
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onSelectChain={onSelectChain}
      />,
    );
    openDropdown();
    fireEvent.click(findOption('Polygon')!);
    expect(onSelectChain).toHaveBeenCalledWith(EvmChainIdMap.Polygon);
  });

  it('shows an error when highlightSignal fires without a chain chosen', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        highlightSignal={1}
      />,
    );
    expect(
      screen.getByText('Please select a chain to continue.'),
    ).toBeInTheDocument();
    // antd flags the Select with an error status wrapper.
    expect(document.querySelector('.ant-select-status-error')).not.toBeNull();
  });

  it('does not show the error once a chain is selected', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        selectedChain={EvmChainIdMap.Polygon}
        highlightSignal={1}
      />,
    );
    expect(
      screen.queryByText('Please select a chain to continue.'),
    ).not.toBeInTheDocument();
  });

  it('shows funding requirements for the selected chain', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        selectedChain={EvmChainIdMap.Polygon}
      />,
    );
    expect(
      screen.getByText(/minimum funding requirements/i),
    ).toBeInTheDocument();
    expect(screen.getByText('15 POL')).toBeInTheDocument();
    expect(screen.getByText('5 USDC')).toBeInTheDocument();
  });

  it("shows Ethereum's name and logo when chosen (its amounts are pinned in the hook's test)", () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        selectedChain={EvmChainIdMap.Ethereum}
      />,
    );
    expect(screen.getAllByText('Ethereum').length).toBeGreaterThan(0);
    expect(screen.getByAltText('Ethereum')).toBeInTheDocument();
    expect(
      screen.getByText(/minimum funding requirements/i),
    ).toBeInTheDocument();
  });
});

describe('FundingRequirementStep — Connect risk acknowledgement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseServices.mockReturnValue({ services: [] });
  });

  it('renders the acknowledgement, unchecked, before a chain is chosen', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onAcceptRisksChange={jest.fn()}
      />,
    );

    expect(
      screen.getByText(/risks specific to Pearl Connect/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('sets the acknowledgement label in the secondary text colour (row 63c)', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onAcceptRisksChange={jest.fn()}
      />,
    );

    expect(
      screen.getByText(/risks specific to Pearl Connect/i).closest('label'),
    ).toHaveClass('text-neutral-secondary');
  });

  it('reflects the hasAcceptedRisks prop', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        hasAcceptedRisks
        onAcceptRisksChange={jest.fn()}
      />,
    );

    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('calls onAcceptRisksChange when toggled', () => {
    const onAcceptRisksChange = jest.fn();
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onAcceptRisksChange={onAcceptRisksChange}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox'));
    expect(onAcceptRisksChange).toHaveBeenCalledWith(true);
  });

  it('omits the checkbox when no setter is supplied', () => {
    // A checkbox that cannot report its own changes would silently swallow
    // clicks, so it is not rendered at all.
    render(<FundingRequirementStep agentType={AgentMap.Connect} />);

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('links to the Pearl Terms risk section, opened in the browser', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onAcceptRisksChange={jest.fn()}
      />,
    );

    const link = screen.getByRole('link', { name: /Section 6\.1\.2/ });
    expect(link).toHaveAttribute(
      'href',
      'https://olas.network/pearl-terms#section-6-1-2',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows an error when highlightSignal fires without acknowledgement', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        onAcceptRisksChange={jest.fn()}
        highlightSignal={1}
      />,
    );

    expect(
      screen.getByText('Please acknowledge the risks to continue.'),
    ).toBeInTheDocument();
  });

  it('does not show the acknowledgement error once ticked', () => {
    render(
      <FundingRequirementStep
        agentType={AgentMap.Connect}
        hasAcceptedRisks
        onAcceptRisksChange={jest.fn()}
        highlightSignal={1}
      />,
    );

    expect(
      screen.queryByText('Please acknowledge the risks to continue.'),
    ).not.toBeInTheDocument();
  });
});
