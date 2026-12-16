import { render, screen } from '@testing-library/react';
import React from 'react';

import { StakingContractDetails } from '../../../components/AgentStaking/StakingContractDetails';
import { COLOR } from '../../../constants/colors';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../config/stakingPrograms', () => ({
  STAKING_PROGRAMS: { 100: { pearl_beta: { name: 'Pearl Beta' } } },
}));

jest.mock('../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
  useServices: () => ({ selectedAgentConfig: { evmHomeChainId: 100 } }),
  useStakingContracts: () => ({ currentStakingProgramId: 'pearl_beta' }),
  useStakingContractDetails: () => ({
    stakingContractInfo: {
      epochCounter: 7,
      olasStakeRequired: 100,
      apy: 12,
      rewardsPerWorkPeriod: 1,
      livenessPeriod: 86400,
    },
  }),
  useStakingDetails: () => ({ currentEpochLifetime: Date.now() + 3_600_000 }),
}));

jest.mock('../../../components/ui', () => ({
  CardFlex: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Divider: () => <hr />,
  InfoTooltip: ({
    iconColor,
    iconSize,
  }: {
    iconColor?: string;
    iconSize?: number;
  }) => (
    <span
      data-testid="info-tooltip"
      data-icon-color={iconColor}
      data-icon-size={iconSize}
    />
  ),
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

const [contractInfo, epochInfo] = [0, 1].map(
  (index) => () => screen.getAllByTestId('info-tooltip')[index],
);

describe('StakingContractDetails', () => {
  it('draws the info icon after the contract name at 20px in black (row 190b)', () => {
    render(<StakingContractDetails />);

    expect(contractInfo().parentElement).toContainElement(
      screen.getByText('Pearl Beta'),
    );
    expect(contractInfo()).toHaveAttribute('data-icon-size', '20');
    expect(contractInfo()).toHaveAttribute('data-icon-color', COLOR.BLACK);
  });

  it('puts the epoch info icon 8px after the timer, keeping 4px between text and timer (row 190c)', () => {
    render(<StakingContractDetails />);

    const textAndTimer = screen.getByText(/Current Epoch 7 ends in/)
      .parentElement as HTMLElement;
    expect(textAndTimer).toHaveStyle({ gap: '4px' });
    expect(textAndTimer.parentElement).toBe(epochInfo().parentElement);
    expect(epochInfo().parentElement).toHaveStyle({ gap: '8px' });
  });

  it('draws the epoch info icon in the neutral secondary colour (row 190d)', () => {
    render(<StakingContractDetails />);

    expect(epochInfo()).toHaveAttribute(
      'data-icon-color',
      COLOR.TEXT_NEUTRAL_SECONDARY,
    );
  });
});
