import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { BackupWalletPasswordModal } from '../../../components/ui/BackupWalletPasswordModal';
import { BACKUP_WALLET_LINK_FAILED_MESSAGE } from '../../../constants/backupWallet';
import { PASSWORD_ATTEMPTS_MESSAGE } from '../../../constants/errors';
import { PasswordAttemptsError } from '../../../utils/error';
import { expectRequiredMarkAfter } from '../../helpers/formLabel';
import {
  blockedLimiterCases,
  mockOnPasswordRefused,
  mockUsePasswordLimiter,
  passwordLimiterOpen,
  passwordLimiterSlowed,
} from '../../helpers/passwordLimiterMock';

const mockCheckPassword = jest.fn();

jest.mock('../../../hooks/useValidatePassword', () => ({
  useValidatePassword: () => ({
    checkPassword: mockCheckPassword,
  }),
}));

jest.mock('../../../hooks/usePasswordLimiter', () => ({
  usePasswordLimiter: () => mockUsePasswordLimiter(),
}));

jest.mock('../../../components/ui/Alert', () => ({
  Alert: ({ message }: { message: string }) => (
    <div data-testid="error-alert">{message}</div>
  ),
}));

jest.mock('../../../components/ui/Modal', () => ({
  Modal: ({
    title,
    action,
    closable,
    onCancel,
  }: {
    title: string;
    action: React.ReactNode;
    closable: boolean;
    onCancel: () => void;
  }) => (
    <div data-testid="modal">
      <div>{title}</div>
      {closable && <button aria-label="Close" onClick={onCancel} />}
      {/* Escape or a mask click reach onCancel whatever closable is. */}
      <button aria-label="Dismiss" onClick={onCancel} />
      {action}
    </div>
  ),
}));

