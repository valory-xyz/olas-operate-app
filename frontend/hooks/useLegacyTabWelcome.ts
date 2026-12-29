import { useCallback } from 'react';

import { useCanShowAnnouncement } from './useCanShowAnnouncement';
import { useElectronApi } from './useElectronApi';
import { useHasLegacyTabAgent } from './useHasLegacyTabAgent';
import { useStore } from './useStore';

/** One-time window about the Legacy tab; `useLegacyTabWelcomeAudience` decides who gets it. */
export const useLegacyTabWelcome = () => {
  const { store } = useElectronApi();
  const { storeState } = useStore();
  const canShowAnnouncement = useCanShowAnnouncement();
  const hasLegacyTabAgent = useHasLegacyTabAgent();

  const isOpen =
    storeState?.legacyTabWelcome === 'pending' &&
    // the staking announcement goes first
    storeState.connectStakingAnnouncementSeen === true &&
    canShowAnnouncement &&
    hasLegacyTabAgent;

  const complete = useCallback(() => {
    store?.set?.('legacyTabWelcome', 'done');
  }, [store]);

  return { isOpen, complete };
};
