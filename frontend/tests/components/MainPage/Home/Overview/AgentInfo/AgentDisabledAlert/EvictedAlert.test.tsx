import { render, screen } from '@testing-library/react';
import React from 'react';

import { EvictedAlert } from '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/EvictedAlert';
import { useServices } from '../../../../../../../hooks';
import { useActiveStakingContractDetails } from '../../../../../../../hooks/useStakingContractDetails';

jest.mock('../../../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../../../helpers/alertMock').alertMock,
}));
jest.mock('../../../../../../../hooks', () => ({ useServices: jest.fn() }));
jest.mock('../../../../../../../hooks/useStakingContractDetails', () => ({
  useActiveStakingContractDetails: jest.fn(),
}));
jest.mock('../../../../../../../utils/time', () => ({
  formatToShortDateTime: () => 'Nov 18, 10:00',
}));

const setup = (canRunWhileEvicted?: boolean, selectedAgentType = 'trader') => {
  (useActiveStakingContractDetails as jest.Mock).mockReturnValue({
    evictionExpiresAt: 1_795_000_000,
  });
  (useServices as jest.Mock).mockReturnValue({
    selectedAgentConfig: { canRunWhileEvicted },
    selectedAgentType,
  });
  render(<EvictedAlert />);
  return screen.getByText(TITLE).nextElementSibling?.textContent;
};

const TITLE = 'Agent is temporarily evicted';

describe('EvictedAlert', () => {
  it('tells an agent that can run evicted that it can still collect winnings', () => {
    expect(setup(true)).toBe(
      "The agent didn't meet staking requirements, and will be evicted until Nov 18, 10:00 (UTC). Until then it earns no staking rewards and places no trades. You can still run it to collect winnings from past trades.",
    );
  });

  it('keeps the banner of every other agent as it was', () => {
    expect(setup(undefined)).toBe(
      "The agent didn't meet staking requirements for three consecutive epochs, and will be evicted until Nov 18, 10:00 (UTC). You can run it again after the eviction period ends.",
    );
  });

  it('keeps the roomier padding of an alert with a title (row 44)', () => {
    setup();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });

  it('shows the title as its own medium-weight block (rows 71b, 71c)', () => {
    setup();
    expect(screen.getByText(TITLE)).toHaveClass('text-sm', 'font-weight-500');
  });

  it('tells a Connect agent it is still usable from its coding tool', () => {
    expect(setup(true, 'connect')).toBe(
      "The agent didn't make its Marketplace request in two epochs in a row, and will be evicted until Nov 18, 10:00 (UTC). Until then it isn't eligible for OLAS activity rewards. You can keep using it from your coding tool.",
    );
  });
});
