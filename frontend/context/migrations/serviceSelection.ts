import { AGENT_CONFIG } from '@/config/agents';
import { AgentType } from '@/constants';
import { MiddlewareServiceResponse, Nullable, UnreadableAgent } from '@/types';
import { matchesAgentConfig } from '@/utils';

type MigrationResult = {
  serviceConfigId: Nullable<string>;
  shouldPersist: boolean;
};

/**
 * Resolves which service_config_id should be selected, handling:
 * 1. Keeping a valid current selection, readable or not
 * 2. One-time migration from legacy lastSelectedAgentType
 * 3. Fallback to the first available service, or else the first unreadable agent
 */
export const resolveSelectedServiceConfigId = ({
  services,
  unreadableAgents,
  currentServiceConfigId,
  legacyAgentType,
  hasMigrated,
}: {
  services: MiddlewareServiceResponse[];
  /** Undefined until the middleware has answered which agents it can't read. */
  unreadableAgents?: UnreadableAgent[];
  currentServiceConfigId: Nullable<string>;
  legacyAgentType?: AgentType;
  hasMigrated: boolean;
}): MigrationResult & { migrated: boolean } => {
  const isCurrentKept =
    services.some(
      (service) => service.service_config_id === currentServiceConfigId,
    ) ||
    !unreadableAgents ||
    unreadableAgents.some(
      ({ serviceConfigId }) => serviceConfigId === currentServiceConfigId,
    );
  if (currentServiceConfigId && isCurrentKept) {
    return {
      serviceConfigId: currentServiceConfigId,
      shouldPersist: false,
      migrated: false,
    };
  }

  // Migrate from lastSelectedAgentType, selects the first instance of the agent type
  if (!hasMigrated && legacyAgentType) {
    const config = AGENT_CONFIG[legacyAgentType];
    if (config) {
      const matchingService = services.find((service) =>
        matchesAgentConfig(service, config),
      );
      if (matchingService) {
        return {
          serviceConfigId: matchingService.service_config_id,
          shouldPersist: true,
          migrated: true,
        };
      }
    }
  }

  const fallbackId =
    services[0]?.service_config_id ?? unreadableAgents?.[0]?.serviceConfigId;
  return {
    serviceConfigId: fallbackId ?? null,
    shouldPersist: !!fallbackId,
    migrated: false,
  };
};
