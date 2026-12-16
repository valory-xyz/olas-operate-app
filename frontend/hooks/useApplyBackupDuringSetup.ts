import { useCallback } from 'react';

import { Address } from '@/types/Address';

import { useApplyBackupWalletLink } from './useLinkBackupWallet';
import { useSetup } from './useSetup';

/** Links the setup pick at once, so Settings shows it before any Safe exists (flow: `docs/features/wallet.md`). */
export const useApplyBackupDuringSetup = () => {
  const { password, setPassword } = useSetup();
  const applyBackupWalletLink = useApplyBackupWalletLink();

  return useCallback(
    async (address: Address): Promise<void> => {
      if (!password) return;
      await applyBackupWalletLink(address, password);
      setPassword(null);
    },
    [applyBackupWalletLink, password, setPassword],
  );
};
