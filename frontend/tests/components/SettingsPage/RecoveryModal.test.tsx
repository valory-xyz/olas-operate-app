import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';

import { RecoveryModal } from '../../../components/SettingsPage/RecoveryModal';
import { PASSWORD_ATTEMPTS_MESSAGE } from '../../../constants/errors';
import { PasswordAttemptsError } from '../../../utils/error';
import {
  mockOnPasswordRefused,
  mockUsePasswordLimiter,
  passwordLimiterLocked,
  passwordLimiterOpen,
  passwordLimiterSlowed,
} from '../../helpers/passwordLimiterMock';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../hooks', () => ({
  useRecoveryPhraseBackup: () => ({ markAsBackedUp: jest.fn() }),
  usePasswordLimiter: () => mockUsePasswordLimiter(),
}));

jest.mock('../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ success: jest.fn(), error: jest.fn() }),
}));

const mockUseRecoverySeedPhrase = jest.fn();
jest.mock('../../../components/SettingsPage/useRecoverySeedPhrase', () => ({
  useRecoverySeedPhrase: () => mockUseRecoverySeedPhrase(),
}));

jest.mock('../../../components/ui', () => ({
  Modal: ({ action }: { action: React.ReactNode }) => <div>{action}</div>,
  FormLabel: ({ children }: { children?: React.ReactNode }) => (
    <label htmlFor="password">{children}</label>
  ),
  RequiredMark: (label: React.ReactNode) => label,
}));

const WRONG_PASSWORD = 'Password is not valid.';

const seedPhraseState = (overrides: {
  errorMessage?: string | null;
  getRecoverySeedPhrase?: jest.Mock;
}) => ({
  isLoading: false,
  errorMessage: null,
  getRecoverySeedPhrase: jest.fn(),
  ...overrides,
});

const getRevealButton = () =>
  screen.getByRole('button', { name: /Reveal Recovery Phrase/i });

describe('RecoveryModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
    mockUseRecoverySeedPhrase.mockReturnValue(seedPhraseState({}));
  });

  it('wrong password keeps the existing message', () => {
    mockUseRecoverySeedPhrase.mockReturnValue(
      seedPhraseState({ errorMessage: WRONG_PASSWORD }),
    );
    render(<RecoveryModal open onClose={jest.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent(WRONG_PASSWORD);
    expect(getRevealButton()).toBeEnabled();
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
    'shows %s in the error slot and disables Reveal',
    (_case, limiter, message) => {
      mockUsePasswordLimiter.mockReturnValue(limiter());
      render(<RecoveryModal open onClose={jest.fn()} />);

      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(getRevealButton()).toBeDisabled();
    },
  );

  it('records a refused try for the password limiter', async () => {
    const refusal = new PasswordAttemptsError('slowed', 5);
    const getRecoverySeedPhrase = jest.fn().mockRejectedValue(refusal);
    mockUseRecoverySeedPhrase.mockReturnValue(
      seedPhraseState({ getRecoverySeedPhrase }),
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});
    render(<RecoveryModal open onClose={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'pass' },
    });
    await act(async () => {
      fireEvent.click(getRevealButton());
    });

    await waitFor(() =>
      expect(mockOnPasswordRefused).toHaveBeenCalledWith(refusal),
    );
  });
});