const submit = (password: string) => {
  fireEvent.change(screen.getByLabelText(/^Enter password/), {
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
    mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
  });

  describe('too many attempts', () => {
    it.each(blockedLimiterCases)(
      'shows %s in the error slot and disables Continue',
      (_case, limiter, message) => {
        mockUsePasswordLimiter.mockReturnValue(limiter());
        renderModal();

        expect(screen.getByTestId('error-alert')).toHaveTextContent(message);
        expect(
          screen.getByRole('button', { name: /Continue/i }),
        ).toBeDisabled();
      },
    );

    it('reads the limiter state only once opened', () => {
      const { rerender } = renderModal(false);
      expect(mockUsePasswordLimiter).not.toHaveBeenCalled();

      rerender(
        <BackupWalletPasswordModal
          open
          onValidPassword={onValidPassword}
          onClose={onClose}
        />,
      );

      expect(mockUsePasswordLimiter).toHaveBeenCalled();
    });

    it('shows nothing new for a refused try; the limiter shows it', async () => {
      mockCheckPassword.mockResolvedValue('refused');
      renderModal();

      await act(async () => submit('pass'));

      await waitFor(() => expect(mockCheckPassword).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: /Continue/i }),
        ).not.toHaveClass('ant-btn-loading'),
      );
      expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
      expect(onValidPassword).not.toHaveBeenCalled();
    });

    it('the countdown replaces an earlier wrong-password message', async () => {
      mockCheckPassword.mockResolvedValue('invalid');
      const { rerender } = renderModal();
      submit('wrong');
      await waitFor(() =>
        expect(screen.getByTestId('error-alert')).toHaveTextContent(
          'Password is not valid. Please try again.',
        ),
      );

      mockUsePasswordLimiter.mockReturnValue(passwordLimiterSlowed(4));
      rerender(
        <BackupWalletPasswordModal
          open
          onValidPassword={onValidPassword}
          onClose={onClose}
        />,
      );

      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        PASSWORD_ATTEMPTS_MESSAGE.slowed(4),
      );
    });

    it('records a refusal from the backup wallet request', async () => {
      const refusal = new PasswordAttemptsError('locked', null);
      mockCheckPassword.mockResolvedValue('valid');
      onValidPassword.mockRejectedValue(refusal);
      jest.spyOn(console, 'error').mockImplementation(() => {});
      renderModal();

      submit('pass');

      await waitFor(() =>
        expect(mockOnPasswordRefused).toHaveBeenCalledWith(refusal),
      );
      expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    });
  });

  it('renders nothing when closed', () => {
    const { container } = renderModal(false);
    expect(container.innerHTML).toBe('');
  });

  it('renders the Authorize Backup Wallet Setup title', () => {
    renderModal();
    expect(
      screen.getByText('Authorize Backup Wallet Setup'),
    ).toBeInTheDocument();
  });

  it('sets the label as a form label with the asterisk after it (row 61e)', () => {
    renderModal();
    expect(screen.getByText('Enter password')).toHaveClass(
      'text-neutral-secondary',
      'text-sm',
    );
    expectRequiredMarkAfter('Enter password');
  });

  it('shows the invalid password error and does not continue', async () => {
    mockCheckPassword.mockResolvedValue('invalid');
    renderModal();

    submit('wrong');

    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        'Password is not valid. Please try again.',
      ),
    );
    expect(onValidPassword).not.toHaveBeenCalled();
  });

  it('shows a failed password check as a link failure, not a wrong password', async () => {
    mockCheckPassword.mockResolvedValue('failed');
    renderModal();

    submit('correct');

    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        BACKUP_WALLET_LINK_FAILED_MESSAGE,
      ),
    );
    expect(onValidPassword).not.toHaveBeenCalled();
  });

  it('clears the invalid password error once the right password is entered', async () => {
    mockCheckPassword
      .mockResolvedValueOnce('invalid')
      .mockResolvedValueOnce('valid');
    renderModal();

    submit('wrong');
    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toHaveTextContent(
        'Password is not valid. Please try again.',
      ),
    );
    submit('correct');

    await waitFor(() =>
      expect(onValidPassword).toHaveBeenCalledWith('correct'),
    );
    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
  });

  it('passes a valid password on', async () => {
    mockCheckPassword.mockResolvedValue('valid');
    renderModal();

    submit('correct');

    await waitFor(() =>
      expect(onValidPassword).toHaveBeenCalledWith('correct'),
    );
    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText(/^Enter password/)).toHaveValue(''),
    );
  });

  it('keeps the modal open with the link-failure message when the action throws', async () => {
    mockCheckPassword.mockResolvedValue('valid');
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

  it('takes its title from the caller', () => {
    render(
      <BackupWalletPasswordModal
        open
        title="Authorize Wallet Update"
        onValidPassword={onValidPassword}
        onClose={onClose}
      />,
    );
    expect(screen.getByText('Authorize Wallet Update')).toBeInTheDocument();
  });

  it('clears a link failure when dismissed, so a retry starts clean', async () => {
    mockCheckPassword.mockResolvedValue('valid');
    onValidPassword.mockRejectedValueOnce(new Error('offline'));
    renderModal();

    submit('correct');
    await waitFor(() =>
      expect(screen.getByTestId('error-alert')).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    submit('correct');
    await waitFor(() => expect(onValidPassword).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
  });

  it('cannot be dismissed while the link is in flight', async () => {
    mockCheckPassword.mockResolvedValue('valid');
    let finishLink: () => void = () => undefined;
    onValidPassword.mockReturnValue(
      new Promise<void>((resolve) => {
        finishLink = resolve;
      }),
    );
    renderModal();

    submit('correct');
    await waitFor(() => expect(onValidPassword).toHaveBeenCalled());

    expect(screen.getByLabelText(/^Enter password/)).toBeDisabled();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeDisabled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    });
    expect(mockCheckPassword).toHaveBeenCalledTimes(1);
    expect(onValidPassword).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => finishLink());
    expect(screen.getByLabelText(/^Enter password/)).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('cannot be dismissed while the password is being checked', async () => {
    let finishCheck: (check: string) => void = () => undefined;
    mockCheckPassword.mockReturnValue(
      new Promise<string>((resolve) => {
        finishCheck = resolve;
      }),
    );
    renderModal();

    submit('correct');
    await waitFor(() => expect(mockCheckPassword).toHaveBeenCalled());

    expect(screen.getByLabelText(/^Enter password/)).toBeDisabled();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => finishCheck('valid'));
    expect(onValidPassword).toHaveBeenCalledTimes(1);
  });

  it('Cancel closes the modal and clears the password', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/^Enter password/), {
      target: { value: 'typed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByLabelText(/^Enter password/)).toHaveValue('');
  });
});
