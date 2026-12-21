import { isEmpty, isEqual } from 'lodash';

import { CHAIN_CONFIG } from '@/config/chains';
import {
  AgentMap,
  AgentType,
  EvmChainId,
  NO_STAKING_PROGRAM_ID,
  StakingProgramId,
} from '@/constants';
import {
  isSupportedMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChain,
} from '@/constants/chains';
import { EnvProvisionMap } from '@/constants/envVariables';
import {
  KPI_DESC_PREFIX,
  SERVICE_TEMPLATES,
} from '@/constants/serviceTemplates';
import { ServicesService } from '@/service/Services';
import {
  Address,
  AgentConfig,
  DeepPartial,
  Maybe,
  MiddlewareServiceResponse,
  Service,
  ServiceTemplate,
} from '@/types';

import { generateAgentName } from './generateAgentName';
import { logErrorOnce } from './logOnce';
import { isNoStakingProgram } from './stakingProgram';

/**
 * Returns the creation timestamp of a service from its hash_history.
 * The smallest key in hash_history represents the first block (creation).
 * Returns Infinity if hash_history is empty or missing.
 */
export const getServiceCreationTime = (
  service: MiddlewareServiceResponse,
): number => {
  const keys = Object.keys(service.hash_history || {}).map(Number);
  return keys.length > 0 ? Math.min(...keys) : Infinity;
};

/** Sort comparator: services created first come first. */
export const sortByCreationTime = (
  a: MiddlewareServiceResponse,
  b: MiddlewareServiceResponse,
): number => getServiceCreationTime(a) - getServiceCreationTime(b);

/**
 * A copy of `template` whose FIXED `FUND_REQUIREMENTS` names only `homeChain`.
 *
 * The value is a JSON object keyed by middleware chain. Narrowed from the
 * template's own value rather than rebuilt from the agent's constants, so this
 * stays free of any per-agent import — the utils barrel is loaded almost
 * everywhere, and reaching into a service template's config from here would
 * drag the token config in with it.
 */
export const narrowFundRequirementsToHomeChain = (
  template: ServiceTemplate,
  homeChain: MiddlewareChain,
): ServiceTemplate => {
  const fundRequirements = template.env_variables?.FUND_REQUIREMENTS;
  if (!fundRequirements) return template;

  let forHomeChain: unknown;
  try {
    forHomeChain = (
      JSON.parse(fundRequirements.value) as Record<string, unknown>
    )[homeChain];
  } catch {
    // Not JSON we recognise — leave it exactly as the template has it.
    return template;
  }

  return {
    ...template,
    env_variables: {
      ...template.env_variables,
      FUND_REQUIREMENTS: {
        ...fundRequirements,
        value: JSON.stringify(
          forHomeChain ? { [homeChain]: forHomeChain } : {},
        ),
      },
    },
  };
};

/** The template as Pearl sends it for a service on `homeChain`: Connect's `FUND_REQUIREMENTS` narrowed to that chain. */
export const templateForHomeChain = (
  template: ServiceTemplate,
  homeChain: MiddlewareChain,
): ServiceTemplate =>
  template.agentType === AgentMap.Connect
    ? narrowFundRequirementsToHomeChain(template, homeChain)
    : template;

