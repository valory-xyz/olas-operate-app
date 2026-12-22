import {
  AgentMap,
  EvmChainIdMap,
  MiddlewareChainMap,
  StakingProgramId,
} from '../../constants';
import { AddressZero } from '../../constants/address';
import { EnvProvisionMap } from '../../constants/envVariables';
import {
  BASIUS_SERVICE_TEMPLATE,
  MODIUS_SERVICE_TEMPLATE,
} from '../../constants/serviceTemplates/service/babydegen';
import {
  CONNECT_SERVICE_TEMPLATE,
  connectFundRequirementsFor,
} from '../../constants/serviceTemplates/service/connect';
import { PREDICT_POLYMARKET_SERVICE_TEMPLATE } from '../../constants/serviceTemplates/service/trader';
import { STAKING_PROGRAM_IDS } from '../../constants/stakingProgram';
import { AgentConfig } from '../../types/Agent';
import { Service, ServiceTemplate } from '../../types/Service';
import { resetLoggedKeys } from '../../utils/logOnce';
import {
  enableWithdrawalOnlyMode,
  getServiceEvmChainId,
  getServiceInstanceName,
  isInWithdrawalOnlyMode,
  isValidServiceId,
  matchesAgentConfig,
  onDummyServiceCreation,
  updateServiceIfNeeded,
  withServiceHomeChain,
} from '../../utils/service';
import { makeChainConfig, makeService } from '../helpers/factories';
import {
  mockCreateService,
  mockPutService,
  mockUpdateService,
} from '../mocks/servicesService';

jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
// Fixed per-chain RPCs so the suite does not depend on the build env.
jest.mock('../../config/chains', () => ({
  CHAIN_CONFIG: {
    8453: { rpc: 'https://build-rpc.example/base' },
    42220: { rpc: 'https://build-rpc.example/celo' },
    34443: { rpc: 'https://build-rpc.example/mode' },
    137: { rpc: 'https://build-rpc.example/polygon' },
    4663: { rpc: 'https://build-rpc.example/robinhood' },
  },
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  '../../service/Services',
  () => require('../mocks/servicesService').servicesServiceMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../constants/serviceTemplates', () => {
  const { AddressZero: addr } = require('../../constants/address');
  return {
    KPI_DESC_PREFIX: '[Pearl service]',
    // Getter: the real templates import @/utils, which imports this module.
    get SERVICE_TEMPLATES() {
      // The real Connect template, so the multi-chain narrowing below is exercised
      // against the value the app actually ships rather than a hand-written copy.
      const {
        CONNECT_SERVICE_TEMPLATE: connectTemplate,
      } = require('../../constants/serviceTemplates/service/connect');
      const {
        PREDICT_POLYMARKET_SERVICE_TEMPLATE: polystratTemplate,
      } = require('../../constants/serviceTemplates/service/trader');
      const {
        BASIUS_SERVICE_TEMPLATE: basiusTemplate,
        MODIUS_SERVICE_TEMPLATE: modiusTemplate,
      } = require('../../constants/serviceTemplates/service/babydegen');
      return [
        {
          agentType: 'memeooorr',
          name: 'Agents.Fun',
          hash: 'bafybeiem4rsgu5ffgllwroru2ahaxb4wcw5zpxfszo6iiki7tvnmvbfe5q',
          description: '[Pearl service] Agents.Fun @twitter_handle',
          home_chain: 'base',
          env_variables: {
            RESET_PAUSE_DURATION: {
              name: 'Reset pause duration',
              description: '',
              value: '300',
              provision_type: 'fixed',
            },
            STORE_PATH: {
              name: 'Store path',
              description: '',
              value: 'persistent_data/',
              provision_type: 'computed',
            },
            PERSONA: {
              name: 'Persona description',
              description: '',
              value: '',
              provision_type: 'user',
            },
          },
          configurations: {
            base: {
              fund_requirements: {
                [addr]: {
                  agent: '325700000000000',
                  safe: '1628500000000000',
                },
              },
            },
          },
          agent_release: {
            is_aea: true,
            repository: {
              owner: 'valory-xyz',
              name: 'meme-ooorr',
              version: 'v2.3.1',
            },
          },
        },
        connectTemplate,
        polystratTemplate,
        basiusTemplate,
        modiusTemplate,
      ];
    },
  };
});
/* eslint-enable @typescript-eslint/no-var-requires */

const TEMPLATE_HASH =
  'bafybeiem4rsgu5ffgllwroru2ahaxb4wcw5zpxfszo6iiki7tvnmvbfe5q';

const TEMPLATE_FUND_REQUIREMENTS = {
  [AddressZero]: {
    agent: '325700000000000',
    safe: '1628500000000000',
  },
};

const TEMPLATE_AGENT_RELEASE = {
  is_aea: true,
  repository: {
    owner: 'valory-xyz',
    name: 'meme-ooorr',
    version: 'v2.3.1',
  },
};

const SERVICE_CONFIG_ID = 'sc-aa001122-bb33-cc44-dd55-eeff66778899';

/** The agent config of an agent Pearl still creates and updates. */
const ACTIVE = { isPhasedOut: false };

const BUILD_RPC = {
  [MiddlewareChainMap.BASE]: 'https://build-rpc.example/base',
  [MiddlewareChainMap.CELO]: 'https://build-rpc.example/celo',
  [MiddlewareChainMap.MODE]: 'https://build-rpc.example/mode',
  [MiddlewareChainMap.POLYGON]: 'https://build-rpc.example/polygon',
  [MiddlewareChainMap.ROBINHOOD]: 'https://build-rpc.example/robinhood',
} as const;

/** A chain_configs entry whose saved rpc matches this build's. */
const chainConfig = (
  chain: keyof typeof BUILD_RPC,
  overrides: Parameters<typeof makeChainConfig>[1] = {},
) => makeChainConfig(chain, { rpc: BUILD_RPC[chain], ...overrides });

const OUTDATED_BASE_RPC = 'https://proxy.autonolas.tech/base-rpc/';

const createService = (overrides: Record<string, unknown> = {}) =>
  ({
    service_config_id: SERVICE_CONFIG_ID,
    name: 'Agents.Fun',
    hash: TEMPLATE_HASH,
    description: '[Pearl service] Agents.Fun @twitter_handle',
    home_chain: MiddlewareChainMap.BASE,
    env_variables: {
      RESET_PAUSE_DURATION: { value: '300' },
      STORE_PATH: { value: 'persistent_data/' },
      PERSONA: { value: '' },
    },
    chain_configs: chainConfig(MiddlewareChainMap.BASE, {
      fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
    }),
    agent_release: TEMPLATE_AGENT_RELEASE,
    ...overrides,
  }) as unknown as Service;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('isValidServiceId', () => {
  it('returns true for positive numbers', () => {
    expect(isValidServiceId(1)).toBe(true);
    expect(isValidServiceId(100)).toBe(true);
  });

  it('returns false for 0', () => {
    expect(isValidServiceId(0)).toBe(false);
  });

  it('returns false for -1', () => {
    expect(isValidServiceId(-1)).toBe(false);
  });

  it('returns false for null', () => {
    expect(isValidServiceId(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isValidServiceId(undefined)).toBe(false);
  });
});

const createServiceFromTemplate = (
  template: ServiceTemplate,
  {
    stakingProgramId = template.configurations[template.home_chain]
      ?.staking_program_id,
    hash = template.hash,
    envVariables = {},
  }: {
    stakingProgramId?: StakingProgramId;
    hash?: string;
    envVariables?: Record<string, Partial<Service['env_variables'][string]>>;
  } = {},
) =>
  makeService({
    service_config_id: SERVICE_CONFIG_ID,
    name: template.name,
    hash,
    description: template.description,
    home_chain: template.home_chain,
    env_variables: {
      ...template.env_variables,
      ...envVariables,
    } as Service['env_variables'],
    chain_configs: chainConfig(template.home_chain as keyof typeof BUILD_RPC, {
      staking_program_id: stakingProgramId,
      fund_requirements:
        template.configurations[template.home_chain]?.fund_requirements,
    }),
    agent_release: template.agent_release,
  });

/** A Polystrat service in sync with its template, with `user_params` overrides. */
const createPolystratService = ({
  stakingProgramId = STAKING_PROGRAM_IDS.PolystratII,
  disableTrading = 'false',
  hash = PREDICT_POLYMARKET_SERVICE_TEMPLATE.hash,
}: {
  stakingProgramId?: StakingProgramId;
  disableTrading?: string;
  hash?: string;
} = {}) =>
  createServiceFromTemplate(PREDICT_POLYMARKET_SERVICE_TEMPLATE, {
    stakingProgramId,
    hash,
    envVariables: {
      DISABLE_TRADING: {
        ...PREDICT_POLYMARKET_SERVICE_TEMPLATE.env_variables.DISABLE_TRADING,
        value: disableTrading,
      },
    },
  });

describe('isInWithdrawalOnlyMode', () => {
  it.each([
    ['no_staking', 'true', true],
    ['no_staking', 'false', false],
    [STAKING_PROGRAM_IDS.PolystratII, 'true', false],
  ] as const)(
    'staking_program_id=%s, DISABLE_TRADING=%s -> %s',
    (stakingProgramId, disableTrading, expected) => {
      expect(
        isInWithdrawalOnlyMode(
          createPolystratService({ stakingProgramId, disableTrading }),
        ),
      ).toBe(expected);
    },
  );
});

describe('enableWithdrawalOnlyMode', () => {
  it('PATCHes staking_program_id=no_staking and DISABLE_TRADING=true', async () => {
    await enableWithdrawalOnlyMode(
      createPolystratService(),
      AgentMap.Polystrat,
    );

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        configurations: {
          [MiddlewareChainMap.POLYGON]: { staking_program_id: 'no_staking' },
        },
        env_variables: {
          DISABLE_TRADING: {
            ...PREDICT_POLYMARKET_SERVICE_TEMPLATE.env_variables
              .DISABLE_TRADING,
            value: 'true',
          },
        },
      },
    });
  });

  it('sends no PATCH when the service is already in withdrawal-only mode', async () => {
    await enableWithdrawalOnlyMode(
      createPolystratService({
        stakingProgramId: 'no_staking',
        disableTrading: 'true',
      }),
      AgentMap.Polystrat,
    );

    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('names the service when the PATCH fails, keeping the cause', async () => {
    const cause = new Error('Failed to update service');
    mockUpdateService.mockRejectedValueOnce(cause);

    const error = await enableWithdrawalOnlyMode(
      createPolystratService(),
      AgentMap.Polystrat,
    ).catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      `Couldn't enable withdrawal-only mode for ${SERVICE_CONFIG_ID}: Failed to update service`,
    );
    expect((error as Error).cause).toBe(cause);
  });

  it('refuses an agent whose template has no DISABLE_TRADING', async () => {
    await expect(
      enableWithdrawalOnlyMode(createService(), AgentMap.AgentsFun),
    ).rejects.toThrow('memeooorr has no DISABLE_TRADING');
    expect(mockUpdateService).not.toHaveBeenCalled();
  });
});

