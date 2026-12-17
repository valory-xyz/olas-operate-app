import { render, screen } from '@testing-library/react';

import { EnterPasswordBeforeWithdrawal } from '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/EnterPasswordBeforeWithdrawal';
import { PASSWORD_ATTEMPTS_MESSAGE } from '../../../../../constants/errors';
import {
  mockUsePasswordLimiter,
  passwordLimiterLocked,
  passwordLimiterOpen,
  passwordLimiterSlowed,
} from '../../../../helpers/passwordLimiterMock';

const mockUseValidatePassword = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useValidatePassword: () => mockUseValidatePassword(),
  usePasswordLimiter: () => mockUsePasswordLimiter(),
}));

jest.mock('../../../../../components/ui', () => ({
  Alert: ({ message }: { message: string }) => (
    <div data-testid="error-alert">{message}</div>
  ),
}));

const INCORRECT_PASSWORD = 'Incorrect password. Please try again.';

const passwordCheck = (overrides: {
  isError?: boolean;
  isRefused?: boolean;
}) => ({
  isLoading: false,
  isError: false,
  isRefused: false,
  validatePassword: jest.fn(),
  ...overrides,
});

const renderPrompt = () =>
  render(
    <EnterPasswordBeforeWithdrawal
      password="pass"
      onPasswordChange={jest.fn()}
      isSubmitDisabled={false}
      onWithdrawalFunds={jest.fn()}
      onCancel={jest.fn()}
    />,
  );

const getSubmitButton = () =>
  screen.getByRole('button', { name: /Withdraw Funds/i });

describe('EnterPasswordBeforeWithdrawal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
    mockUseValidatePassword.mockReturnValue(passwordCheck({}));
  });

  it('wrong password keeps the existing message', () => {
    mockUseValidatePassword.mockReturnValue(passwordCheck({ isError: true }));
    renderPrompt();

    expect(screen.getByTestId('error-alert')).toHaveTextContent(
      INCORRECT_PASSWORD,
    );
    expect(getSubmitButton()).toBeEnabled();
  });

  it.each([
    [
      'the countdown',
      () => passwordLimiterSlowed(4),
      PASSWORD_ATTEMPTS_MESSAGE.slowed(4),
    ],
    [
      'the restart message',
      passwordLimiterLocked,
      PASSWORD_ATTEMPTS_MESSAGE.locked,
    ],
  ])(
    'shows %s in the error slot and disables Withdraw Funds',
    (_case, limiter, message) => {
      mockUsePasswordLimiter.mockReturnValue(limiter());
      mockUseValidatePassword.mockReturnValue(
        passwordCheck({ isError: true, isRefused: true }),
      );
      renderPrompt();

      expect(screen.getByTestId('error-alert')).toHaveTextContent(message);
      expect(getSubmitButton()).toBeDisabled();
    },
  );

  it('shows no wrong-password message for a refused try once its wait ends', () => {
    mockUseValidatePassword.mockReturnValue(
      passwordCheck({ isError: true, isRefused: true }),
    );
    renderPrompt();

    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    expect(getSubmitButton()).toBeEnabled();
  });
});
