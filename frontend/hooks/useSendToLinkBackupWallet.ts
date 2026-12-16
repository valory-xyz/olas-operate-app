import { useCallback } from 'react';

import {
  CONFIRM_BACKUP_WALLET_MESSAGE,
  PAGES,
  SETUP_SCREEN,
} from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';

import { usePageState } from './usePageState';
import { useSetup } from './useSetup';

/** Sends a user whose backup wallet was refused to confirm one: the backup step during onboarding, else Settings. */
export const useSendToLinkBackupWallet = () => {
  const message = useMessageApi();
  const { goto: gotoSetup } = useSetup();
  const { goto: gotoPage } = usePageState();

  return useCallback(
    (isOnboarding: boolean) => {
      message.error(CONFIRM_BACKUP_WALLET_MESSAGE);
      if (isOnboarding) {
        gotoSetup(SETUP_SCREEN.SetupBackupSigner);
        return;
      }
      gotoPage(PAGES.Settings);
    },
    [message, gotoSetup, gotoPage],
  );
};
