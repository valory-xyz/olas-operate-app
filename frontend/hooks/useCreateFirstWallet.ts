import { useCallback } from 'react';

import { SETUP_SCREEN } from '@/constants';
import { WalletService } from '@/service/Wallet';
import { logToElectron } from '@/utils/electronWindow';

import { useMnemonicExists } from './useMnemonicExists';
import { usePageState } from './usePageState';
import { useSetup } from './useSetup';

/** Creates the wallet of a signed-in account that has none, then goes on with the setup. */
export const useCreateFirstWallet = () => {
  const { goto, setPassword } = useSetup();
  const { setUserLoggedIn } = usePageState();
  const { setMnemonicExists } = useMnemonicExists();

  return useCallback(
    async (password: string) => {
      await WalletService.createEoa().catch((error: unknown) => {
        logToElectron(`Wallet creation failed: ${error}`);
        throw error;
      });
      // A new wallet always comes with its mnemonic
      setMnemonicExists(true);
      setUserLoggedIn();
      // The backup step writes canonical_backup_owner with it; `useApplyBackupDuringSetup` clears it.
      setPassword(password);
      goto(SETUP_SCREEN.SetupBackupSigner);
    },
    [goto, setMnemonicExists, setPassword, setUserLoggedIn],
  );
};
