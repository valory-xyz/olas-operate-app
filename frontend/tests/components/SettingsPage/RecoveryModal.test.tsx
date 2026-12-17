import { render, screen } from '@testing-library/react';

import { RecoveryModal } from '../../../components/SettingsPage/RecoveryModal';
import {
  blockedLimiterCases,
  mockUsePasswordLimiter,
  passwordLimiterOpen,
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

const seedPhraseState = (overrides: { errorMessage?: string | null }) => ({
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

  it.each(blockedLimiterCases)(
    'shows %s in the error slot and disables Reveal',
    (_case, limiter, message) => {
      mockUsePasswordLimiter.mockReturnValue(limiter());
      render(<RecoveryModal open onClose={jest.fn()} />);

      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(getRevealButton()).toBeDisabled();
    },
  );
});
