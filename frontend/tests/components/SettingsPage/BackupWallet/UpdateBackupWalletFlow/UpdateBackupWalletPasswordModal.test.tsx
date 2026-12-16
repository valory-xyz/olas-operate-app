import { fireEvent, render, screen } from '@testing-library/react';

import { UpdateBackupWalletPasswordModal } from '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletPasswordModal';
import { SettingsScreenMap } from '../../../../../constants/screen';
import { backupWalletPasswordModalProps } from '../../../../helpers/backupWalletPasswordModalMock';

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: mockGoto }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletContext',
  () => ({ useUpdateBackupWallet: () => ({ setPassword: mockSetPassword }) }),
);

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal:
    require('../../../../helpers/backupWalletPasswordModalMock')
      .backupWalletPasswordModalMock,
}));
/* eslint-enable @typescript-eslint/no-var-requires */

describe('UpdateBackupWalletPasswordModal', () => {
  const onClose = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  it.each([true, false])('passes open=%s to the shared modal', (open) => {
    render(<UpdateBackupWalletPasswordModal open={open} onClose={onClose} />);
    expect(backupWalletPasswordModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ open }),
    );
  });

  it('passes the Authorize Wallet Update title', () => {
    render(<UpdateBackupWalletPasswordModal open onClose={onClose} />);
    expect(backupWalletPasswordModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Authorize Wallet Update' }),
    );
  });

  it('stores the password, closes and goes to the method screen', () => {
    render(<UpdateBackupWalletPasswordModal open onClose={onClose} />);

    fireEvent.click(screen.getByText('valid password'));

    expect(mockSetPassword).toHaveBeenCalledWith('correct');
    expect(onClose).toHaveBeenCalled();
    expect(mockGoto).toHaveBeenCalledWith(
      SettingsScreenMap.UpdateBackupWalletMethod,
    );
  });

  it('Cancel calls onClose', () => {
    render(<UpdateBackupWalletPasswordModal open onClose={onClose} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalled();
    expect(mockGoto).not.toHaveBeenCalled();
  });
});
