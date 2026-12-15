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

const mockModalProps = jest.fn();
jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal: (props: {
    open: boolean;
    title?: string;
    onValidPassword: (password: string) => Promise<void>;
    onClose: () => void;
  }) => {
    mockModalProps(props);
    return props.open ? (
      <div>
        <div>{props.title ?? 'Authorize Backup Wallet Setup'}</div>
        <button onClick={() => props.onValidPassword('correct')}>
          valid password
        </button>
        <button onClick={props.onClose}>Cancel</button>
      </div>
    ) : null;
  },
}));

describe('AddBackupWalletPasswordModal', () => {
  const onClose = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  it.each([true, false])('passes open=%s to the shared modal', (open) => {
    render(<AddBackupWalletPasswordModal open={open} onClose={onClose} />);
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ open }),
    );
  });

  it('renders the Authorize Backup Wallet Setup title', () => {
    render(<AddBackupWalletPasswordModal open onClose={onClose} />);
    expect(
      screen.getByText('Authorize Backup Wallet Setup'),
    ).toBeInTheDocument();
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
