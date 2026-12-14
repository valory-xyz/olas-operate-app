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

jest.mock('../../../../../components/ui', () => ({
  BackupWalletPasswordModal: ({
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
        <button onClick={() => onValidPassword('correct')}>
          valid password
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    ) : null,
}));

describe('UpdateBackupWalletPasswordModal', () => {
  const onClose = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  it('renders nothing when closed', () => {
    const { container } = render(
      <UpdateBackupWalletPasswordModal open={false} onClose={onClose} />,
    );
    expect(container.innerHTML).toBe('');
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
