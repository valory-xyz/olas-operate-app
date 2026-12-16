import { fireEvent, render, screen } from '@testing-library/react';

import { AddBackupWalletPasswordModal } from '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletPasswordModal';
import { SettingsScreenMap } from '../../../../../constants/screen';
import { backupWalletPasswordModalProps } from '../../../../helpers/backupWalletPasswordModalMock';

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: mockGoto }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletContext',
  () => ({ useAddBackupWallet: () => ({ setPassword: mockSetPassword }) }),
);

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal:
    require('../../../../helpers/backupWalletPasswordModalMock')
      .backupWalletPasswordModalMock,
}));
/* eslint-enable @typescript-eslint/no-var-requires */

describe('AddBackupWalletPasswordModal', () => {
  const onClose = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  it.each([true, false])('passes open=%s to the shared modal', (open) => {
    render(<AddBackupWalletPasswordModal open={open} onClose={onClose} />);
    expect(backupWalletPasswordModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ open }),
    );
  });

  it("keeps the shared modal's default title", () => {
    render(<AddBackupWalletPasswordModal open onClose={onClose} />);
    expect(
      backupWalletPasswordModalProps.mock.lastCall?.[0].title,
    ).toBeUndefined();
  });

  it('stores the password, closes and goes to the method screen', () => {
    render(<AddBackupWalletPasswordModal open onClose={onClose} />);

    fireEvent.click(screen.getByText('valid password'));

    expect(mockSetPassword).toHaveBeenCalledWith('correct');
    expect(onClose).toHaveBeenCalled();
    expect(mockGoto).toHaveBeenCalledWith(
      SettingsScreenMap.AddBackupWalletMethod,
    );
  });

  it('Cancel calls onClose', () => {
    render(<AddBackupWalletPasswordModal open onClose={onClose} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalled();
    expect(mockGoto).not.toHaveBeenCalled();
  });
});
