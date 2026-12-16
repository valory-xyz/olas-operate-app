import { fireEvent, render, screen } from '@testing-library/react';

import {
  TransactionFailed,
  WithdrawalFailed,
} from '../../../components/ui/TransactionFailed';

const mockToggleSupportModal = jest.fn();
jest.mock('../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: mockToggleSupportModal }),
}));

jest.mock('../../../components/custom-icons', () => ({
  WarningOutlined: () => <span data-testid="warning-icon" />,
}));

describe('TransactionFailed', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the given title as a level-5 heading and the description', () => {
    render(
      <TransactionFailed
        title="Transfer Failed"
        description="Something went wrong."
        onTryAgain={jest.fn()}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 5, name: 'Transfer Failed' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
  });

  it('retries on Try Again', () => {
    const onTryAgain = jest.fn();
    render(
      <TransactionFailed
        title="Transfer Failed"
        description="Something went wrong."
        onTryAgain={onTryAgain}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

    expect(onTryAgain).toHaveBeenCalledTimes(1);
    expect(mockToggleSupportModal).not.toHaveBeenCalled();
  });

  it('opens the support modal on Contact Support', () => {
    const onTryAgain = jest.fn();
    render(
      <TransactionFailed
        title="Transfer Failed"
        description="Something went wrong."
        onTryAgain={onTryAgain}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Contact Support' }));

    expect(mockToggleSupportModal).toHaveBeenCalledTimes(1);
    expect(onTryAgain).not.toHaveBeenCalled();
  });
});

describe('WithdrawalFailed', () => {
  it('words the failure as a withdrawal', () => {
    render(<WithdrawalFailed onTryAgain={jest.fn()} />);

    expect(
      screen.getByRole('heading', { level: 5, name: 'Withdrawal Failed' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Something went wrong with your withdrawal. Please try again or contact Valory support.',
      ),
    ).toBeInTheDocument();
  });
});
