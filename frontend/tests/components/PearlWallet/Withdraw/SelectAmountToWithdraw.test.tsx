import { render, screen } from '@testing-library/react';

import { SelectAmountToWithdraw } from '../../../../components/PearlWallet/Withdraw/SelectAmountToWithdraw';
import { TokenSymbolMap } from '../../../../config/tokens';
import { usePearlWallet } from '../../../../context/PearlWalletProvider';
import { TokenAmounts } from '../../../../types/Wallet';

jest.mock('../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: jest.fn(),
}));
jest.mock(
  '../../../../components/PearlWallet/components/PearlWalletToExternalWallet',
  () => ({ PearlWalletToExternalWallet: () => null }),
);

const renderWith = (amountsToWithdraw: TokenAmounts) => {
  (usePearlWallet as jest.Mock).mockReturnValue({
    availableAssets: [
      { symbol: TokenSymbolMap.OLAS, amount: 40 },
      { symbol: TokenSymbolMap.XDAI, amount: 2 },
    ],
    amountsToWithdraw,
    onAmountChange: jest.fn(),
  });
  render(<SelectAmountToWithdraw onBack={jest.fn()} onContinue={jest.fn()} />);
  return screen.getByRole('button', { name: 'Continue' });
};

describe('SelectAmountToWithdraw', () => {
  it('lets the user continue with one amount within its balance', () => {
    expect(renderWith({ OLAS: { amount: 40 } })).toBeEnabled();
  });

  it('is disabled without an amount', () => {
    expect(renderWith({ OLAS: { amount: 0 } })).toBeDisabled();
  });

  it('is disabled when one amount is above its balance and another is fine', () => {
    expect(
      renderWith({ OLAS: { amount: 10 }, XDAI: { amount: 3 } }),
    ).toBeDisabled();
  });
});