describe('template sync, then withdrawal-only mode', () => {
  it('keeps DISABLE_TRADING=true through a PUT replacement of the env set', async () => {
    const base = createPolystratService({
      stakingProgramId: 'no_staking',
      disableTrading: 'true',
    });
    // A key the template dropped forces the PUT branch.
    const service = {
      ...base,
      env_variables: {
        ...base.env_variables,
        REMOVED_VARIABLE: { value: 'legacy' },
      },
    } as unknown as Service;

    await updateServiceIfNeeded(service, AgentMap.Polystrat, ACTIVE);
    await enableWithdrawalOnlyMode(service, AgentMap.Polystrat);

    expect(mockPutService).toHaveBeenCalledTimes(1);
    const [{ partialServiceTemplate }] = mockPutService.mock.calls[0];
    expect(partialServiceTemplate.env_variables.DISABLE_TRADING).toEqual({
      ...PREDICT_POLYMARKET_SERVICE_TEMPLATE.env_variables.DISABLE_TRADING,
      value: 'true',
    });
    expect(
      partialServiceTemplate.env_variables.REMOVED_VARIABLE,
    ).toBeUndefined();
  });

  it('drops a stored MECH_REQUEST_PRICE the template no longer sets', async () => {
    const base = createPolystratService();
    const service = {
      ...base,
      env_variables: {
        ...base.env_variables,
        MECH_REQUEST_PRICE: { value: '10000000000000000' },
      },
    } as unknown as Service;

    await updateServiceIfNeeded(service, AgentMap.Polystrat, ACTIVE);

    expect(mockPutService).toHaveBeenCalledTimes(1);
    const [{ partialServiceTemplate }] = mockPutService.mock.calls[0];
    expect(partialServiceTemplate.env_variables).not.toHaveProperty(
      'MECH_REQUEST_PRICE',
    );
    expect(partialServiceTemplate.env_variables.DISABLE_TRADING).toEqual(
      PREDICT_POLYMARKET_SERVICE_TEMPLATE.env_variables.DISABLE_TRADING,
    );
  });

  it('drops a stored MECH_TOOL the Basius template no longer sets', async () => {
    const service = createServiceFromTemplate(BASIUS_SERVICE_TEMPLATE, {
      envVariables: { MECH_TOOL: { value: 'prediction-offline-v1' } },
    });

    await updateServiceIfNeeded(service, AgentMap.Basius, ACTIVE);

    expect(mockPutService).toHaveBeenCalledTimes(1);
    const [{ partialServiceTemplate }] = mockPutService.mock.calls[0];
    expect(partialServiceTemplate.env_variables).not.toHaveProperty(
      'MECH_TOOL',
    );
  });

  it('drops the stored variables the Modius template no longer sets', async () => {
    const dropped = {
      STAKING_ACTIVITY_CHECKER_CONTRACT_ADDRESS: { value: 'Unused' },
      MIN_SWAP_AMOUNT_THRESHOLD: { value: '15' },
      SELECTED_STRATEGIES: {
        value: '["balancer_pools_search", "asset_lending"]',
      },
    };
    const service = createServiceFromTemplate(MODIUS_SERVICE_TEMPLATE, {
      envVariables: dropped,
    });

    await updateServiceIfNeeded(service, AgentMap.Modius, ACTIVE);

    expect(mockPutService).toHaveBeenCalledTimes(1);
    const [{ partialServiceTemplate }] = mockPutService.mock.calls[0];
    Object.keys(dropped).forEach((name) =>
      expect(partialServiceTemplate.env_variables).not.toHaveProperty(name),
    );
  });

  it("sends the template's default for a USER variable the service doesn't have yet", async () => {
    // A Polystrat service created before DISABLE_TRADING existed.
    const base = createPolystratService();
    const { DISABLE_TRADING: _omitted, ...envWithoutDisableTrading } =
      base.env_variables;
    const service = {
      ...base,
      env_variables: {
        ...envWithoutDisableTrading,
        REMOVED_VARIABLE: { value: 'legacy' },
      },
    } as unknown as Service;

    await updateServiceIfNeeded(service, AgentMap.Polystrat, ACTIVE);

    const [{ partialServiceTemplate }] = mockPutService.mock.calls[0];
    expect(partialServiceTemplate.env_variables.DISABLE_TRADING).toEqual(
      PREDICT_POLYMARKET_SERVICE_TEMPLATE.env_variables.DISABLE_TRADING,
    );
  });
});

