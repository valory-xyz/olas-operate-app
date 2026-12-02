import { useCallback } from 'react';

import { AGENT_CONFIG } from '@/config/agents';
import {
  AgentEvmChainId,
  AgentMap,
  isAgentMiddlewareChain,
  NO_STAKING_PROGRAM_ID,
  SETUP_SCREEN,
} from '@/constants';
import {
  CONNECT_SERVICE_TEMPLATE,
  connectFundRequirementsFor,
} from '@/constants/serviceTemplates/service/connect';
import { ServiceTemplate } from '@/types';
import {
  asEvmChainId,
  asMiddlewareChain,
  hasUnstakedOption,
  matchesAgentConfig,
  onDummyServiceCreation,
} from '@/utils';
import { resolveFundingRoute } from '@/utils/fundingRoute';

import { useIsInitiallyFunded } from './useIsInitiallyFunded';
import { useServices } from './useServices';
import { useSetup } from './useSetup';
import { useStakingProgram } from './useStakingProgram';

/**
 * Build a single-chain Connect service template for the chosen chain: clone
 * CONNECT_SERVICE_TEMPLATE, set `home_chain` to the selected chain, prune
 * `configurations` to just that chain and narrow the `FUND_REQUIREMENTS`
 * low-funds requirements to the same chain (the agent package ships a default RPC
 * for every chain, so an unnarrowed map makes it report deficits for chains the
 * instance doesn't operate on). The staking program (`no_staking`) is applied by
 * `Services.createService`.
 */
const buildSingleChainTemplate = (
  chainId: AgentEvmChainId,
): ServiceTemplate => {
  const middlewareChain = asMiddlewareChain(chainId);
  const config = CONNECT_SERVICE_TEMPLATE.configurations[middlewareChain];
  // a funding-only chain can carry a configuration but is never an agent's home
  if (!config || !isAgentMiddlewareChain(middlewareChain)) {
    throw new Error(`No Connect configuration for chain ${chainId}`);
  }

  return {
    ...CONNECT_SERVICE_TEMPLATE,
    home_chain: middlewareChain,
    configurations: { [middlewareChain]: config },
    env_variables: {
      ...CONNECT_SERVICE_TEMPLATE.env_variables,
      FUND_REQUIREMENTS: {
        ...CONNECT_SERVICE_TEMPLATE.env_variables.FUND_REQUIREMENTS,
        value: connectFundRequirementsFor(middlewareChain),
      },
    },
  };
};

/**
 * Creates a Connect service on the selected chain (connect-gated path — does
 * NOT touch the shared staking-select create), unstaked. On a chain where
 * Connect can stake it then opens the staking step, whose default is Unstaked;
 * elsewhere it routes straight to the appropriate funding screen.
 */
export const useCreateConnectService = () => {
  const { goto: gotoSetup } = useSetup();
  const {
    services,
    refetch: refetchServices,
    updateSelectedServiceConfigId,
  } = useServices();
  const { setDefaultStakingProgramId } = useStakingProgram();
  const { markServiceAsNotInitiallyFunded } = useIsInitiallyFunded();

  return useCallback(
    async (chainId: AgentEvmChainId) => {
      // Never throw once the service exists: a retry would create a duplicate.
      const selectAndRoute = async (serviceConfigId: string) => {
        updateSelectedServiceConfigId(serviceConfigId);
        setDefaultStakingProgramId(NO_STAKING_PROGRAM_ID);
        if (hasUnstakedOption(AGENT_CONFIG[AgentMap.Connect], chainId)) {
          gotoSetup(SETUP_SCREEN.SelectStaking);
          return;
        }
        try {
          const route = await resolveFundingRoute(serviceConfigId);
          gotoSetup(route);
        } catch (error) {
          console.error(error);
          gotoSetup(SETUP_SCREEN.FundYourAgent);
        }
      };

      // Occupancy guard: Connect is one instance per chain. If the chosen chain
      // already has a Connect instance, never create a second one — select the
      // existing instance and route it on instead.
      const connectConfig = AGENT_CONFIG[AgentMap.Connect];
      const existing = (services ?? []).find(
        (service) =>
          matchesAgentConfig(service, connectConfig) &&
          asEvmChainId(service.home_chain) === chainId,
      );
      if (existing) {
        await selectAndRoute(existing.service_config_id);
        return;
      }

      const template = buildSingleChainTemplate(chainId);

      const newService = await onDummyServiceCreation(
        NO_STAKING_PROGRAM_ID,
        template,
      );
      const newServiceConfigId = newService.service_config_id;

      markServiceAsNotInitiallyFunded(newServiceConfigId);
      await refetchServices?.();
      await selectAndRoute(newServiceConfigId);
    },
    [
      services,
      refetchServices,
      updateSelectedServiceConfigId,
      setDefaultStakingProgramId,
      markServiceAsNotInitiallyFunded,
      gotoSetup,
    ],
  );
};
