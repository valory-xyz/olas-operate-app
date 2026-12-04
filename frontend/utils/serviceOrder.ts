import { ACTIVE_AGENTS } from '@/config/agents';
import { MiddlewareServiceResponse } from '@/types';

import { matchesAgentConfig, sortByCreationTime } from './service';

/** Agents in `ACTIVE_AGENTS` order, under-construction agents last, unmatched services after both. */
const getAgentRank = (service: MiddlewareServiceResponse): number => {
  const index = ACTIVE_AGENTS.findIndex(([, config]) =>
    matchesAgentConfig(service, config),
  );
  if (index === -1) return 2 * ACTIVE_AGENTS.length;
  const [, config] = ACTIVE_AGENTS[index];
  return config.isUnderConstruction ? ACTIVE_AGENTS.length + index : index;
};

/**
 * Services in the order the sidebar shows them; archived instances last.
 *
 * Kept out of the `@/utils` barrel: `@/config/agents` imports the agent
 * services, which import that barrel.
 */
export const sortServicesAsSidebar = (
  services: MiddlewareServiceResponse[],
  archivedInstances: string[],
): MiddlewareServiceResponse[] => {
  const isArchived = (service: MiddlewareServiceResponse) =>
    archivedInstances.includes(service.service_config_id);

  return [...services].sort(
    (a, b) =>
      Number(isArchived(a)) - Number(isArchived(b)) ||
      getAgentRank(a) - getAgentRank(b) ||
      sortByCreationTime(a, b),
  );
};
