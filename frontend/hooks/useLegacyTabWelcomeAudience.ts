import { useEffect } from 'react';

import { useElectronApi } from './useElectronApi';
import { useHasLegacyTabAgent } from './useHasLegacyTabAgent';
import { useServices } from './useServices';
import { useStore } from './useStore';

/** Decides once per account, so an agent a new user adds later never triggers the window. */
export const useLegacyTabWelcomeAudience = () => {
  const { store } = useElectronApi();
  const { storeState, isStoreRead } = useStore();
  const { services } = useServices();
  const hasLegacyTabAgent = useHasLegacyTabAgent();

  // A store that couldn't be read may hold a decision.
  const isUndecided = isStoreRead && storeState?.legacyTabWelcome === undefined;
  // Not `isFetched`: it is also true for a query that never ran, e.g. offline at launch.
  const hasServiceList = services !== undefined;
  // `useArchivedAgents` empties the old key once migrated, but never runs without services.
  const isArchiveMigrationPending =
    !!storeState?.archivedAgents?.length && !!services?.length;

  useEffect(() => {
    if (!isUndecided || !hasServiceList || isArchiveMigrationPending) return;
    store?.set?.('legacyTabWelcome', hasLegacyTabAgent ? 'pending' : 'done');
  }, [
    hasLegacyTabAgent,
    hasServiceList,
    isArchiveMigrationPending,
    isUndecided,
    store,
  ]);
};