describe('updateServiceIfNeeded', () => {
  describe('for a phased-out agent', () => {
    const oldPackageService = () =>
      createServiceFromTemplate(BASIUS_SERVICE_TEMPLATE, {
        hash: 'bafybeiold',
        envVariables: { STALE_VARIABLE: { value: 'legacy' } },
      });

    it('sends the staking program but not the hash, agent_release or env', async () => {
      const service = {
        ...oldPackageService(),
        agent_release: {
          ...BASIUS_SERVICE_TEMPLATE.agent_release,
          repository: {
            ...BASIUS_SERVICE_TEMPLATE.agent_release.repository,
            version: 'v0.0.1',
          },
        },
      };

      await updateServiceIfNeeded(
        service,
        AgentMap.Basius,
        { isPhasedOut: true },
        STAKING_PROGRAM_IDS.PearlBeta,
      );

      expect(mockUpdateService).toHaveBeenCalledTimes(1);
      const [{ partialServiceTemplate }] = mockUpdateService.mock.calls[0];
      expect(partialServiceTemplate).not.toHaveProperty('hash');
      expect(partialServiceTemplate).not.toHaveProperty('agent_release');
      expect(partialServiceTemplate).not.toHaveProperty('env_variables');
      expect(
        partialServiceTemplate.configurations[service.home_chain]
          .staking_program_id,
      ).toBe(STAKING_PROGRAM_IDS.PearlBeta);
      expect(mockPutService).not.toHaveBeenCalled();
    });

    it.each([
      [true, false],
      [false, true],
    ])(
      'sends a changed fixed env value only when the agent is not phased out (phased out: %s)',
      async (isPhasedOut, sendsEnv) => {
        const service = createServiceFromTemplate(BASIUS_SERVICE_TEMPLATE, {
          envVariables: {
            STAKING_CHAIN: {
              ...BASIUS_SERVICE_TEMPLATE.env_variables.STAKING_CHAIN,
              value: 'mode',
            },
          },
        });

        await updateServiceIfNeeded(
          service,
          AgentMap.Basius,
          { isPhasedOut },
          STAKING_PROGRAM_IDS.PearlBeta,
        );

        const [{ partialServiceTemplate }] = mockUpdateService.mock.calls[0];
        expect('env_variables' in partialServiceTemplate).toBe(sendsEnv);
      },
    );

    it.each([
      [true, false],
      [false, true],
    ])(
      'adds a fixed env key the stored service lacks only when the agent is not phased out (phased out: %s)',
      async (isPhasedOut, sendsEnv) => {
        const service = createServiceFromTemplate(BASIUS_SERVICE_TEMPLATE);
        delete service.env_variables.STAKING_CHAIN;

        await updateServiceIfNeeded(
          service,
          AgentMap.Basius,
          { isPhasedOut },
          STAKING_PROGRAM_IDS.PearlBeta,
        );

        const [{ partialServiceTemplate }] = mockUpdateService.mock.calls[0];
        expect('env_variables' in partialServiceTemplate).toBe(sendsEnv);
        expect(
          partialServiceTemplate.env_variables?.STAKING_CHAIN !== undefined,
        ).toBe(sendsEnv);
        expect(mockPutService).not.toHaveBeenCalled();
      },
    );

    it('still moves the same service to the template package when not phased out', async () => {
      await updateServiceIfNeeded(
        oldPackageService(),
        AgentMap.Basius,
        ACTIVE,
        STAKING_PROGRAM_IDS.PearlBeta,
      );

      const [{ partialServiceTemplate }] = mockUpdateService.mock.calls[0];
      expect(partialServiceTemplate.hash).toBe(BASIUS_SERVICE_TEMPLATE.hash);
      expect(mockPutService).toHaveBeenCalledTimes(1);
    });
  });

  it('does not update when no template is matched', async () => {
    const service = createService({ name: 'Unknown service' });
    await updateServiceIfNeeded(service, AgentMap.PredictTrader, ACTIVE);
    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it("keeps a withdrawal-only DISABLE_TRADING=true out of the template sync's PATCH", async () => {
    // A stale hash forces a PATCH, so the env diff is actually sent.
    const service = createPolystratService({
      disableTrading: 'true',
      hash: 'bafy-stale-hash',
    });

    await updateServiceIfNeeded(service, AgentMap.Polystrat, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledTimes(1);
    const [{ partialServiceTemplate }] = mockUpdateService.mock.calls[0];
    expect(partialServiceTemplate.hash).toBe(
      PREDICT_POLYMARKET_SERVICE_TEMPLATE.hash,
    );
    expect(
      partialServiceTemplate.env_variables?.DISABLE_TRADING,
    ).toBeUndefined();
    expect(mockPutService).not.toHaveBeenCalled();
  });

  it('does not update when the service already matches the template', async () => {
    const service = createService();
    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);
    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('updates hash when it differs from template', async () => {
    const service = createService({
      hash: 'bafybeiold000000000000000000000000000000000000000000000000000',
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        hash: TEMPLATE_HASH,
      },
    });
  });

  it('updates name when AgentsFun service name differs from template', async () => {
    const service = createService({
      name: 'Old Agents.Fun Name',
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: expect.objectContaining({
        name: 'Agents.Fun',
      }),
    });
  });

  it('prepends KPI prefix to description when missing', async () => {
    const service = createService({
      description: 'Agents.Fun @2252_raver',
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        description: '[Pearl service] Agents.Fun @2252_raver',
      },
    });
  });

  it('updates fixed env variable when value differs', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '60' },
        STORE_PATH: { value: 'persistent_data/' },
        PERSONA: { value: '' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        env_variables: {
          RESET_PAUSE_DURATION: {
            name: 'Reset pause duration',
            description: '',
            value: '300',
            provision_type: 'fixed',
          },
        },
      },
    });
  });

  it('adds missing fixed env variable from template', async () => {
    const service = createService({
      env_variables: {
        STORE_PATH: { value: 'persistent_data/' },
        PERSONA: { value: '' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        env_variables: {
          RESET_PAUSE_DURATION: {
            name: 'Reset pause duration',
            description: '',
            value: '300',
            provision_type: 'fixed',
          },
        },
      },
    });
  });

  it('adds missing computed env variable from template', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '300' },
        PERSONA: { value: '' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        env_variables: {
          STORE_PATH: {
            name: 'Store path',
            description: '',
            value: 'persistent_data/',
            provision_type: 'computed',
          },
        },
      },
    });
  });

  it('resends env variable when it switched from fixed to computed', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '300' },
        STORE_PATH: { value: 'persistent_data/', provision_type: 'fixed' },
        PERSONA: { value: '' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        env_variables: {
          STORE_PATH: {
            name: 'Store path',
            description: '',
            value: 'persistent_data/',
            provision_type: 'computed',
          },
        },
      },
    });
  });

  it('does not resend a computed env variable that is already computed', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '300' },
        STORE_PATH: { value: 'other/', provision_type: 'computed' },
        PERSONA: { value: '' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('does not update user env variables even when value differs', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '300' },
        STORE_PATH: { value: 'persistent_data/' },
        PERSONA: { value: 'You are a cat lover.' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('replaces env_variables via PUT when the service has stale keys not in template, keeping only USER values', async () => {
    const service = createService({
      env_variables: {
        // FIXED and COMPUTED values that differ go back to the template's.
        RESET_PAUSE_DURATION: { value: '60' },
        STORE_PATH: { value: 'elsewhere/' },
        PERSONA: { value: 'A curious agent' },
        REMOVED_VARIABLE: { value: 'legacy' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).not.toHaveBeenCalled();
    expect(mockPutService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        env_variables: {
          RESET_PAUSE_DURATION: {
            name: 'Reset pause duration',
            description: '',
            value: '300',
            provision_type: 'fixed',
          },
          STORE_PATH: {
            name: 'Store path',
            description: '',
            value: 'persistent_data/',
            provision_type: 'computed',
          },
          // A USER value is the service's, not the template's default.
          PERSONA: {
            name: 'Persona description',
            description: '',
            value: 'A curious agent',
            provision_type: 'user',
          },
        },
      },
    });
  });

  it('sends the changed fixed values with a new hash even when stale keys exist, then PUTs the full set', async () => {
    const service = createService({
      hash: 'bafybeiold000000000000000000000000000000000000000000000000000',
      env_variables: {
        RESET_PAUSE_DURATION: { value: '60' },
        STORE_PATH: { value: 'persistent_data/' },
        PERSONA: { value: '' },
        REMOVED_VARIABLE: { value: 'legacy' },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        hash: TEMPLATE_HASH,
        env_variables: {
          RESET_PAUSE_DURATION: {
            name: 'Reset pause duration',
            description: '',
            value: '300',
            provision_type: 'fixed',
          },
        },
      },
    });
    expect(mockPutService).toHaveBeenCalledTimes(1);
  });

  it('omits env_variables from the PATCH body when stale keys exist and the hash is unchanged', async () => {
    const service = createService({
      env_variables: {
        RESET_PAUSE_DURATION: { value: '60' },
        STORE_PATH: { value: 'persistent_data/' },
        PERSONA: { value: '' },
        REMOVED_VARIABLE: { value: 'legacy' },
      },
      agent_release: {
        is_aea: true,
        repository: {
          owner: 'valory-xyz',
          name: 'meme-ooorr',
          version: 'v2.0.0',
        },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: { agent_release: TEMPLATE_AGENT_RELEASE },
    });
    expect(mockPutService).toHaveBeenCalledTimes(1);
  });

  it('updates fund requirements when they differ', async () => {
    const service = createService({
      chain_configs: chainConfig(MiddlewareChainMap.BASE, {
        fund_requirements: {
          [AddressZero]: { agent: '100000000000000', safe: '500000000000000' },
        },
      }),
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        configurations: {
          [MiddlewareChainMap.BASE]: {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
          },
        },
      },
    });
  });

  it('updates agent release when version differs', async () => {
    const service = createService({
      agent_release: {
        is_aea: true,
        repository: {
          owner: 'valory-xyz',
          name: 'meme-ooorr',
          version: 'v2.0.0',
        },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        agent_release: TEMPLATE_AGENT_RELEASE,
      },
    });
  });

  it('does not update service_public_id even when it differs', async () => {
    const service = createService({
      service_public_id: 'valory/old-service:0.0.1',
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);
    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('does not update hash_history even when it differs', async () => {
    const service = createService({
      hash_history: { '1700000000': 'bafybeiold' },
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);
    expect(mockUpdateService).not.toHaveBeenCalled();
  });

  it('does not update chain_configs metadata when only hash changes', async () => {
    const service = createService({
      hash: 'bafybeiold000000000000000000000000000000000000000000000000000',
      chain_configs: chainConfig(MiddlewareChainMap.BASE, {
        fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
      }),
    });

    await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);
    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        hash: TEMPLATE_HASH,
      },
    });

    // Verify chain_configs metadata is NOT in the update
    const updatePayload =
      mockUpdateService.mock.calls[0][0].partialServiceTemplate;
    expect(updatePayload).not.toHaveProperty('chain_configs');
    expect(updatePayload).not.toHaveProperty('service_public_id');
    expect(updatePayload).not.toHaveProperty('hash_history');
  });

  describe('Connect agent_release.password_stdin', () => {
    const { password_stdin: _, ...releaseWithoutStdin } =
      CONNECT_SERVICE_TEMPLATE.agent_release;
    const connectService = (agent_release: typeof releaseWithoutStdin) =>
      createService({
        name: 'Connect',
        home_chain: MiddlewareChainMap.ROBINHOOD,
        hash: CONNECT_SERVICE_TEMPLATE.hash,
        agent_release,
        chain_configs: chainConfig(MiddlewareChainMap.ROBINHOOD, {
          fund_requirements:
            CONNECT_SERVICE_TEMPLATE.configurations[
              MiddlewareChainMap.ROBINHOOD
            ]?.fund_requirements,
        }),
        env_variables: {
          FUND_REQUIREMENTS: {
            value: connectFundRequirementsFor(MiddlewareChainMap.ROBINHOOD),
            provision_type: EnvProvisionMap.FIXED,
          },
        },
      });

    it('declares that the Connect runner takes the password on stdin', () => {
      expect(CONNECT_SERVICE_TEMPLATE.agent_release.password_stdin).toBe(true);
    });

    it('sends the template agent_release once to a service stored without it', async () => {
      await updateServiceIfNeeded(
        connectService(releaseWithoutStdin),
        AgentMap.Connect,
        ACTIVE,
      );

      const pushed = mockUpdateService.mock.calls[0][0].partialServiceTemplate;
      expect(pushed.agent_release).toEqual({
        ...releaseWithoutStdin,
        password_stdin: true,
      });
    });

    it('sends no agent_release once the middleware returns it with the field', async () => {
      await updateServiceIfNeeded(
        connectService(CONNECT_SERVICE_TEMPLATE.agent_release),
        AgentMap.Connect,
        ACTIVE,
      );

      const pushed =
        mockUpdateService.mock.calls[0]?.[0]?.partialServiceTemplate;
      expect(pushed?.agent_release).toBeUndefined();
    });
  });

  it('narrows Connect FUND_REQUIREMENTS to the service home chain', async () => {
    // Connect runs one instance per chain. FUND_REQUIREMENTS is FIXED, so
    // without narrowing this diff would re-push the every-chain map on every
    // start and undo what `useCreateConnectService` narrowed at creation,
    // making the agent report deficits for chains it does not run on.
    const service = createService({
      name: 'Connect',
      home_chain: MiddlewareChainMap.ROBINHOOD,
      hash: CONNECT_SERVICE_TEMPLATE.hash,
      agent_release: CONNECT_SERVICE_TEMPLATE.agent_release,
      chain_configs: chainConfig(MiddlewareChainMap.ROBINHOOD, {
        fund_requirements:
          CONNECT_SERVICE_TEMPLATE.configurations[MiddlewareChainMap.ROBINHOOD]
            ?.fund_requirements,
      }),
      env_variables: {
        FUND_REQUIREMENTS: {
          value: connectFundRequirementsFor(MiddlewareChainMap.ROBINHOOD),
          provision_type: EnvProvisionMap.FIXED,
        },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.Connect, ACTIVE);

    // Already narrowed, so there is nothing to push back.
    const pushed = mockUpdateService.mock.calls[0]?.[0]?.partialServiceTemplate;
    expect(pushed?.env_variables?.FUND_REQUIREMENTS).toBeUndefined();
  });

  it('re-narrows a Connect service still holding the every-chain map', async () => {
    const service = createService({
      name: 'Connect',
      home_chain: MiddlewareChainMap.ROBINHOOD,
      hash: CONNECT_SERVICE_TEMPLATE.hash,
      agent_release: CONNECT_SERVICE_TEMPLATE.agent_release,
      chain_configs: chainConfig(MiddlewareChainMap.ROBINHOOD, {
        fund_requirements:
          CONNECT_SERVICE_TEMPLATE.configurations[MiddlewareChainMap.ROBINHOOD]
            ?.fund_requirements,
      }),
      env_variables: {
        FUND_REQUIREMENTS: {
          value: CONNECT_SERVICE_TEMPLATE.env_variables.FUND_REQUIREMENTS.value,
          provision_type: EnvProvisionMap.FIXED,
        },
      },
    });

    await updateServiceIfNeeded(service, AgentMap.Connect, ACTIVE);

    const pushed = mockUpdateService.mock.calls[0][0].partialServiceTemplate;
    expect(pushed.env_variables.FUND_REQUIREMENTS.value).toBe(
      connectFundRequirementsFor(MiddlewareChainMap.ROBINHOOD),
    );
    // The narrowed value names one chain, not all three.
    expect(
      Object.keys(JSON.parse(pushed.env_variables.FUND_REQUIREMENTS.value)),
    ).toEqual([MiddlewareChainMap.ROBINHOOD]);
  });

  it('updates staking program when requested even with no other changes', async () => {
    const service = createService();

    await updateServiceIfNeeded(
      service,
      AgentMap.AgentsFun,
      ACTIVE,
      'staking-program-v3' as StakingProgramId,
    );

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: {
        configurations: {
          [MiddlewareChainMap.BASE]: {
            staking_program_id: 'staking-program-v3',
          },
        },
      },
    });
  });

  it('merges staking program with existing fund_requirements in configurations', async () => {
    const service = createService({
      chain_configs: chainConfig(MiddlewareChainMap.BASE, {
        fund_requirements: {
          [AddressZero]: { agent: '100000000000000', safe: '500000000000000' },
        },
      }),
    });

    await updateServiceIfNeeded(
      service,
      AgentMap.AgentsFun,
      ACTIVE,
      'staking-program-v3' as StakingProgramId,
    );

    expect(mockUpdateService).toHaveBeenCalledWith({
      serviceConfigId: SERVICE_CONFIG_ID,
      partialServiceTemplate: expect.objectContaining({
        configurations: {
          [MiddlewareChainMap.BASE]: {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
            staking_program_id: 'staking-program-v3',
          },
        },
      }),
    });
  });

  describe('saved RPCs', () => {
    const currentBaseRpc = BUILD_RPC[MiddlewareChainMap.BASE];

    it("sends a chain's rpc when the saved one differs from this build's", async () => {
      const service = createService({
        chain_configs: chainConfig(MiddlewareChainMap.BASE, {
          rpc: OUTDATED_BASE_RPC,
          fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
        }),
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.BASE]: { rpc: currentBaseRpc },
          },
        },
      });
    });

    it('sends nothing when every saved rpc matches this build', async () => {
      const service = createService({
        chain_configs: chainConfig(MiddlewareChainMap.BASE, {
          fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
        }),
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).not.toHaveBeenCalled();
    });

    it('sends rpc and fund_requirements in the same configurations entry', async () => {
      const service = createService({
        chain_configs: chainConfig(MiddlewareChainMap.BASE, {
          rpc: OUTDATED_BASE_RPC,
          fund_requirements: {
            [AddressZero]: { agent: '1', safe: '1' },
          },
        }),
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).toHaveBeenCalledTimes(1);
      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.BASE]: {
              fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
              rpc: currentBaseRpc,
            },
          },
        },
      });
    });

    it('sends rpc with an updated staking program in one update', async () => {
      const service = createService({
        chain_configs: chainConfig(MiddlewareChainMap.BASE, {
          rpc: OUTDATED_BASE_RPC,
          fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
        }),
      });

      await updateServiceIfNeeded(
        service,
        AgentMap.AgentsFun,
        ACTIVE,
        'staking-program-v3' as StakingProgramId,
      );

      expect(mockUpdateService).toHaveBeenCalledTimes(1);
      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.BASE]: {
              staking_program_id: 'staking-program-v3',
              rpc: currentBaseRpc,
            },
          },
        },
      });
    });

    it("merges one chain's rpc with another chain's queued changes", async () => {
      const service = createService({
        chain_configs: {
          ...chainConfig(MiddlewareChainMap.BASE, {
            fund_requirements: {
              [AddressZero]: { agent: '1', safe: '1' },
            },
          }),
          ...chainConfig(MiddlewareChainMap.CELO, {
            rpc: 'https://forno.celo.org',
          }),
        },
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).toHaveBeenCalledTimes(1);
      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.BASE]: {
              fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
            },
            [MiddlewareChainMap.CELO]: {
              rpc: BUILD_RPC[MiddlewareChainMap.CELO],
            },
          },
        },
      });
    });

    it('moves a saved public Celo rpc on a chain other than the home chain', async () => {
      const service = createService({
        chain_configs: {
          ...chainConfig(MiddlewareChainMap.BASE, {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
          }),
          ...chainConfig(MiddlewareChainMap.CELO, {
            rpc: 'https://forno.celo.org',
          }),
        },
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.CELO]: {
              rpc: BUILD_RPC[MiddlewareChainMap.CELO],
            },
          },
        },
      });
    });

    it('skips a saved chain Pearl has no chain config for', async () => {
      const service = createService({
        chain_configs: {
          ...chainConfig(MiddlewareChainMap.BASE, {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
          }),
          ...makeChainConfig(MiddlewareChainMap.SOLANA, {
            rpc: 'https://api.mainnet-beta.solana.com',
          }),
        },
      });

      await expect(
        updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE),
      ).resolves.toBeUndefined();
      expect(mockUpdateService).not.toHaveBeenCalled();
    });

    it("moves an outdated saved Mode rpc to the build's", async () => {
      const service = createService({
        chain_configs: {
          ...chainConfig(MiddlewareChainMap.BASE, {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
          }),
          ...makeChainConfig(MiddlewareChainMap.MODE, {
            rpc: 'https://outdated.example/mode',
          }),
        },
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).toHaveBeenCalledWith({
        serviceConfigId: SERVICE_CONFIG_ID,
        partialServiceTemplate: {
          configurations: {
            [MiddlewareChainMap.MODE]: {
              rpc: BUILD_RPC[MiddlewareChainMap.MODE],
            },
          },
        },
      });
    });

    it("sends nothing for a saved Mode rpc equal to the build's", async () => {
      const service = createService({
        chain_configs: {
          ...chainConfig(MiddlewareChainMap.BASE, {
            fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
          }),
          ...chainConfig(MiddlewareChainMap.MODE),
        },
      });

      await updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE);

      expect(mockUpdateService).not.toHaveBeenCalled();
    });

    it('propagates a failed update and sends nothing else', async () => {
      mockUpdateService.mockRejectedValueOnce(new Error('update failed'));
      const service = createService({
        env_variables: {
          ...createService().env_variables,
          REMOVED_VARIABLE: { value: 'legacy' },
        },
        chain_configs: chainConfig(MiddlewareChainMap.BASE, {
          rpc: OUTDATED_BASE_RPC,
          fund_requirements: TEMPLATE_FUND_REQUIREMENTS,
        }),
      });

      await expect(
        updateServiceIfNeeded(service, AgentMap.AgentsFun, ACTIVE),
      ).rejects.toThrow('update failed');
      expect(mockPutService).not.toHaveBeenCalled();
    });
  });
});

