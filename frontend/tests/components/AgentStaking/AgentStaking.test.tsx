import { render, screen } from '@testing-library/react';
import React from 'react';

import { AgentStaking } from '../../../components/AgentStaking/AgentStaking';
import { styledRulesOf } from '../../helpers/styledRules';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

let mockIsTotalRewardsLoading = false;
let mockIsStreakLoading = false;
jest.mock('../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
  useRewardContext: () => ({ isEpochTargetMet: false }),
  useRewardsHistory: () => ({
    isLoading: mockIsTotalRewardsLoading,
    totalRewards: 12.5,
  }),
  useStakingDetails: () => ({
    optimisticStreak: 0,
    isStreakLoading: mockIsStreakLoading,
  }),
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
  afterEach(() => {
    mockIsTotalRewardsLoading = false;
    mockIsStreakLoading = false;
  });

  it.each([
    [
      'total rewards',
      () => {
        mockIsTotalRewardsLoading = true;
      },
    ],
    [
      'streak',
      () => {
        mockIsStreakLoading = true;
      },
    ],
  ])(
    'shows the 80px small skeleton while loading the %s (row 77c)',
    (_, startLoading) => {
      startLoading();
      const { container } = render(<AgentStaking />);

      const skeleton = container.querySelector('.ant-skeleton') as Element;
      expect(skeleton.querySelector('.ant-skeleton-input-sm')).not.toBeNull();
      expect(styledRulesOf(skeleton)).toMatch(
        /(\.[\w-]+){3} \.ant-skeleton-input\{width:80px;min-width:80px;\}/,
      );
    },
  );

  it('draws the OLAS logo before the total rewards at 24px (row 189a)', () => {
    render(<AgentStaking />);

    const logo = screen.getByAltText('OLAS');
    expect(logo).toHaveAttribute('width', '24');
    expect(logo).toHaveAttribute('height', '24');
  });
});
