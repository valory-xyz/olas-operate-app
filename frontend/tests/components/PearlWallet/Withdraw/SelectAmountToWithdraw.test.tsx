import { fireEvent, render, screen } from '@testing-library/react';

import { SelectAmountToWithdraw } from '../../../../components/PearlWallet/Withdraw/SelectAmountToWithdraw';
import { TokenSymbolMap } from '../../../../config/tokens';
import { usePearlWallet } from '../../../../context/PearlWalletProvider';
import { TokenAmounts } from '../../../../types/Wallet';
import { makeBalanceStatus } from '../../../helpers/factories';

jest.mock('../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: jest.fn(),
}));
jest.mock(
  '../../../../components/PearlWallet/components/PearlWalletToExternalWallet',
  () => ({ PearlWalletToExternalWallet: () => null }),
);

const onContinue = jest.fn();

const renderWith = (
  amountsToWithdraw: TokenAmounts,
  balanceStatus = makeBalanceStatus(),
) => {
  (usePearlWallet as jest.Mock).mockReturnValue({
    availableAssets: [
      { symbol: TokenSymbolMap.OLAS, amount: 40 },
      { symbol: TokenSymbolMap.XDAI, amount: 2 },
    ],
    amountsToWithdraw,
    balanceStatus,
    onAmountChange: jest.fn(),
  });
  render(<SelectAmountToWithdraw onBack={jest.fn()} onContinue={onContinue} />);
  return screen.getByRole('button', { name: 'Continue' });
};

describe('SelectAmountToWithdraw', () => {
  beforeEach(() => jest.clearAllMocks());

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

  it('shows "Updating..." and explains, when the balances were never read', () => {
    const button = renderWith(
      {},
      makeBalanceStatus({ status: 'never_read', readAt: null }),
    );
    expect(screen.getAllByText('Updating...')).toHaveLength(2);
    fireEvent.click(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('You can withdraw');
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('marks old balances and holds Continue', () => {
    const button = renderWith(
      { OLAS: { amount: 10 } },
      makeBalanceStatus({ status: 'old' }),
    );
    expect(screen.getByText('40.000000').parentElement).toHaveAttribute(
      'data-old',
      'true',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Jul 7, 2:02 PM');
    fireEvent.click(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('once the update');
    expect(onContinue).not.toHaveBeenCalled();
  });
});