describe('onDummyServiceCreation', () => {
  it('creates and deploys a service from template', async () => {
    const serviceTemplate = {
      name: 'dummy-template',
    } as unknown as ServiceTemplate;

    await onDummyServiceCreation(
      'staking-program-v1' as StakingProgramId,
      serviceTemplate,
    );

    expect(mockCreateService).toHaveBeenCalledTimes(1);
    expect(mockCreateService).toHaveBeenCalledWith({
      serviceTemplate,
      deploy: true,
      stakingProgramId: 'staking-program-v1',
    });
  });
});

describe('getServiceInstanceName', () => {
  const makeServiceWithToken = (token: number | null | undefined) =>
    ({
      home_chain: MiddlewareChainMap.GNOSIS,
      chain_configs: {
        [MiddlewareChainMap.GNOSIS]: {
          chain_data: { token },
        },
      },
    }) as unknown as Service;

  it('returns generated name when service has a valid token ID', () => {
    const service = makeServiceWithToken(42);
    const name = getServiceInstanceName(
      service,
      'Omenstrat',
      EvmChainIdMap.Gnosis,
    );
    // generateAgentName returns a deterministic name for a given chainId + tokenId
    expect(name).not.toBe('My Omenstrat');
    expect(name.length).toBeGreaterThan(0);
  });

  it('returns fallback when token is null', () => {
    const service = makeServiceWithToken(null);
    expect(
      getServiceInstanceName(service, 'Omenstrat', EvmChainIdMap.Gnosis),
    ).toBe('My Omenstrat');
  });

  it('returns fallback when token is 0', () => {
    const service = makeServiceWithToken(0);
    expect(
      getServiceInstanceName(service, 'Optimus', EvmChainIdMap.Optimism),
    ).toBe('My Optimus');
  });

  it('returns fallback when token is -1', () => {
    const service = makeServiceWithToken(-1);
    expect(
      getServiceInstanceName(service, 'Polystrat', EvmChainIdMap.Polygon),
    ).toBe('My Polystrat');
  });

  it('returns fallback when token is undefined', () => {
    const service = makeServiceWithToken(undefined);
    expect(getServiceInstanceName(service, 'Modius', EvmChainIdMap.Mode)).toBe(
      'My Modius',
    );
  });

  it('returns fallback when service is null', () => {
    expect(
      getServiceInstanceName(null, 'Omenstrat', EvmChainIdMap.Gnosis),
    ).toBe('My Omenstrat');
  });

  it('returns fallback when service is undefined', () => {
    expect(
      getServiceInstanceName(undefined, 'Optimus', EvmChainIdMap.Optimism),
    ).toBe('My Optimus');
  });

  it('returns consistent name for same chainId and tokenId', () => {
    const service = makeServiceWithToken(42);
    const name1 = getServiceInstanceName(
      service,
      'Omenstrat',
      EvmChainIdMap.Gnosis,
    );
    const name2 = getServiceInstanceName(
      service,
      'Omenstrat',
      EvmChainIdMap.Gnosis,
    );
    expect(name1).toBe(name2);
  });

  it('returns different names for different tokenIds', () => {
    const service1 = makeServiceWithToken(42);
    const service2 = makeServiceWithToken(99);
    const name1 = getServiceInstanceName(
      service1,
      'Omenstrat',
      EvmChainIdMap.Gnosis,
    );
    const name2 = getServiceInstanceName(
      service2,
      'Omenstrat',
      EvmChainIdMap.Gnosis,
    );
    expect(name1).not.toBe(name2);
  });
});

