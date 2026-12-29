import { useEffect, useMemo, useState } from 'react';

import { AGENT_CONFIG } from '@/config/agents';
import { Nullable } from '@/types/Util';
import { getSidebarTab, SidebarTab } from '@/utils/agentStatus';

import { SidebarAgentGroup } from '../types';

const getGroupTab = ({ agentType }: SidebarAgentGroup) =>
  getSidebarTab(agentType, AGENT_CONFIG[agentType]);

type UseSidebarTabsParams = {
  agentGroups: SidebarAgentGroup[];
  selectedServiceConfigId: Nullable<string>;
  runningServiceConfigId: Nullable<string>;
};

/** Splits "My agents" into Current and Legacy while the user has an agent for Legacy. */
export const useSidebarTabs = ({
  agentGroups,
  selectedServiceConfigId,
  runningServiceConfigId,
}: UseSidebarTabsParams) => {
  const tabByServiceConfigId = useMemo(
    () =>
      new Map(
        agentGroups.flatMap((group) =>
          group.instances.map(
            ({ serviceConfigId }) =>
              [serviceConfigId, getGroupTab(group)] as const,
          ),
        ),
      ),
    [agentGroups],
  );
  const getTabOf = (serviceConfigId: Nullable<string>) =>
    serviceConfigId ? tabByServiceConfigId.get(serviceConfigId) : undefined;

  const selectedTab = getTabOf(selectedServiceConfigId);
  const [lastOpenedTab, setLastOpenedTab] = useState<SidebarTab>(
    selectedTab ?? 'current',
  );

  // Keyed on the instance too: a new selection reopens its tab even when the tab is the same.
  useEffect(() => {
    if (selectedTab) setLastOpenedTab(selectedTab);
  }, [selectedServiceConfigId, selectedTab]);

  const hasTabs = agentGroups.some((group) => getGroupTab(group) === 'legacy');
  const openTab = hasTabs ? lastOpenedTab : 'current';

  const openGroups = useMemo(
    () => agentGroups.filter((group) => getGroupTab(group) === openTab),
    [agentGroups, openTab],
  );

  const runningTab = getTabOf(runningServiceConfigId);

  return {
    hasTabs,
    openTab,
    setOpenTab: setLastOpenedTab,
    openGroups,
    /** Remounts the list, so a selection made in the other tab starts out expanded. */
    listKey: `${openTab}-${selectedTab}`,
    isRunningInClosedTab: !!runningTab && runningTab !== openTab,
  };
};
