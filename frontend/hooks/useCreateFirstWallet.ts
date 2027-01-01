import { useCallback } from 'react';

import { SETUP_SCREEN } from '@/constants';
import { WalletService } from '@/service/Wallet';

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
      await WalletService.createEoa();
      // Mnemonic is always created for new accounts
      setMnemonicExists(true);
      setUserLoggedIn();
      // Hold the password in setup context so the backup-wallet step can
      // eager-write canonical_backup_owner right after the user picks an
      // address. Cleared by useApplyBackupDuringSetup once applied.
      setPassword(password);
      goto(SETUP_SCREEN.SetupBackupSigner);
    },
    [goto, setMnemonicExists, setPassword, setUserLoggedIn],
  );
};