/** For a phased-out agent, hash, agent_release and env stay as stored: the middleware refuses a new release for a repo it no longer trusts. */
export const updateServiceIfNeeded = async (
  service: Service,
  agentType: AgentType,
  updatedStakingProgramId?: StakingProgramId,
  agentConfig?: Pick<AgentConfig, 'isPhasedOut'>,
): Promise<void> => {
  const partialServiceTemplate: DeepPartial<ServiceTemplate> = {};

  const foundTemplate = SERVICE_TEMPLATES.find(
    (template) =>
      template.name === service.name || template.agentType === agentType,
  );

  if (!foundTemplate) return;

  // Connect runs one instance per chain and its `FUND_REQUIREMENTS` is FIXED,
  // so the diff below would re-push the every-chain map on every start and undo
  // the narrowing done at creation — leaving the agent reporting deficits for
  // chains this instance does not run on. Narrow to this service's home chain
  // first, so the value compared (and any value sent) is the per-chain one.
  const homeChainTemplate = templateForHomeChain(
    foundTemplate,
    service.home_chain,
  );
  // Compared against the stored package, a phased-out agent shows no package change.
  const serviceTemplate: ServiceTemplate = agentConfig?.isPhasedOut
    ? {
        ...homeChainTemplate,
        hash: service.hash,
        agent_release: service.agent_release,
        env_variables:
          service.env_variables as ServiceTemplate['env_variables'],
      }
    : homeChainTemplate;

  // Check if the hash is different
  if (service.hash !== serviceTemplate.hash) {
    partialServiceTemplate.hash = serviceTemplate.hash;
  }

  // Temporary: check if the service has incorrect name
  if (
    serviceTemplate.agentType === AgentMap.AgentsFun &&
    service.name !== serviceTemplate.name
  ) {
    partialServiceTemplate.name = serviceTemplate.name;
  }

  // If the description doesn't include "[Pearl service]" then update it
  if (!service.description.includes(KPI_DESC_PREFIX)) {
    partialServiceTemplate.description = `${KPI_DESC_PREFIX} ${service.description}`;
  }

  // Check if there's a need to update or add env variables
  const envVariablesToUpdate: ServiceTemplate['env_variables'] = {};
  Object.entries(serviceTemplate.env_variables).forEach(
    ([key, templateVariable]) => {
      const serviceEnvVariable = service.env_variables[key];

      // If there's a new variable in the template but it's not in the service
      if (
        !serviceEnvVariable &&
        (templateVariable.provision_type === EnvProvisionMap.FIXED ||
          templateVariable.provision_type === EnvProvisionMap.COMPUTED)
      ) {
        envVariablesToUpdate[key] = templateVariable;
      }

      // If the variable exist in the service and was just updated in the template
      if (
        serviceEnvVariable &&
        serviceEnvVariable.value !== templateVariable.value &&
        templateVariable.provision_type === EnvProvisionMap.FIXED
      ) {
        envVariablesToUpdate[key] = templateVariable;
      }

      // If the variable switched from fixed to computed, resend it to the
      // middleware so they update the value
      if (
        serviceEnvVariable &&
        serviceEnvVariable.provision_type === EnvProvisionMap.FIXED &&
        templateVariable.provision_type === EnvProvisionMap.COMPUTED
      ) {
        envVariablesToUpdate[key] = templateVariable;
      }
    },
  );

  // Detect env vars present on the service but no longer in the template.
  // PATCH merges env_variables and cannot remove keys — handle these via PUT below.
  const hasStaleEnvVariables = Object.keys(service.env_variables).some(
    (key) => !(key in serviceTemplate.env_variables),
  );

  // Stale keys defer the env to the PUT below, unless the hash changes: the new package's fixed values must ride the PATCH.
  if (
    !isEmpty(envVariablesToUpdate) &&
    (!hasStaleEnvVariables || partialServiceTemplate.hash !== undefined)
  ) {
    partialServiceTemplate.env_variables = envVariablesToUpdate;
  }

  // Check if fund_requirements were updated
  const serviceHomeChain = service.home_chain;
  const serviceHomeChainFundRequirements =
    service.chain_configs[serviceHomeChain].chain_data.user_params
      .fund_requirements;
  const templateFundRequirements =
    serviceTemplate.configurations[serviceHomeChain]?.fund_requirements;

  if (
    Object.entries(serviceHomeChainFundRequirements).some(([key, item]) => {
      return (
        templateFundRequirements?.[key as Address]?.agent !== item.agent ||
        templateFundRequirements?.[key as Address]?.safe !== item.safe
      );
    })
  ) {
    // Need to pass all fund requirements from the template
    // even if some of them were updated
    partialServiceTemplate.configurations = {
      [serviceHomeChain]: { fund_requirements: templateFundRequirements },
    };
  }

  // Check if the agent release was updated
  if (!isEqual(service.agent_release, serviceTemplate.agent_release)) {
    partialServiceTemplate.agent_release = serviceTemplate.agent_release;
  }

  // If staking program is updated
  if (updatedStakingProgramId) {
    partialServiceTemplate.configurations = {
      ...partialServiceTemplate.configurations,
      [serviceHomeChain]: {
        ...partialServiceTemplate.configurations?.[serviceHomeChain],
        staking_program_id: updatedStakingProgramId,
      },
    };
  }

  // Pearl has no custom-RPC setting, so a saved RPC that differs from this build's is outdated.
  Object.entries(service.chain_configs).forEach(([chain, chainConfig]) => {
    if (!isSupportedMiddlewareChain(chain)) return;
    const { rpc } = CHAIN_CONFIG[MIDDLEWARE_CHAIN_IDS[chain]];
    if (chainConfig.ledger_config.rpc === rpc) return;
    partialServiceTemplate.configurations = {
      ...partialServiceTemplate.configurations,
      [chain]: { ...partialServiceTemplate.configurations?.[chain], rpc },
    };
  });

  if (!isEmpty(partialServiceTemplate)) {
    await ServicesService.updateService({
      serviceConfigId: service.service_config_id,
      partialServiceTemplate,
    });
  }

  if (hasStaleEnvVariables) {
    await ServicesService.putService({
      serviceConfigId: service.service_config_id,
      partialServiceTemplate: {
        env_variables: keepUserEnvValues(
          serviceTemplate.env_variables,
          service.env_variables,
        ),
      },
    });
  }
};

