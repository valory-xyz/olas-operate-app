import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { StakingContractCard } from '../../components/StakingContractCard';
import { EvmChainIdMap } from '../../constants/chains';
import { SHADOW } from '../../constants/theme/shadows';
import { useServices } from '../../hooks';
import { useStakingContractContext } from '../../hooks/useStakingContractDetails';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../config/stakingPrograms', () => ({
  STAKING_PROGRAMS: { 100: { connect_i: { name: 'Connect I', id: '0x1' } } },
}));
jest.mock('../../hooks', () => ({ useServices: jest.fn() }));
jest.mock('../../hooks/useStakingContractDetails', () => ({
  useStakingContractContext: jest.fn(),
}));
jest.mock('../../components/SelectStakingPage/hooks/useStakingDetails', () => ({
  useEachStakingDetails: () => ({ slotsLeft: 40, totalSlots: 44 }),
}));

beforeEach(() => {
  (useServices as jest.Mock).mockReturnValue({
    selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Gnosis },
  });
  (useStakingContractContext as jest.Mock).mockReturnValue({
    allStakingContractDetailsRecord: {
      connect_i: {
        apy: 12,
        rewardsPerWorkPeriod: 0.68,
        olasStakeRequired: 5000,
      },
    },
  });
});

describe('StakingContractCard', () => {
  it('shows the Unstaked option as 0 OLAS reward and 0 OLAS deposit, with no APR', () => {
    render(
      <StakingContractCard
        stakingProgramId="no_staking"
        renderAction={() => <button>Select</button>}
      />,
    );

    expect(screen.getByText('Unstaked')).toBeInTheDocument();
    expect(screen.getByText('0 OLAS – activity reward')).toBeInTheDocument();
    expect(screen.getByText('0 OLAS – required deposit')).toBeInTheDocument();
    expect(screen.queryByText('APR')).toBeNull();
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument();
  });

  it('shows a contract with its APR, reward and deposit', () => {
    render(<StakingContractCard stakingProgramId="connect_i" />);

    expect(screen.getByText('12%')).toBeInTheDocument();
    expect(screen.getByText('APR')).toBeInTheDocument();
    expect(
      screen.getByText('~0.68 OLAS – activity reward'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('5000 OLAS – required deposit'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Unstaked')).toBeNull();
  });

  it('sets the APR value 10px from its icon, on the label baseline 8px away (rows 115a, 115b)', () => {
    render(<StakingContractCard stakingProgramId="connect_i" />);

    const valueRow = screen.getByText('12%').parentElement as HTMLElement;
    expect(valueRow).toHaveClass('ant-flex-align-baseline');
    expect(valueRow).toHaveStyle({ gap: '8px' });
    expect(valueRow.parentElement).toHaveStyle({ gap: '10px' });
  });

  it('opens the configuration popover with 12px corners, a rim and no arrow (rows 115f-115h)', async () => {
    render(<StakingContractCard stakingProgramId="connect_i" />);

    // the info icon closes the header row
    fireEvent.mouseEnter(
      screen.getByText('APR').closest('.ant-flex-justify-space-between')
        ?.lastElementChild as Element,
    );

    const title = await screen.findByText('Configuration details');
    const popover = title.closest('.ant-popover') as HTMLElement;
    const inner = popover.querySelector('.ant-popover-inner') as HTMLElement;
    expect(inner.style.borderRadius).toBe('12px');
    expect(inner.style.boxShadow).toBe(SHADOW.POPOVER_EDGED);
    expect(popover.querySelector('.ant-popover-arrow')).toBeNull();
  });

  it('shows no "undefined" while the contract details load', () => {
    (useStakingContractContext as jest.Mock).mockReturnValue({
      allStakingContractDetailsRecord: {},
    });
    render(<StakingContractCard stakingProgramId="connect_i" />);

    expect(screen.queryByText(/undefined/)).toBeNull();
    expect(screen.getByText('~ OLAS – activity reward')).toBeInTheDocument();
  });
});
