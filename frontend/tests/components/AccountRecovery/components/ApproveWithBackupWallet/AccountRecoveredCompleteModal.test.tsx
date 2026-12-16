import { render, screen } from '@testing-library/react';

import { AccountRecoveredCompleteModal } from '../../../../../components/AccountRecovery/components/ApproveWithBackupWallet/AccountRecoveredCompleteModal';

jest.mock('../../../../../hooks', () => ({
  useSetup: () => ({ goto: jest.fn() }),
}));

describe('AccountRecoveredCompleteModal', () => {
  it('titles the success modal with a level 5 heading (rows 46e-46v)', () => {
    render(<AccountRecoveredCompleteModal />);

    expect(
      screen.getByRole('heading', {
        level: 5,
        name: 'Pearl Account Recovered!',
      }),
    ).toBeInTheDocument();
  });
});