/** The template's env set with the service's USER values kept, since a PUT replaces the whole set. */
const keepUserEnvValues = (
  templateEnv: ServiceTemplate['env_variables'],
  serviceEnv: Service['env_variables'],
): ServiceTemplate['env_variables'] =>
  Object.fromEntries(
    Object.entries(templateEnv).map(([key, templateVariable]) => {
      const serviceVariable = serviceEnv[key];
      if (
        templateVariable.provision_type !== EnvProvisionMap.USER ||
        !serviceVariable
      ) {
        return [key, templateVariable];
      }
      return [key, { ...templateVariable, value: serviceVariable.value }];
    }),
  );

/** The agent's `DISABLE_TRADING` template entry, read on call to stay out of the template import cycle. */
const getDisableTradingTemplateEntry = (agentType: AgentType) => {
  const entry = SERVICE_TEMPLATES.find(
    (template) => template.agentType === agentType,
  )?.env_variables.DISABLE_TRADING;
  if (!entry) {
    throw new Error(
      `${agentType} has no DISABLE_TRADING: no withdrawal-only mode`,
    );
  }
  return entry;
};

/** Whether the service is stored unstaked (`no_staking`) and redeem-only (`DISABLE_TRADING=true`). */
export const isInWithdrawalOnlyMode = (service: Service) =>
  isNoStakingProgram(
    service.chain_configs[service.home_chain]?.chain_data.user_params
      .staking_program_id,
  ) && service.env_variables.DISABLE_TRADING?.value === 'true';

