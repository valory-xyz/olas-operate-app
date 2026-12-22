import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { MechType } from '@/config/mechs';
import { STAKING_PROGRAMS } from '@/config/stakingPrograms';
import { AgentType, StakingProgramId } from '@/constants';
import { SERVICE_TEMPLATES } from '@/constants/serviceTemplates';
import { ServicesService } from '@/service/Services';
import { AgentConfig } from '@/types/Agent';
import { Service, ServiceConfigId } from '@/types/Service';
import {
  enableWithdrawalOnlyMode,
  isInWithdrawalOnlyMode,
  updateServiceIfNeeded,
} from '@/utils/service';
import { isNoStakingProgram } from '@/utils/stakingProgram';

import { useElectronApi } from './useElectronApi';
import {
  BlockingPrestartCheck,
  isBlockingStatus,
  isPrestartCheckBlocking,
  prestartCheckQuery,
} from './usePrestartCheck';

/** Thrown by `startService` when the agent's prestart check stops the start. */
export class PrestartCheckFailedError extends Error {
  constructor(readonly result: BlockingPrestartCheck) {
    super(
      result.status === 'error' && result.detail
        ? `Prestart check error: ${result.detail}`
        : `Prestart check ${result.status}`,
    );
    this.name = 'PrestartCheckFailedError';
  }
}

/** Throws `PrestartCheckFailedError` when the check blocks the start. */
export const runPrestartCheck = async (
  queryClient: QueryClient,
  serviceConfigId: ServiceConfigId,
  agentConfig: AgentConfig,
) => {
  const result = await queryClient.fetchQuery(
    prestartCheckQuery(serviceConfigId),
  );
  if (
    isBlockingStatus(result) &&
    isPrestartCheckBlocking(result, agentConfig)
  ) {
    throw new PrestartCheckFailedError(result);
  }
  if (result.status === 'error') {
    console.error(
      `Prestart check of ${serviceConfigId} couldn't finish; ${agentConfig.displayName} starts anyway`,
      result.detail,
    );
  }
};

type StartServiceInput = {
  agentType: AgentType;
  agentConfig: AgentConfig;
  service?: Service | null;
  stakingProgramId?: StakingProgramId;
  createServiceIfMissing?: boolean;
  createSafeIfNeeded: () => Promise<void>;
  /** Start the existing service unstaked and redeem-only (see `RetiredSafeState`). */
  withdrawalOnly?: boolean;
};

/**
 * Start a service for a given agent, optionally creating it if missing.
 * This is shared by manual start and auto-run to avoid duplication.
 */
export const useStartService = () => {
  const queryClient = useQueryClient();
  const { store } = useElectronApi();

  const startService = useCallback(
    async ({
      agentType,
      agentConfig,
      service,
      stakingProgramId,
      createServiceIfMissing = false,
      createSafeIfNeeded,
      withdrawalOnly = false,
    }: StartServiceInput) => {
      // Withdrawal-only applies to an existing service; the create path below
      // would stake a new one on `stakingProgramId`, with trading on.
      if (withdrawalOnly && !service) {
        throw new Error(
          `Withdrawal-only start needs an existing ${agentType} service`,
        );
      }

      // Ensure safe exists before starting or creating service, as it's a prerequisite for both.
      await createSafeIfNeeded();

      // If service exists, ensure it's up to date and start it
      if (service) {
        await updateServiceIfNeeded(service, agentType, agentConfig);
        // After the template sync, so the withdrawal-only values are the last word.
        if (withdrawalOnly) {
          if (
            !isInWithdrawalOnlyMode(service) &&
            stakingProgramId &&
            !isNoStakingProgram(stakingProgramId)
          ) {
            // This service's entry only: a whole-map write from a stale snapshot drops others.
            await store?.set?.(
              `retiredStakingProgramIdByServiceConfigId.${service.service_config_id}`,
              stakingProgramId,
            );
          }
          await enableWithdrawalOnlyMode(service, agentType);
        }
        await runPrestartCheck(
          queryClient,
          service.service_config_id,
          agentConfig,
        );
        await ServicesService.startService(service.service_config_id);
        return service;
      }

      // If creating service is not allowed, throw an error since we can't proceed without a service.
      if (!createServiceIfMissing) {
        throw new Error(`Service not found for agent: ${agentType}`);
      }
      if (!stakingProgramId) {
        throw new Error(`Staking program ID required for ${agentType}`);
      }

      // Service template is required to create a new service,
      // so find the appropriate template for the agent type.
      const serviceTemplate = SERVICE_TEMPLATES.find(
        (template) => template.agentType === agentType,
      );
      if (!serviceTemplate) {
        throw new Error(`Service template not found for ${agentType}`);
      }

      // Staking program is required to determine mech type for service
      // creation, so skip the lookup for `no_staking` agents.
      let useMechMarketplace = false;
      if (!isNoStakingProgram(stakingProgramId)) {
        const stakingProgram =
          STAKING_PROGRAMS[agentConfig.evmHomeChainId]?.[stakingProgramId];
        if (!stakingProgram) {
          throw new Error(`Staking program not found for ${agentType}`);
        }
        useMechMarketplace = stakingProgram.mechType === MechType.Marketplace;
      }

      const serviceToStart = await ServicesService.createService({
        stakingProgramId,
        serviceTemplate,
        deploy: false, // TODO: deprecated will remove
        useMechMarketplace,
      });
      await runPrestartCheck(
        queryClient,
        serviceToStart.service_config_id,
        agentConfig,
      );
      await ServicesService.startService(serviceToStart.service_config_id);
      return serviceToStart;
    },
    [queryClient, store],
  );

  return { startService };
};
