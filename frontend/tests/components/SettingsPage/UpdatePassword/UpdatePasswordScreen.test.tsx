import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';

import { UpdatePasswordScreen } from '../../../../components/SettingsPage/UpdatePassword';
import { PAGES, SETUP_SCREEN } from '../../../../constants';
import {
  ERROR_CODE,
  INCORRECT_PASSWORD_MESSAGE,
} from '../../../../constants/errors';
import { SettingsScreenMap } from '../../../../constants/screen';
import { PasswordAttemptsError } from '../../../../utils/error';
import {
  blockedLimiterCases,
  mockOnPasswordRefused,
  mockUsePasswordLimiter,
  passwordLimiterOpen,
  passwordLimiterSlowed,
} from '../../../helpers/passwordLimiterMock';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

const mockGoto = jest.fn();
const mockSetupGoto = jest.fn();
const mockPageGoto = jest.fn();
const mockSuccess = jest.fn();
const mockError = jest.fn();

jest.mock('../../../../hooks', () => ({
  useSettings: () => ({
    screen: SettingsScreenMap.UpdatePassword,
    goto: mockGoto,
  }),
  useSetup: () => ({ goto: mockSetupGoto }),
  usePageState: () => ({ goto: mockPageGoto }),
  usePasswordLimiter: () => mockUsePasswordLimiter(),
}));

jest.mock('../../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ success: mockSuccess, error: mockError }),
}));

jest.mock('../../../../service/Account', () => ({
  AccountService: {
    updateAccount: jest.fn(),
  },
}));

jest.mock('../../../../components/ui', () => ({
  Alert: (props: { type: string; message: string; showIcon?: boolean }) => (
    <div data-testid="alert" data-type={props.type}>
      {props.message}
    </div>
  ),
  BackButton: (props: { onPrev: () => void }) => (
    <button data-testid="back-button" onClick={props.onPrev}>
      Back
    </button>
  ),
  CardFlex: (props: { children?: React.ReactNode }) => (
    <div>{props.children}</div>
  ),
  narrowCardStyles: jest.requireActual(
    '../../../../components/ui/styles/cardStyles',
  ).narrowCardStyles,
  FormLabel: (props: { children?: React.ReactNode }) => (
    <label>{props.children}</label>
  ),
  RequiredMark: (label: React.ReactNode) => label,
}));

jest.mock('../../../../components/ui/forms', () => {
  const actual = jest.requireActual('../../../../components/ui/forms');
  return {
    ...actual,
    PasswordStrength: (props: { score: number }) => (
      <div data-testid="password-strength" data-score={props.score} />
    ),
  };
});

