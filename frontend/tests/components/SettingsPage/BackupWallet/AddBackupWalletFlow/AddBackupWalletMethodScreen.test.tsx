import { render } from '@testing-library/react';

import { AddBackupWalletMethodScreen } from '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletMethodScreen';
import {
  boxShadowsOf,
  CARD_LARGE_SHADOW,
} from '../../../../helpers/styledRules';

jest.mock('../../../../../hooks', () => ({
  useApplyBackupOwner: () => ({ mutateAsync: jest.fn() }),
  useSettings: () => ({ goto: jest.fn() }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletContext',
  () => ({
    useAddBackupWallet: () => ({
      password: null,
      setPassword: jest.fn(),
      resetFlow: jest.fn(),
    }),
  }),
);

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow/AddBackupWalletResultModal',
  () => ({ AddBackupWalletResultModal: () => null }),
);

jest.mock(
  '../../../../../components/SetupPage/Create/SetupBackupSigner/BackupWalletWeb3Auth',
  () => ({ BackupWalletWeb3Auth: () => null }),
);

jest.mock('../../../../../components/ui', () => ({
  BackButton: () => null,
  cardStyles: {},
  ElevatedCard: jest.requireActual('../../../../../components/ui/ElevatedCard')
    .ElevatedCard,
}));

describe('AddBackupWalletMethodScreen', () => {
  it('gives the card the large card shadow (row 31a)', () => {
    const { container } = render(<AddBackupWalletMethodScreen />);

    const card = container.querySelector('.ant-card') as HTMLElement;
    expect(boxShadowsOf(card)).toContain(CARD_LARGE_SHADOW);
  });
});
