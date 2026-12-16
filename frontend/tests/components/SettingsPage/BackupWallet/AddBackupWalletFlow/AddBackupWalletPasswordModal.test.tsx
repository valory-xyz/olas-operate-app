import { render, screen } from '@testing-library/react';

import { AddBackupWalletPasswordModal } from '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletPasswordModal';
import { expectRequiredMarkAfter } from '../../../../helpers/formLabel';

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: jest.fn() }),
  useValidatePassword: () => ({
    isLoading: false,
    validatePassword: jest.fn(),
  }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletContext',
  () => ({
    useAddBackupWallet: () => ({ setPassword: jest.fn() }),
  }),
);

jest.mock('../../../../../components/ui', () => ({
  Alert: () => null,
  Modal: (props: { open: boolean; action?: React.ReactNode }) =>
    props.open ? <div>{props.action}</div> : null,
  FormLabel: jest.requireActual(
    '../../../../../components/ui/Typography/FormLabel',
  ).FormLabel,
  RequiredMark: jest.requireActual('../../../../../components/ui/RequiredMark')
    .RequiredMark,
}));

describe('AddBackupWalletPasswordModal', () => {
  it('sets the label as a form label with the asterisk after it (row 61e)', () => {
    render(<AddBackupWalletPasswordModal open onClose={jest.fn()} />);
    expect(screen.getByText('Enter password')).toHaveClass(
      'text-neutral-secondary',
      'text-sm',
    );
    expectRequiredMarkAfter('Enter password');
  });
});