describe('matchesAgentConfig', () => {
  // Minimal single-chain config (existing agents).
  const singleChainConfig = {
    servicePublicId: 'valory/trader_pearl:0.1.0',
    middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    evmHomeChainId: EvmChainIdMap.Gnosis,
  } as unknown as AgentConfig;

  // Minimal multi-chain config (Connect).
  const multiChainConfig = {
    servicePublicId: 'valory/connect:0.1.0',
    middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    evmHomeChainId: EvmChainIdMap.Gnosis,
    supportedChains: [
      EvmChainIdMap.Polygon,
      EvmChainIdMap.Base,
      EvmChainIdMap.Gnosis,
    ],
  } as unknown as AgentConfig;

  const makeServiceOn = (publicId: string, chain: string) =>
    ({
      service_public_id: publicId,
      home_chain: chain,
    }) as unknown as Service;

  describe('single-chain agents (behaviour unchanged)', () => {
    it('matches when public id and home_chain match', () => {
      const service = makeServiceOn(
        'valory/trader_pearl:0.1.0',
        MiddlewareChainMap.GNOSIS,
      );
      expect(matchesAgentConfig(service, singleChainConfig)).toBe(true);
    });

    it('does not match when home_chain differs', () => {
      const service = makeServiceOn(
        'valory/trader_pearl:0.1.0',
        MiddlewareChainMap.BASE,
      );
      expect(matchesAgentConfig(service, singleChainConfig)).toBe(false);
    });

    it('does not match when public id differs', () => {
      const service = makeServiceOn(
        'valory/other:0.1.0',
        MiddlewareChainMap.GNOSIS,
      );
      expect(matchesAgentConfig(service, singleChainConfig)).toBe(false);
    });
  });

  describe('multi-chain agents (Connect)', () => {
    it.each([
      MiddlewareChainMap.POLYGON,
      MiddlewareChainMap.BASE,
      MiddlewareChainMap.GNOSIS,
    ])('matches an instance on supported chain %s', (chain) => {
      const service = makeServiceOn('valory/connect:0.1.0', chain);
      expect(matchesAgentConfig(service, multiChainConfig)).toBe(true);
    });

    it('does not match an instance on an unsupported chain', () => {
      const service = makeServiceOn(
        'valory/connect:0.1.0',
        MiddlewareChainMap.MODE,
      );
      expect(matchesAgentConfig(service, multiChainConfig)).toBe(false);
    });

    it('does not match when the public id differs', () => {
      const service = makeServiceOn(
        'valory/trader_pearl:0.1.0',
        MiddlewareChainMap.POLYGON,
      );
      expect(matchesAgentConfig(service, multiChainConfig)).toBe(false);
    });
  });
});

