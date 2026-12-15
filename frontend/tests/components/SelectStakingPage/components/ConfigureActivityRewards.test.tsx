import { render, screen } from '@testing-library/react';
import React from 'react';

import { ConfigureActivityRewards } from '../../../../components/SelectStakingPage/components/ConfigureActivityRewards';
import { useServices } from '../../../../hooks';

jest.mock('../../../../hooks', () => ({ useServices: jest.fn() }));
jest.mock('../../../../components/StakingContractCard', () => ({
  StakingContractCard: ({
    stakingProgramId,
    renderAction,
  }: {
    stakingProgramId: string;
    renderAction?: () => React.ReactNode;
  }) => (
    <div>
      card:{stakingProgramId}
      {renderAction?.()}
    </div>
  ),
}));
jest.mock(
  '../../../../components/SelectStakingPage/components/SelectStakingButton',
  () => ({ SelectStakingButton: () => null }),
);

const renderWithDefault = (defaultStakingProgramId: string) => {
  (useServices as jest.Mock).mockReturnValue({
    selectedAgentConfig: { defaultStakingProgramId },
  });
  render(<ConfigureActivityRewards onChangeConfiguration={jest.fn()} />);
};

describe('ConfigureActivityRewards', () => {
  it('offers Unstaked as the default configuration of an agent that stakes optionally', () => {
    renderWithDefault('no_staking');

    expect(screen.getByText('Default configuration')).toBeInTheDocument();
    expect(screen.getByText('card:no_staking')).toBeInTheDocument();
  });

  it('keeps recommending the default contract of a staking agent', () => {
    renderWithDefault('omenstrat_i');

    expect(screen.getByText('Recommended configuration')).toBeInTheDocument();
  });

  it('sets Change Configuration at middle size, 12px from Continue and 24px below the card (row 116b)', () => {
    renderWithDefault('omenstrat_i');

    const button = screen.getByRole('button', {
      name: 'Change Configuration',
    });
    expect(button).not.toHaveClass('ant-btn-lg');
    expect(button.parentElement).toHaveClass('mt-24');
    expect(button.parentElement).toHaveStyle({ gap: '12px' });
  });
});
