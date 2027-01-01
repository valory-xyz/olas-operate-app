import { render, screen } from '@testing-library/react';

import { EnterPasswordBeforeWithdrawal } from '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/EnterPasswordBeforeWithdrawal';
import {
  INCORRECT_PASSWORD_MESSAGE,
  PASSWORD_ATTEMPTS_MESSAGE,
} from '../../../../../constants/errors';
import { PasswordCheck } from '../../../../../hooks/useValidatePassword';
import { makeBalanceStatus } from '../../../../helpers/factories';
import {
  blockedLimiterCases,
  mockUsePasswordLimiter,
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

const passwordCheck = (lastCheck: PasswordCheck | null) => ({
  isLoading: false,
  lastCheck,
  validatePassword: jest.fn(),
});

const prompt = () => (
  <EnterPasswordBeforeWithdrawal
    password="pass"
    balanceGuard={{ balance: makeBalanceStatus(), action: 'withdraw' }}
    onPasswordChange={jest.fn()}
    onWithdrawalFunds={jest.fn()}
    onCancel={jest.fn()}
  />
);

const renderPrompt = () => render(prompt());

const getSubmitButton = () =>
  screen.getByRole('button', { name: /Withdraw Funds/i });

describe('EnterPasswordBeforeWithdrawal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
    mockUseValidatePassword.mockReturnValue(passwordCheck(null));
  });

  it.each<[PasswordCheck, string]>([
    ['invalid', INCORRECT_PASSWORD_MESSAGE],
    ['failed', "Couldn't check your password. Nothing was sent. Try again."],
  ])('an %s check says what went wrong', (lastCheck, message) => {
    mockUseValidatePassword.mockReturnValue(passwordCheck(lastCheck));
    renderPrompt();

    expect(screen.getByTestId('error-alert')).toHaveTextContent(message);
    expect(getSubmitButton()).toBeEnabled();
  });

  it.each<PasswordCheck | null>([null, 'valid'])(
    'shows no message after a %s check',
    (lastCheck) => {
      mockUseValidatePassword.mockReturnValue(passwordCheck(lastCheck));
      renderPrompt();

      expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
      expect(getSubmitButton()).toBeEnabled();
    },
  );

  it('the countdown replaces an earlier wrong-password message', () => {
    mockUseValidatePassword.mockReturnValue(passwordCheck('invalid'));
    const { rerender } = renderPrompt();
    expect(screen.getByTestId('error-alert')).toHaveTextContent(
      INCORRECT_PASSWORD_MESSAGE,
    );

    mockUsePasswordLimiter.mockReturnValue(passwordLimiterSlowed(4));
    rerender(prompt());

    expect(screen.getByTestId('error-alert')).toHaveTextContent(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(4),
    );
    expect(getSubmitButton()).toBeDisabled();
  });

  it.each(blockedLimiterCases)(
    'shows %s in the error slot and disables Withdraw Funds',
    (_case, limiter, message) => {
      mockUsePasswordLimiter.mockReturnValue(limiter());
      mockUseValidatePassword.mockReturnValue(passwordCheck('refused'));
      renderPrompt();

      expect(screen.getByTestId('error-alert')).toHaveTextContent(message);
      expect(getSubmitButton()).toBeDisabled();
    },
  );

  it('shows no wrong-password message for a refused try once its wait ends', () => {
    mockUseValidatePassword.mockReturnValue(passwordCheck('refused'));
    renderPrompt();

    expect(screen.queryByTestId('error-alert')).not.toBeInTheDocument();
    expect(getSubmitButton()).toBeEnabled();
  });
});
