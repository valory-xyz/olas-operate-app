import { useCallback, useMemo } from 'react';

import { AGENT_CONFIG } from '@/config/agents';
import { AgentMap, PAGES, SETUP_SCREEN } from '@/constants';
import { asEvmChainId, matchesAgentConfig } from '@/utils';

import { useArchivedAgents } from './useArchivedAgents';
import { useCanShowAnnouncement } from './useCanShowAnnouncement';
import { useElectronApi } from './useElectronApi';
import { usePageState } from './usePageState';
import { useServices } from './useServices';
import { useSetup } from './useSetup';
import { useStore } from './useStore';

/** One-time "Staking for Connect agents" announcement. */
export const useConnectStakingAnnouncement = () => {
  const { store } = useElectronApi();
  const { storeState } = useStore();
  const { goto: gotoPage } = usePageState();
  const { goto: gotoSetup, setPreselectedAgentType } = useSetup();
  const { services, updateSelectedServiceConfigId, selectAgentTypeForSetup } =
    useServices();
  const { isArchived } = useArchivedAgents();
  const canShowAnnouncement = useCanShowAnnouncement();

  const isStoreHydrated = storeState !== undefined;
  const isSeen = storeState?.connectStakingAnnouncementSeen === true;

  const isOpen = isStoreHydrated && !isSeen && canShowAnnouncement;

  // The Connect instance whose contract list the button opens, if any: in
  // `stakingChains` order, Gnosis first.
  const stakeableConnectServiceConfigId = useMemo(() => {
    const connectConfig = AGENT_CONFIG[AgentMap.Connect];
    for (const chainId of connectConfig.stakingChains ?? []) {
      const service = (services ?? []).find(
        (candidate) =>
          matchesAgentConfig(candidate, connectConfig) &&
          asEvmChainId(candidate.home_chain) === chainId &&
          !isArchived(candidate.service_config_id),
      );
      if (service) return service.service_config_id;
    }
    return null;
  }, [services, isArchived]);

  const markSeen = useCallback(() => {
    store?.set?.('connectStakingAnnouncementSeen', true);
  }, [store]);

  const stake = useCallback(() => {
    markSeen();
    if (stakeableConnectServiceConfigId) {
      updateSelectedServiceConfigId(stakeableConnectServiceConfigId);
      gotoPage(PAGES.SelectStaking);
      return;
    }
    selectAgentTypeForSetup(AgentMap.Connect);
    setPreselectedAgentType(AgentMap.Connect);
    gotoPage(PAGES.Setup);
    gotoSetup(SETUP_SCREEN.AgentOnboarding);
  }, [
    markSeen,
    stakeableConnectServiceConfigId,
    updateSelectedServiceConfigId,
    gotoPage,
    gotoSetup,
    selectAgentTypeForSetup,
    setPreselectedAgentType,
  ]);

  return { isOpen, stake, dismiss: markSeen };
};
