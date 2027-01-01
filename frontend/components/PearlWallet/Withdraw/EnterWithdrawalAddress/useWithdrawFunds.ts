import { groupBy, mapValues } from 'lodash';
import { useCallback } from 'react';

import { usePearlWallet } from '@/context/PearlWalletProvider';
import { useMoneyAction, useOnPasswordRefused } from '@/hooks';
import { WalletService } from '@/service/Wallet';
import { Address } from '@/types';
import { PasswordAttemptsError } from '@/utils';

/** Sends the reviewed withdrawal, whatever the balances say by now. */
export const useWithdrawFunds = () => {
  const { reviewedTransfers } = usePearlWallet();
  const onPasswordRefused = useOnPasswordRefused();
  const action = useMoneyAction();
  const { run } = action;

  const withdraw = useCallback(
    async (to: Address, password: string) => {
      const withdrawAssets = mapValues(
        groupBy(reviewedTransfers, 'chain'),
        (transfers) =>
          Object.fromEntries(
            transfers.map(({ token, baseUnits }) => [token, baseUnits]),
          ),
      );
      try {
        await run({
          requested: reviewedTransfers,
          send: () =>
            WalletService.withdraw(
              { password, to, withdraw_assets: withdrawAssets },
              reviewedTransfers,
            ),
        });
      } catch (error) {
        // Back to the password prompt, which shows the refusal.
        if (error instanceof PasswordAttemptsError) {
          onPasswordRefused(error);
          return;
        }
        throw error;
      }
    },
    [onPasswordRefused, reviewedTransfers, run],
  );

  return { action, withdraw };
};
