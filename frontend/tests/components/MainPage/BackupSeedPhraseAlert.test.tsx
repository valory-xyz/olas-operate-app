import { render, screen } from '@testing-library/react';

import { BackupSeedPhraseAlert } from '../../../components/MainPage/BackupSeedPhraseAlert';

jest.mock('../../../components/ui', () => ({
  Alert: jest.requireActual('../../helpers/alertMock').alertMock,
}));
jest.mock('../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
  useRecoveryPhraseBackup: () => ({ isBackedUp: false }),
  useMnemonicExists: () => ({ mnemonicExists: true }),
}));

describe('BackupSeedPhraseAlert', () => {
  it('takes the roomier padding of an alert with a stacked button (row 44)', () => {
    render(<BackupSeedPhraseAlert />);
    expect(
      screen.getByRole('button', { name: 'Back Up Recovery Phrase' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
