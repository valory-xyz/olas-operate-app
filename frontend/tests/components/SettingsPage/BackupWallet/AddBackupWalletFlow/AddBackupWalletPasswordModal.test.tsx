import { fireEvent, render, screen } from '@testing-library/react';

import { AddBackupWalletPasswordModal } from '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletPasswordModal';
import { SettingsScreenMap } from '../../../../../constants/screen';

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: mockGoto }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletContext',
  () => ({ useAddBackupWallet: () => ({ setPassword: mockSetPassword }) }),
);

jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal: ({
    onValidPassword,
  }: {
    onValidPassword: (password: string) => Promise<void>;
  }) => (
    <button onClick={() => onValidPassword('correct')}>valid password</button>
  ),
}));

describe('AddBackupWalletPasswordModal', () => {
  it('stores the password, closes and goes to the method screen', () => {
    const onClose = jest.fn();
    render(<AddBackupWalletPasswordModal open onClose={onClose} />);

    fireEvent.click(screen.getByText('valid password'));

    expect(mockSetPassword).toHaveBeenCalledWith('correct');
    expect(onClose).toHaveBeenCalled();
    expect(mockGoto).toHaveBeenCalledWith(
      SettingsScreenMap.AddBackupWalletMethod,
    );
  });
});
