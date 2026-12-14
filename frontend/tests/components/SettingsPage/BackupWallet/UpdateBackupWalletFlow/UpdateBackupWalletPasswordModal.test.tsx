import { fireEvent, render, screen } from '@testing-library/react';

import { UpdateBackupWalletPasswordModal } from '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletPasswordModal';
import { SettingsScreenMap } from '../../../../../constants/screen';

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: mockGoto }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletContext',
  () => ({ useUpdateBackupWallet: () => ({ setPassword: mockSetPassword }) }),
);

const mockModalProps = jest.fn();
jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal: (props: {
    open: boolean;
    title: string;
    onValidPassword: (password: string) => Promise<void>;
    onClose: () => void;
  }) => {
    mockModalProps(props);
    return mockStub(props);
  },
}));

const mockStub = ({
  open,
  title,
  onValidPassword,
  onClose,
}: {
  open: boolean;
  title: string;
  onValidPassword: (password: string) => Promise<void>;
  onClose: () => void;
}) =>
  open ? (
    <div>
      <div>{title}</div>
      <button onClick={() => onValidPassword('correct')}>valid password</button>
      <button onClick={onClose}>Cancel</button>
    </div>
  ) : null;

describe('UpdateBackupWalletPasswordModal', () => {
  const onClose = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  it.each([true, false])('passes open=%s to the shared modal', (open) => {
    render(<UpdateBackupWalletPasswordModal open={open} onClose={onClose} />);
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ open }),
    );
  });

  it('renders the Authorize Wallet Update title', () => {
    render(<UpdateBackupWalletPasswordModal open onClose={onClose} />);
    expect(screen.getByText('Authorize Wallet Update')).toBeInTheDocument();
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
