import { useEffect } from 'react';

import { useElectronApi } from './useElectronApi';
import { useHasLegacyTabAgent } from './useHasLegacyTabAgent';
import { useServices } from './useServices';
import { useStore } from './useStore';

/**
 * Decides once per account whether the Legacy tab welcome window is due, at the first load of
 * the user's agents: a new user has none yet, so an agent they add later never triggers it.
 */
export const useLegacyTabWelcomeAudience = () => {
  const { store } = useElectronApi();
  const { storeState } = useStore();
  const { services, isFetched: isServicesFetched } = useServices();
  const hasLegacyTabAgent = useHasLegacyTabAgent();

  const isUndecided =
    storeState !== undefined && storeState.legacyTabWelcome === undefined;
  // `isFetched` is also true for a query that never ran, e.g. offline at launch.
  const hasServiceList = isServicesFetched && services !== undefined;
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