describe('getServiceEvmChainId', () => {
  const singleChainConfig = {
    evmHomeChainId: EvmChainIdMap.Gnosis,
  } as unknown as AgentConfig;

  const multiChainConfig = {
    evmHomeChainId: EvmChainIdMap.Gnosis,
    supportedChains: [EvmChainIdMap.Polygon, EvmChainIdMap.Base],
  } as unknown as AgentConfig;

  it('uses the static config chain for single-chain agents', () => {
    const service = { home_chain: MiddlewareChainMap.BASE } as Service;
    expect(getServiceEvmChainId(service, singleChainConfig)).toBe(
      EvmChainIdMap.Gnosis,
    );
  });

  it('uses per-instance home_chain for multi-chain agents', () => {
    const service = { home_chain: MiddlewareChainMap.POLYGON } as Service;
    expect(getServiceEvmChainId(service, multiChainConfig)).toBe(
      EvmChainIdMap.Polygon,
    );
  });

  it('reads Ethereum for an instance there when the agent supports it', () => {
    const service = { home_chain: MiddlewareChainMap.ETHEREUM } as Service;
    const withEthereum = {
      ...multiChainConfig,
      supportedChains: [EvmChainIdMap.Polygon, EvmChainIdMap.Ethereum],
    } as AgentConfig;
    expect(getServiceEvmChainId(service, withEthereum)).toBe(
      EvmChainIdMap.Ethereum,
    );
  });

  it('falls back to the config chain when the service is missing', () => {
    expect(getServiceEvmChainId(undefined, multiChainConfig)).toBe(
      EvmChainIdMap.Gnosis,
    );
  });

  it('keeps the config chain for an instance on a chain the agent does not support', () => {
    const service = { home_chain: MiddlewareChainMap.ETHEREUM } as Service;
    expect(getServiceEvmChainId(service, multiChainConfig)).toBe(
      EvmChainIdMap.Gnosis,
    );
  });
});

