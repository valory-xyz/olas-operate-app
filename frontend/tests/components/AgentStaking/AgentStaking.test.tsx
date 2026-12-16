import { render, screen } from '@testing-library/react';
import React from 'react';

import { AgentStaking } from '../../../components/AgentStaking/AgentStaking';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
  useRewardContext: () => ({ isEpochTargetMet: false }),
  useRewardsHistory: () => ({ isLoading: false, totalRewards: 12.5 }),
  useStakingDetails: () => ({ optimisticStreak: 0, isStreakLoading: false }),
}));

jest.mock('../../../components/AgentStaking/StakingContractDetails', () => ({
  StakingContractDetails: () => null,
}));

jest.mock('../../../components/AgentStaking/RewardsHistory', () => ({
  RewardsHistory: () => null,
}));

jest.mock('../../../components/custom-icons', () => ({
  FireV1: () => <span />,
}));

jest.mock('../../../components/ui', () => ({
  BackButton: () => <button>Back</button>,
  CardFlex: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  InfoTooltip: () => <span />,
  MainContentContainer: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Segmented: () => <div />,
  SmallInputSkeleton: jest.requireActual(
    '../../../components/ui/SmallInputSkeleton',
  ).SmallInputSkeleton,
}));

describe('AgentStaking', () => {
  it('draws the OLAS logo before the total rewards at 24px (row 189a)', () => {
    render(<AgentStaking />);

    const logo = screen.getByAltText('OLAS');
    expect(logo).toHaveAttribute('width', '24');
    expect(logo).toHaveAttribute('height', '24');
  });
});