/** Sets the service to run unstaked and redeem-only; skipped when already so, as a PATCH re-downloads the package. */
export const enableWithdrawalOnlyMode = async (
  service: Service,
  agentType: AgentType,
) => {
  if (isInWithdrawalOnlyMode(service)) return;
  const disableTrading = getDisableTradingTemplateEntry(agentType);
  try {
    await ServicesService.updateService({
      serviceConfigId: service.service_config_id,
      partialServiceTemplate: {
        configurations: {
          [service.home_chain]: { staking_program_id: NO_STAKING_PROGRAM_ID },
        },
        env_variables: {
          DISABLE_TRADING: { ...disableTrading, value: 'true' },
        },
      },
    });
  } catch (error) {
    // Otherwise indistinguishable from the template sync's PATCH failure.
    throw new Error(
      `Couldn't enable withdrawal-only mode for ${service.service_config_id}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
};

export const onDummyServiceCreation = async (
  stakingProgramId: StakingProgramId,
  serviceTemplateConfig: ServiceTemplate,
) => {
  return ServicesService.createService({
    serviceTemplate: serviceTemplateConfig,
    deploy: true,
    stakingProgramId,
  });
};

/**
 * Check if the token is a valid service id
 */
export const isValidServiceId = (
  token: number | null | undefined | -1,
): token is number => {
  return typeof token === 'number' && token !== -1 && token !== 0;
};

const supportedHomeChainOf = (
  supportedChains: readonly EvmChainId[],
  homeChain: Maybe<string>,
): Pick<AgentConfig, 'evmHomeChainId' | 'middlewareHomeChainId'> | null => {
  if (!homeChain || !isSupportedMiddlewareChain(homeChain)) return null;
  const evmHomeChainId = MIDDLEWARE_CHAIN_IDS[homeChain];
  return supportedChains.includes(evmHomeChainId)
    ? { evmHomeChainId, middlewareHomeChainId: homeChain }
    : null;
};

/**
 * Checks if a service belongs to a given agent config (the shared agent matcher).
 *
 * Multi-chain agents (`config.supportedChains` present, e.g. Connect) match any
 * instance sharing the `servicePublicId` whose `home_chain` is one of the
 * supported chains. Single-chain agents keep the original strict `home_chain`
 * equality, so their grouping/naming behaviour is unchanged.
 */
export const matchesAgentConfig = (
  service: Service | MiddlewareServiceResponse,
  config: AgentConfig,
): boolean => {
  if (service.service_public_id !== config.servicePublicId) return false;

  if (config.supportedChains) {
    return (
      supportedHomeChainOf(config.supportedChains, service.home_chain) !== null
    );
  }

  return service.home_chain === config.middlewareHomeChainId;
};

/**
 * @deprecated Alias of {@link matchesAgentConfig}, kept for existing callers.
 */
export const isServiceOfAgent = matchesAgentConfig;

/** See {@link withServiceHomeChain}. */
export const getServiceEvmChainId = (
  service: Maybe<Pick<Service, 'home_chain'>>,
  config: AgentConfig,
): EvmChainId =>
  withServiceHomeChain(config, service?.home_chain).evmHomeChainId;

/** `config` with its home chain set to an instance's, for a multi-chain agent on one of its supported chains. */
export const withServiceHomeChain = (
  config: AgentConfig,
  homeChain: Maybe<string>,
): AgentConfig => {
  if (!config.supportedChains || !homeChain) return config;
  const supported = supportedHomeChainOf(config.supportedChains, homeChain);
  if (supported) return { ...config, ...supported };
  logErrorOnce(
    `unsupported-home-chain:${config.servicePublicId}:${homeChain}`,
    `${config.displayName} instance on unsupported home chain "${homeChain}"; using ${config.middlewareHomeChainId}`,
  );
  return config;
};

/**
 * Get display name for a service instance.
 * Falls back to "My `agentName`" if the instance isn't deployed yet.
 */
export const getServiceInstanceName = (
  service: Maybe<Service>,
  displayName: string,
  evmHomeChainId: EvmChainId,
): string => {
  const homeChain = service?.home_chain;
  const tokenId = homeChain
    ? service?.chain_configs[homeChain]?.chain_data?.token
    : undefined;

  if (isValidServiceId(tokenId)) {
    return generateAgentName(evmHomeChainId, tokenId);
  }

  return `My ${displayName}`;
};
