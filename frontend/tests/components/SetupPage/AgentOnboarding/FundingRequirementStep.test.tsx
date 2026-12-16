import { render, screen } from '@testing-library/react';
import React from 'react';

import { FundingRequirementStep } from '../../../../components/SetupPage/AgentOnboarding/FundingRequirementStep';
import { AGENT_CONFIG } from '../../../../config/agents';
import { AgentMap } from '../../../../constants';

// ---------------------------------------------------------------------------
// Mocks — keep the heavy presentational deps light so we can assert the copy
// rendered by the blocking MaintenanceAlert. The blocking path never reaches
// the funding-requirement hooks, so a stub is enough.
// ---------------------------------------------------------------------------
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) =>
    React.createElement('img', props),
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

jest.mock('../../../../hooks', () => ({
  useInitialFundingRequirements: () => ({}),
}));

describe('FundingRequirementStep — maintenance alert copy', () => {
  afterEach(() => jest.restoreAllMocks());

  it('omits the "existing agents continue to run" line for a phased-out agent', () => {
    render(<FundingRequirementStep agentType={AgentMap.AgentsFun} />);

    expect(
      screen.getByText(/Agents.fun is currently unavailable/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/New Agents.fun agents cannot be created at this time/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Existing agents continue to run as usual/),
    ).not.toBeInTheDocument();
  });

  it('keeps the "existing agents continue to run" line for a blocked-but-not-phased-out agent', () => {
    jest.replaceProperty(
      AGENT_CONFIG[AgentMap.Basius],
      'isAddingNewBlocked',
      true,
    );
    render(<FundingRequirementStep agentType={AgentMap.Basius} />);

    expect(
      screen.getByText(/cannot be created at this time/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Existing agents continue to run as usual/),
    ).toBeInTheDocument();
  });

  it('shows no maintenance alert for Optimus', () => {
    render(<FundingRequirementStep agentType={AgentMap.Optimus} />);

    expect(
      screen.queryByText(/cannot be created at this time/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Minimum funding requirements/i),
    ).toBeInTheDocument();
  });
});

describe('FundingRequirementStep — non-Connect agents', () => {
  it('does not render the Connect risk acknowledgement', () => {
    render(<FundingRequirementStep agentType={AgentMap.PredictTrader} />);

    expect(
      screen.queryByText(/risks specific to Pearl Connect/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('does not offer to cover the requirements by card', () => {
    render(<FundingRequirementStep agentType={AgentMap.PredictTrader} />);

    expect(
      screen.getByText(/Minimum funding requirements/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/instantly with your card/i),
    ).not.toBeInTheDocument();
  });
});

describe('FundingRequirementStep — look', () => {
  it('pads the step content 24 px (row 207a)', () => {
    render(<FundingRequirementStep agentType={AgentMap.PredictTrader} />);
    let content = screen.getByText(/Minimum staking requirement/).parentElement;
    while (content && !content.style.padding) content = content.parentElement;
    expect(content).toHaveStyle({ padding: '24px' });
  });

  it('shows a 40 px borderless agent icon 12 px from the name (row 207b)', () => {
    render(<FundingRequirementStep agentType={AgentMap.PredictTrader} />);
    const name = AGENT_CONFIG[AgentMap.PredictTrader].displayName;
    const icon = screen.getByAltText(name);
    expect(icon).toHaveAttribute('width', '40');
    expect(icon).toHaveAttribute('height', '40');
    expect(icon).toHaveStyle({ borderRadius: '8px' });
    expect(icon.style.border).toBe('');
    expect(icon.parentElement).toHaveStyle({ gap: '12px' });
  });

  it('sets the staking amount on a 24 px line (row 207e)', () => {
    render(<FundingRequirementStep agentType={AgentMap.PredictTrader} />);
    expect(screen.getByText(/OLAS$/)).toHaveClass('leading-24');
  });
});
