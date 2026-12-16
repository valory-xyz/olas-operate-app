import { render, screen } from '@testing-library/react';

import { UpdateBackupWalletMethodScreen } from '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletMethodScreen';
import {
  boxShadowsOf,
  CARD_LARGE_SHADOW,
} from '../../../../helpers/styledRules';

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: jest.fn() }),
  useBackupOwnerStatus: () => ({ backupOwnerStatus: undefined }),
}));

let mockSameAddressError = false;

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletContext',
  () => ({
    useUpdateBackupWallet: () => ({
      setNewAddress: jest.fn(),
      sameAddressError: mockSameAddressError,
      setSameAddressError: jest.fn(),
      resetFlow: jest.fn(),
    }),
  }),
);

jest.mock(
  '../../../../../components/SetupPage/Create/SetupBackupSigner/BackupWalletWeb3Auth',
  () => ({ BackupWalletWeb3Auth: () => null }),
);

jest.mock('../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../helpers/alertMock').alertMock,
  BackButton: () => null,
  cardStyles: {},
  ElevatedCard: jest.requireActual('../../../../../components/ui/ElevatedCard')
    .ElevatedCard,
}));

describe('UpdateBackupWalletMethodScreen', () => {
  beforeEach(() => {
    mockSameAddressError = false;
  });

  it('gives the card the large card shadow (row 31a)', () => {
    const { container } = render(<UpdateBackupWalletMethodScreen />);

    const card = container.querySelector('.ant-card') as HTMLElement;
    expect(boxShadowsOf(card)).toContain(CARD_LARGE_SHADOW);
  });

  it('gives the Wallet Already Linked alert the wide padding of a titled alert (row 44)', () => {
    mockSameAddressError = true;
    render(<UpdateBackupWalletMethodScreen />);
    expect(screen.getByText('Wallet Already Linked')).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
