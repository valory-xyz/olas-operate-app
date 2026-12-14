import { useCallback } from 'react';

import {
  CONFIRM_BACKUP_WALLET_MESSAGE,
  PAGES,
  SETUP_SCREEN,
} from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { BACKUP_SIGNER_STATUS, getSafeEligibilityMessage } from '@/utils/safe';

import { usePageState } from './usePageState';
import { useSetup } from './useSetup';

/** Sends a user whose backup wallet was refused to confirm one: the backup step during onboarding, else Settings. */
export const useSendToLinkBackupWallet = () => {
  const message = useMessageApi();
  const { goto: gotoSetup } = useSetup();
  const { goto: gotoPage } = usePageState();

  return useCallback(
    (isOnboarding: boolean) => {
      if (isOnboarding) {
        message.error(CONFIRM_BACKUP_WALLET_MESSAGE);
        gotoSetup(SETUP_SCREEN.SetupBackupSigner);
        return;
      }
      message.error(
        getSafeEligibilityMessage(BACKUP_SIGNER_STATUS.MissingBackupSigner),
      );
      gotoPage(PAGES.Settings);
    },
    [message, gotoSetup, gotoPage],
  );
};