describe('withServiceHomeChain', () => {
  const connect = {
    evmHomeChainId: EvmChainIdMap.Gnosis,
    servicePublicId: 'valory/connect:0.1.0',
    middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    supportedChains: [EvmChainIdMap.Celo, EvmChainIdMap.Gnosis],
  } as unknown as AgentConfig;

  beforeEach(() => {
    resetLoggedKeys();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it("moves a multi-chain agent's home to its instance's agent chain, unlogged", () => {
    expect(
      withServiceHomeChain(connect, MiddlewareChainMap.CELO),
    ).toMatchObject({
      evmHomeChainId: EvmChainIdMap.Celo,
      middlewareHomeChainId: MiddlewareChainMap.CELO,
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it('moves Connect to an Ethereum home when it supports Ethereum, unlogged', () => {
    const withEthereum = {
      ...connect,
      supportedChains: [EvmChainIdMap.Celo, EvmChainIdMap.Ethereum],
    } as AgentConfig;
    expect(
      withServiceHomeChain(withEthereum, MiddlewareChainMap.ETHEREUM),
    ).toMatchObject({
      evmHomeChainId: EvmChainIdMap.Ethereum,
      middlewareHomeChainId: MiddlewareChainMap.ETHEREUM,
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it('keeps the configured home, unlogged, for an instance without a home chain', () => {
    expect(withServiceHomeChain(connect, undefined)).toBe(connect);
    expect(console.error).not.toHaveBeenCalled();
  });

  it.each([
    MiddlewareChainMap.ETHEREUM,
    'unknown_chain',
    MiddlewareChainMap.BASE,
  ])(
    "keeps the configured home for %s, outside this fixture's supported chains, and logs it once",
    (homeChain) => {
      expect(withServiceHomeChain(connect, homeChain)).toBe(connect);
      expect(withServiceHomeChain(connect, homeChain)).toBe(connect);
      expect(console.error).toHaveBeenCalledTimes(1);
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining(`"${homeChain}"`),
      );
    },
  );

  it('leaves a single-chain agent as it is', () => {
    const trader = {
      evmHomeChainId: EvmChainIdMap.Gnosis,
      middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
    } as unknown as AgentConfig;
    expect(withServiceHomeChain(trader, MiddlewareChainMap.CELO)).toBe(trader);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('logs each unsupported chain of one agent', () => {
    withServiceHomeChain(connect, MiddlewareChainMap.BASE);
    withServiceHomeChain(connect, MiddlewareChainMap.ETHEREUM);
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it('logs the same unsupported chain once per agent', () => {
    const otherAgent = { ...connect, servicePublicId: 'other/agent:0.1.0' };
    withServiceHomeChain(connect, MiddlewareChainMap.BASE);
    withServiceHomeChain(otherAgent, MiddlewareChainMap.BASE);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
