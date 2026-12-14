import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BackupWalletPasswordModal } from '../../../components/ui/BackupWalletPasswordModal';
import { BACKUP_WALLET_LINK_FAILED_MESSAGE } from '../../../constants/backupWallet';

const mockValidatePassword = jest.fn();

jest.mock('../../../hooks/useValidatePassword', () => ({
  useValidatePassword: () => ({
    isLoading: false,
    validatePassword: mockValidatePassword,
  }),
}));

jest.mock('../../../components/ui/Alert', () => ({
  Alert: ({ message }: { message: string }) => (
    <div data-testid="error-alert">{message}</div>
  ),
}));

jest.mock('../../../components/ui/Modal', () => ({
  Modal: ({ title, action }: { title: string; action: React.ReactNode }) => (
    <div data-testid="modal">
      <div>{title}</div>
      {action}
    </div>
  ),
}));

const submit = (password: string) => {
  fireEvent.change(screen.getByLabelText('Enter password'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
};

describe('BackupWalletPasswordModal', () => {
  const onValidPassword = jest.fn();
  const onClose = jest.fn();
  const renderModal = (open = true) =>
    render(
      <BackupWalletPasswordModal
        open={open}
        onValidPassword={onValidPassword}
        onClose={onClose}
      />,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    onValidPassword.mockResolvedValue(undefined);
  });

  it('renders nothing when closed', () => {
    const { container } = renderModal(false);
    expect(container.innerHTML).toBe('');
  });

  it('renders the existing title', () => {
    renderModal();
    expect(
      screen.getByText('Authorize Backup Wallet Setup'),
    ).toBeInTheDocument();
  });

  it('shows the invalid password error and does not continue', async () => {
    mockValidatePassword.mockResolvedValue(false);
    renderModal();

    submit('wrong');

    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        'Password is not valid. Please try again.',
      ),
    );
    expect(onValidPassword).not.toHaveBeenCalled();
  });

  it('passes a valid password on', async () => {
    mockValidatePassword.mockResolvedValue(true);
    renderModal();

    submit('correct');

    await waitFor(() =>
      expect(onValidPassword).toHaveBeenCalledWith('correct'),
    );
    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText('Enter password')).toHaveValue(''),
    );
  });

  it('keeps the modal open with the link-failure message when the action throws', async () => {
    mockValidatePassword.mockResolvedValue(true);
    onValidPassword.mockRejectedValue(new Error('offline'));
    renderModal();

    submit('correct');

    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        BACKUP_WALLET_LINK_FAILED_MESSAGE,
      ),
    );
    expect(screen.getByTestId('modal')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Cancel closes the modal and clears the password', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Enter password'), {
      target: { value: 'typed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByLabelText('Enter password')).toHaveValue('');
  });
});
