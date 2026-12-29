import { AGENT_CONFIG } from '@/config/agents';
import { getSidebarTab } from '@/utils';

import { useArchivedAgents } from './useArchivedAgents';
import { useServices } from './useServices';

/** Whether the user has an unarchived agent that the sidebar lists under Legacy. */
export const useHasLegacyTabAgent = (): boolean => {
  const { services, getAgentTypeFromService } = useServices();
  const { isArchived } = useArchivedAgents();

  return (services ?? []).some(({ service_config_id }) => {
    const agentType = getAgentTypeFromService(service_config_id);
    return (
      !!agentType &&
      !isArchived(service_config_id) &&
      getSidebarTab(agentType, AGENT_CONFIG[agentType]) === 'legacy'
    );
  });
};
