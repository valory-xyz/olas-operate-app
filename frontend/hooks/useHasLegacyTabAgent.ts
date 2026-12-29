import { ACTIVE_AGENTS } from '@/config/agents';
import { getSidebarTab, matchesAgentConfig } from '@/utils';

import { useArchivedAgents } from './useArchivedAgents';
import { useServices } from './useServices';

/** Whether the user has an unarchived agent that the sidebar lists under Legacy. */
export const useHasLegacyTabAgent = (): boolean => {
  const { services } = useServices();
  const { isArchived } = useArchivedAgents();

  return (services ?? []).some(
    (service) =>
      !isArchived(service.service_config_id) &&
      ACTIVE_AGENTS.some(
        ([agentType, config]) =>
          matchesAgentConfig(service, config) &&
          getSidebarTab(agentType, config) === 'legacy',
      ),
  );
};
