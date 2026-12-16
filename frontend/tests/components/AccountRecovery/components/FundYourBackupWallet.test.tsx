import { render } from '@testing-library/react';

import { FundYourBackupWallet } from '../../../../components/AccountRecovery/components/FundYourBackupWallet';

jest.mock(
  '../../../../components/AccountRecovery/AccountRecoveryProvider',
  () => ({
    useAccountRecoveryContext: () => ({
      onPrev: jest.fn(),
      onNext: jest.fn(),
      isRecoveryFundingListLoading: false,
      backupWalletAddress: null,
      recoveryFundingList: [],
    }),
  }),
);

jest.mock('../../../../components/ui', () => ({
  BackButton: () => null,
  CardFlex: jest.requireActual('../../../../components/ui/CardFlex').CardFlex,
  CopyAddress: () => null,
  TokenRequirementsTable: () => null,
}));

describe('FundYourBackupWallet', () => {
  it('pads the card body 32px (row 187i)', () => {
    const { container } = render(<FundYourBackupWallet />);
    expect(container.querySelector('.ant-card-body')).toHaveStyle({
      padding: '32px',
    });
  });
});