jest.mock('zxcvbn', () => ({
  __esModule: true,
  default: (password: string) => ({
    score: Math.min(password.length > 12 ? 4 : password.length > 8 ? 2 : 1, 4),
  }),
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

// ---------------------------------------------------------------------------
// Typed mock references
// ---------------------------------------------------------------------------

const { AccountService } = jest.requireMock('../../../../service/Account') as {
  AccountService: { updateAccount: jest.Mock };
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const fillField = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
};

const getSubmitButton = () =>
  screen.getByRole('button', { name: 'Update Password' });

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('UpdatePasswordScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AccountService.updateAccount.mockResolvedValue({});
    mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
  });

  const fillValidForm = () =>
    act(async () => {
      fillField('Current password', 'oldpassword');
      fillField('New password', 'newpassword123!');
      fillField('Confirm new password', 'newpassword123!');
    });

  describe('too many attempts', () => {
    it.each(blockedLimiterCases)(
      'shows %s as the current password error and disables the CTA',
      async (_case, limiter, message) => {
        mockUsePasswordLimiter.mockReturnValue(limiter());
        render(<UpdatePasswordScreen />);
        await fillValidForm();

        expect(screen.getByText(message)).toBeInTheDocument();
        expect(getSubmitButton()).toBeDisabled();
      },
    );

    it('goes from a wrong password to the countdown and back to the field error once open', async () => {
      AccountService.updateAccount.mockRejectedValue(
        new Error(
          `Failed to update password: ${ERROR_CODE.MSG_INVALID_PASSWORD}`,
        ),
      );
      const { rerender } = render(<UpdatePasswordScreen />);
      await fillValidForm();
      await act(async () => {
        fireEvent.click(getSubmitButton());
      });
      await waitFor(() =>
        expect(
          screen.getByText(INCORRECT_PASSWORD_MESSAGE),
        ).toBeInTheDocument(),
      );

      const countdown = passwordLimiterSlowed(4);
      mockUsePasswordLimiter.mockReturnValue(countdown);
      rerender(<UpdatePasswordScreen />);
      expect(screen.getByText(countdown.message!)).toBeInTheDocument();
      expect(
        screen.queryByText(INCORRECT_PASSWORD_MESSAGE),
      ).not.toBeInTheDocument();
      expect(getSubmitButton()).toBeDisabled();

      mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
      rerender(<UpdatePasswordScreen />);
      expect(screen.queryByText(countdown.message!)).not.toBeInTheDocument();
      expect(screen.getByText(INCORRECT_PASSWORD_MESSAGE)).toBeInTheDocument();
      expect(getSubmitButton()).toBeEnabled();
    });

    it('records a refused try instead of showing an error', async () => {
      const refusal = new PasswordAttemptsError('slowed', 5);
      AccountService.updateAccount.mockRejectedValue(refusal);
      render(<UpdatePasswordScreen />);
      await fillValidForm();

      await act(async () => {
        fireEvent.click(getSubmitButton());
      });

      await waitFor(() =>
        expect(mockOnPasswordRefused).toHaveBeenCalledWith(refusal),
      );
      expect(mockError).not.toHaveBeenCalled();
      expect(
        screen.queryByText(INCORRECT_PASSWORD_MESSAGE),
      ).not.toBeInTheDocument();
    });
  });

  it('renders the form with title, description, and info alert', () => {
    render(<UpdatePasswordScreen />);
    expect(screen.getByText('Set New Password')).toBeInTheDocument();
    expect(
      screen.getByText('Change the password you use to unlock Pearl.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-type', 'info');
  });

  it('sets the column in the shared 516px narrow card width (row 203a)', () => {
    const { container } = render(<UpdatePasswordScreen />);
    expect(container.firstElementChild).toHaveStyle({
      width: '516px',
      margin: '0 auto',
    });
  });

  describe('CTA disabled states', () => {
    it('disables CTA when all fields are empty', () => {
      render(<UpdatePasswordScreen />);
      expect(getSubmitButton()).toBeDisabled();
    });

    it('disables CTA when only current password is filled', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('Current password', 'oldpassword');
      });
      expect(getSubmitButton()).toBeDisabled();
    });

    it('disables CTA when passwords do not match', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'differentpassword');
      });
      expect(getSubmitButton()).toBeDisabled();
    });

    it('disables CTA when passwords match but are too short', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'short');
        fillField('Confirm new password', 'short');
      });
      expect(screen.getByText('Passwords match')).toBeInTheDocument();
      expect(getSubmitButton()).toBeDisabled();
    });

    it('enables CTA when all fields are filled and passwords match', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'newpassword123!');
      });
      expect(getSubmitButton()).not.toBeDisabled();
    });
  });

  describe('password match/mismatch captions', () => {
    it('shows "Passwords match" when passwords match', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'newpassword123!');
      });
      expect(screen.getByText('Passwords match')).toBeInTheDocument();
    });

    it('shows "Passwords don\'t match" when passwords mismatch', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'differentpass');
      });
      expect(screen.getByText("Passwords don't match")).toBeInTheDocument();
    });
  });

  describe('password strength indicator', () => {
    it('shows PasswordStrength when new password is valid', async () => {
      render(<UpdatePasswordScreen />);
      await act(async () => {
        fillField('New password', 'validpass');
      });
      expect(screen.getByText(/Password strength:/)).toBeInTheDocument();
    });
  });

  describe('form submission', () => {
    it('ignores a programmatic submit while passwords do not match', async () => {
      render(<UpdatePasswordScreen />);

      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'differentpass');
      });

      await act(async () => {
        fireEvent.submit(
          screen.getByLabelText('New password').closest('form')!,
        );
      });

      expect(AccountService.updateAccount).not.toHaveBeenCalled();
    });

    it('calls updateAccount and shows success toast on success', async () => {
      render(<UpdatePasswordScreen />);

      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'newpassword123!');
      });

      await act(async () => {
        fireEvent.click(getSubmitButton());
      });

      await waitFor(() => {
        expect(AccountService.updateAccount).toHaveBeenCalledWith(
          'oldpassword',
          'newpassword123!',
        );
        expect(mockSuccess).toHaveBeenCalledWith('Password has been updated');
        expect(mockGoto).toHaveBeenCalledWith(SettingsScreenMap.Main);
      });
    });

    it('shows field error when backend rejects the current password', async () => {
      AccountService.updateAccount.mockRejectedValue(
        new Error(
          `Failed to update password: ${ERROR_CODE.MSG_INVALID_PASSWORD}`,
        ),
      );

      render(<UpdatePasswordScreen />);

      await act(async () => {
        fillField('Current password', 'wrongpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'newpassword123!');
      });

      await act(async () => {
        fireEvent.click(getSubmitButton());
      });

      await waitFor(() => {
        expect(
          screen.getByText(INCORRECT_PASSWORD_MESSAGE),
        ).toBeInTheDocument();
      });
    });

    it('shows error toast on other backend error', async () => {
      AccountService.updateAccount.mockRejectedValue(new Error('Server error'));

      render(<UpdatePasswordScreen />);

      await act(async () => {
        fillField('Current password', 'oldpassword');
        fillField('New password', 'newpassword123!');
        fillField('Confirm new password', 'newpassword123!');
      });

      await act(async () => {
        fireEvent.click(getSubmitButton());
      });

      await waitFor(() => {
        expect(mockError).toHaveBeenCalledWith('Server error');
      });
    });
  });

  describe('navigation', () => {
    it('navigates back to Settings main on back button click', () => {
      render(<UpdatePasswordScreen />);
      fireEvent.click(screen.getByTestId('back-button'));
      expect(mockGoto).toHaveBeenCalledWith(SettingsScreenMap.Main);
    });

    it('navigates to AccountRecovery on "Forgot your password?" click', () => {
      render(<UpdatePasswordScreen />);
      fireEvent.click(screen.getByText('Forgot your password?'));
      expect(mockSetupGoto).toHaveBeenCalledWith(SETUP_SCREEN.AccountRecovery);
      expect(mockPageGoto).toHaveBeenCalledWith(PAGES.Setup);
    });
  });
});
