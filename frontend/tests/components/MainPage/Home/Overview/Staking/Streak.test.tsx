import { render, screen } from '@testing-library/react';
import React from 'react';

import { Streak } from '../../../../../../components/MainPage/Home/Overview/Staking/Streak';
import { useRewardContext } from '../../../../../../hooks';
import { useStakingDetails } from '../../../../../../hooks/useStakingDetails';

jest.mock('../../../../../../components/custom-icons', () => ({
  FireV1: ({ isBare }: { isBare?: boolean }) => (
    <span data-testid="flame" data-bare={String(!!isBare)}>
      flame
    </span>
  ),
}));
jest.mock('../../../../../../components/ui', () => ({
  useContentTransitionValue: <T,>(value: T) => value,
}));
jest.mock('../../../../../../hooks', () => ({
  useRewardContext: jest.fn(),
}));
jest.mock('../../../../../../hooks/useStakingDetails', () => ({
  useStakingDetails: jest.fn(),
}));

const getSkeleton = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.ant-skeleton-input');

describe('Streak while loading', () => {
  beforeEach(() => {
    (useStakingDetails as jest.Mock).mockReturnValue({
      isStreakLoading: true,
      isStreakError: false,
      optimisticStreak: 0,
    });
    (useRewardContext as jest.Mock).mockReturnValue({
      isEpochTargetMet: false,
    });
  });

  it('keeps the compact skeleton to the width of the loaded streak', () => {
    const { container } = render(<Streak isCompact />);

    expect(getSkeleton(container)).toHaveStyle({
      width: '48px',
      minWidth: '48px',
    });
  });

  it("leaves the default skeleton at antd's own width", () => {
    const { container } = render(<Streak />);

    expect(getSkeleton(container)?.style.width).toBe('');
  });
});

describe('Streak with no streak', () => {
  beforeEach(() => {
    (useStakingDetails as jest.Mock).mockReturnValue({
      isStreakLoading: false,
      isStreakError: false,
      optimisticStreak: 0,
    });
    (useRewardContext as jest.Mock).mockReturnValue({
      isEpochTargetMet: false,
    });
  });

  it('shows 0 in the compact header', () => {
    render(<Streak isCompact />);

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText(/No streak/)).toBeNull();
  });

  it('shows the bare flame in the compact header (row 87a)', () => {
    render(<Streak isCompact />);

    expect(screen.getByTestId('flame')).toHaveAttribute('data-bare', 'true');
  });

  it('keeps "No streak" by default', () => {
    render(<Streak />);

    expect(screen.getByText(/No streak/)).toBeInTheDocument();
    expect(screen.getByTestId('flame')).toHaveAttribute('data-bare', 'false');
  });
});

describe('Streak with a streak', () => {
  beforeEach(() => {
    (useStakingDetails as jest.Mock).mockReturnValue({
      isStreakLoading: false,
      isStreakError: false,
      optimisticStreak: 7,
    });
    (useRewardContext as jest.Mock).mockReturnValue({
      isEpochTargetMet: true,
    });
  });

  it('sets the compact count at 14/20, 4 px from the flame (rows 133h, 133i)', () => {
    render(<Streak isCompact />);

    const count = screen.getByText('7');
    expect(count.tagName).toBe('SPAN');
    expect(count).toHaveClass('text-sm');
    expect(count.parentElement).toHaveStyle({ gap: '4px' });
  });

  it('keeps the Staking card count as inherited text, 6 px from the flame', () => {
    render(<Streak />);

    const row = screen.getByTestId('flame').parentElement;
    expect(row?.querySelector('.text-sm')).toBeNull();
    expect(row).toHaveTextContent('7');
    expect(row).toHaveStyle({ gap: '6px' });
  });
});
