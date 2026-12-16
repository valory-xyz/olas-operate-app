import { render, screen } from '@testing-library/react';

import { RecoveryModal } from '../../../components/SettingsPage/RecoveryModal';
import { expectRequiredMarkAfter } from '../../helpers/formLabel';

jest.mock('../../../hooks', () => ({
  useRecoveryPhraseBackup: () => ({ markAsBackedUp: jest.fn() }),
}));

jest.mock('../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock('../../../components/SettingsPage/useRecoverySeedPhrase', () => ({
  useRecoverySeedPhrase: () => ({
    isLoading: false,
    getRecoverySeedPhrase: jest.fn(),
    errorMessage: null,
  }),
}));

describe('RecoveryModal', () => {
  it('sets the password label as a form label with the asterisk after it (row 61e)', () => {
    render(<RecoveryModal open onClose={jest.fn()} />);

    expect(screen.getByText('Password')).toHaveClass(
      'text-neutral-secondary',
      'text-sm',
    );
    expectRequiredMarkAfter('Password');
  });
});
