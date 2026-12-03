import { act, renderHook } from '@testing-library/react';

import { AGENT_CONFIG } from '../../config/agents';
import { AgentMap } from '../../constants/agent';
import { EvmChainIdMap, MiddlewareChainMap } from '../../constants/chains';
import { SETUP_SCREEN } from '../../constants/setupScreen';
import { useCreateConnectService } from '../../hooks/useCreateConnectService';

// --- Connect template (mocked to avoid parseEther / real config) ------------
jest.mock('../../constants/serviceTemplates/service/connect', () => ({
  CONNECT_SERVICE_TEMPLATE: {
    name: 'Connect Agent',
    hash: 'connect-hash',
    home_chain: 'gnosis',
    configurations: {
      polygon: { nft: 'poly-nft', agent_id: 116, cost_of_bond: '0' },
      gnosis: { nft: 'gnosis-nft', agent_id: 116, cost_of_bond: '0' },
      // configured, as the real template is, so only the agent-chain guard refuses it
      ethereum: { nft: 'eth-nft', agent_id: 116, cost_of_bond: '0' },
    },
    env_variables: {
      STORE_PATH: { value: 'persistent_data/', provision_type: 'computed' },
      FUND_REQUIREMENTS: { value: 'all-chains', provision_type: 'fixed' },
    },
  },
  CONNECT_FUND_REQUIREMENTS: {
    polygon: {
      agent: { '0x0': { threshold: '1', topup: '5' } },
      safe: { '0x0': { threshold: '2', topup: '10' } },
    },
    gnosis: {
      agent: { '0x0': { threshold: '3', topup: '15' } },
      safe: { '0x0': { threshold: '4', topup: '20' } },
    },
  },
  // Mirrors the real helper: the value handed to a deployment names one chain.
  connectFundRequirementsFor: (chain: string) =>
    JSON.stringify({
      [chain]: {
        polygon: {
          agent: { '0x0': { threshold: '1', topup: '5' } },
          safe: { '0x0': { threshold: '2', topup: '10' } },
        },
        gnosis: {
          agent: { '0x0': { threshold: '3', topup: '15' } },
          safe: { '0x0': { threshold: '4', topup: '20' } },
        },
      }[chain],
    }),
}));

const { CONNECT_SERVICE_TEMPLATE, CONNECT_FUND_REQUIREMENTS } =
  jest.requireMock('../../constants/serviceTemplates/service/connect');
const GNOSIS_CONFIG = CONNECT_SERVICE_TEMPLATE.configurations.gnosis;

// --- @/utils (onDummyServiceCreation + chain/config helpers) -----------------
const mockOnDummyServiceCreation = jest.fn();
const mockMatchesAgentConfig = jest.fn();
// Whether Connect can stake on the chosen chain; the funding-route cases below
// stand for a chain where it cannot.
const mockHasUnstakedOption = jest.fn();
const MIDDLEWARE_BY_EVM: Record<number, string> = {
  [EvmChainIdMap.Polygon]: MiddlewareChainMap.POLYGON,
  [EvmChainIdMap.Gnosis]: MiddlewareChainMap.GNOSIS,
  [EvmChainIdMap.Ethereum]: MiddlewareChainMap.ETHEREUM,
};
const EVM_BY_MIDDLEWARE: Record<string, number> = {
  [MiddlewareChainMap.POLYGON]: EvmChainIdMap.Polygon,
  [MiddlewareChainMap.GNOSIS]: EvmChainIdMap.Gnosis,
  [MiddlewareChainMap.ETHEREUM]: EvmChainIdMap.Ethereum,
};

jest.mock('../../utils', () => {
  // The hook now reads `AgentMap`/`SETUP_SCREEN` (values) from `@/constants`,
  // so `constants/index` -> `providers` -> `config/chains` is loaded at
  // import time. `config/chains` calls `parseEther`/`parseUnits` at module
  // eval, so the mocked `@/utils` barrel must expose the real (dependency-free)
  // implementations from `utils/numberFormatters` or module init throws.
  const { parseEther, parseUnits } = jest.requireActual(
    '../../utils/numberFormatters',
  );
  return {
    parseEther,
    parseUnits,
    onDummyServiceCreation: (...args: unknown[]) =>
      mockOnDummyServiceCreation(...args),
    asMiddlewareChain: (chainId: number) => MIDDLEWARE_BY_EVM[chainId],
    asEvmChainId: (middlewareChain: string) =>
      EVM_BY_MIDDLEWARE[middlewareChain],
    matchesAgentConfig: (...args: unknown[]) => mockMatchesAgentConfig(...args),
    hasUnstakedOption: (...args: unknown[]) => mockHasUnstakedOption(...args),
  };
});

// AGENT_CONFIG is only read to hand the Connect config to the mocked
// `matchesAgentConfig` and `hasUnstakedOption`; one stable object per key, so a
// test can check which config they were handed.
jest.mock('../../config/agents', () => {
  const configs: Record<string, object> = {};
  return {
    AGENT_CONFIG: new Proxy(configs, {
      get: (target, key: string) => (target[key] ??= { servicePublicId: key }),
    }),
  };
});

// --- resolveFundingRoute ----------------------------------------------------
const mockResolveFundingRoute = jest.fn();
jest.mock('../../utils/fundingRoute', () => ({
  resolveFundingRoute: (...args: unknown[]) => mockResolveFundingRoute(...args),
}));

// --- collaborating hooks ----------------------------------------------------
const mockGotoSetup = jest.fn();
const mockRefetchServices = jest.fn();
const mockUpdateSelectedServiceConfigId = jest.fn();
const mockSetDefaultStakingProgramId = jest.fn();
const mockMarkServiceAsNotInitiallyFunded = jest.fn();

// Mutable list of services returned by the mocked `useServices`.
let mockServices: unknown[] = [];

jest.mock('../../hooks/useSetup', () => ({
  useSetup: () => ({ goto: mockGotoSetup }),
}));
jest.mock('../../hooks/useServices', () => ({
  useServices: () => ({
    services: mockServices,
    refetch: mockRefetchServices,
    updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
  }),
}));
jest.mock('../../hooks/useStakingProgram', () => ({
  useStakingProgram: () => ({
    setDefaultStakingProgramId: mockSetDefaultStakingProgramId,
  }),
}));
jest.mock('../../hooks/useIsInitiallyFunded', () => ({
  useIsInitiallyFunded: () => ({
    markServiceAsNotInitiallyFunded: mockMarkServiceAsNotInitiallyFunded,
  }),
}));

const NEW_SERVICE_CONFIG_ID = 'sc-new-connect';

describe('useCreateConnectService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockServices = [];
    mockOnDummyServiceCreation.mockResolvedValue({
      service_config_id: NEW_SERVICE_CONFIG_ID,
    });
    mockResolveFundingRoute.mockResolvedValue(SETUP_SCREEN.FundYourAgent);
    mockRefetchServices.mockResolvedValue(undefined);
    mockMatchesAgentConfig.mockReturnValue(true);
    mockHasUnstakedOption.mockReturnValue(false);
  });

  it('creates a single-chain no_staking Connect service on the chosen chain', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    expect(mockOnDummyServiceCreation).toHaveBeenCalledTimes(1);
    const [stakingProgramId, template] =
      mockOnDummyServiceCreation.mock.calls[0];
    expect(stakingProgramId).toBe('no_staking');
    // home_chain set to the chosen chain, configurations pruned to it only.
    expect(template.home_chain).toBe(MiddlewareChainMap.GNOSIS);
    expect(Object.keys(template.configurations)).toEqual([
      MiddlewareChainMap.GNOSIS,
    ]);
    expect(template.configurations[MiddlewareChainMap.GNOSIS]).toEqual(
      GNOSIS_CONFIG,
    );
  });

  it('narrows the FUND_REQUIREMENTS requirements to the chosen chain', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    const template = mockOnDummyServiceCreation.mock.calls[0][1];
    // Other chains must not survive: the agent package ships a default RPC for
    // every chain, so a stray entry means deficits reported off-chain.
    expect(JSON.parse(template.env_variables.FUND_REQUIREMENTS.value)).toEqual({
      [MiddlewareChainMap.GNOSIS]:
        CONNECT_FUND_REQUIREMENTS[MiddlewareChainMap.GNOSIS],
    });
    // Untouched env variables are carried over.
    expect(template.env_variables.STORE_PATH).toEqual(
      CONNECT_SERVICE_TEMPLATE.env_variables.STORE_PATH,
    );
  });

  it('refuses a chain Connect has no configuration for', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await expect(result.current(EvmChainIdMap.Mode)).rejects.toThrow(
      'No Connect configuration',
    );
    expect(mockOnDummyServiceCreation).not.toHaveBeenCalled();
  });

  it('creates Connect on Ethereum, its configuration alone', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Ethereum);
    });

    const template = mockOnDummyServiceCreation.mock.calls[0][1];
    expect(template.home_chain).toBe(MiddlewareChainMap.ETHEREUM);
    expect(Object.keys(template.configurations)).toEqual([
      MiddlewareChainMap.ETHEREUM,
    ]);
  });

  it('prunes configurations to the Polygon chain when Polygon is chosen', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Polygon);
    });

    const template = mockOnDummyServiceCreation.mock.calls[0][1];
    expect(template.home_chain).toBe(MiddlewareChainMap.POLYGON);
    expect(Object.keys(template.configurations)).toEqual([
      MiddlewareChainMap.POLYGON,
    ]);
  });

  it('selects the new service, marks it unfunded, sets no_staking default and routes to funding', async () => {
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    expect(mockMarkServiceAsNotInitiallyFunded).toHaveBeenCalledWith(
      NEW_SERVICE_CONFIG_ID,
    );
    expect(mockRefetchServices).toHaveBeenCalledTimes(1);
    expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith(
      NEW_SERVICE_CONFIG_ID,
    );
    expect(mockSetDefaultStakingProgramId).toHaveBeenCalledWith('no_staking');
    expect(mockResolveFundingRoute).toHaveBeenCalledWith(NEW_SERVICE_CONFIG_ID);
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
  });

  it('routes to the screen resolved by resolveFundingRoute (BalanceCheck)', async () => {
    mockResolveFundingRoute.mockResolvedValue(SETUP_SCREEN.BalanceCheck);
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.BalanceCheck);
  });

  it('falls back to FundYourAgent (no re-create) when resolveFundingRoute fails after a successful create', async () => {
    // The create succeeded; only the funding-route network call throws.
    mockResolveFundingRoute.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    // Service was created exactly once and the user still lands on funding —
    // the error must NOT propagate (which would tempt a duplicate create).
    expect(mockOnDummyServiceCreation).toHaveBeenCalledTimes(1);
    expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith(
      NEW_SERVICE_CONFIG_ID,
    );
    expect(mockGotoSetup).toHaveBeenCalledTimes(1);
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
  });

  it('does not create a second service when the chosen chain already has a Connect instance', async () => {
    const EXISTING_SERVICE_CONFIG_ID = 'sc-existing-gnosis-connect';
    mockServices = [
      {
        service_config_id: EXISTING_SERVICE_CONFIG_ID,
        home_chain: MiddlewareChainMap.GNOSIS,
      },
    ];
    const { result } = renderHook(() => useCreateConnectService());

    await act(async () => {
      await result.current(EvmChainIdMap.Gnosis);
    });

    // Occupancy guard: no new service is created for an already-occupied chain.
    expect(mockOnDummyServiceCreation).not.toHaveBeenCalled();
    // Instead the existing instance is selected and routed to funding.
    expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith(
      EXISTING_SERVICE_CONFIG_ID,
    );
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
  });

  describe('on a chain where Connect can stake', () => {
    beforeEach(() => mockHasUnstakedOption.mockReturnValue(true));

    it('creates the service unstaked, then opens the staking step instead of funding', async () => {
      const { result } = renderHook(() => useCreateConnectService());

      await act(async () => {
        await result.current(EvmChainIdMap.Gnosis);
      });

      expect(mockOnDummyServiceCreation.mock.calls[0][0]).toBe('no_staking');
      // decided on Connect's own config, not whichever agent is selected
      expect(mockHasUnstakedOption.mock.calls[0][0]).toBe(
        AGENT_CONFIG[AgentMap.Connect],
      );
      expect(mockHasUnstakedOption.mock.calls[0][1]).toBe(EvmChainIdMap.Gnosis);
      expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith(
        NEW_SERVICE_CONFIG_ID,
      );
      expect(mockSetDefaultStakingProgramId).toHaveBeenCalledWith('no_staking');
      expect(mockResolveFundingRoute).not.toHaveBeenCalled();
      expect(mockGotoSetup).toHaveBeenCalledTimes(1);
      expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.SelectStaking);
    });

    it('opens the staking step for an existing instance on that chain too', async () => {
      mockServices = [
        {
          service_config_id: 'sc-existing-gnosis-connect',
          home_chain: MiddlewareChainMap.GNOSIS,
        },
      ];
      const { result } = renderHook(() => useCreateConnectService());

      await act(async () => {
        await result.current(EvmChainIdMap.Gnosis);
      });

      expect(mockOnDummyServiceCreation).not.toHaveBeenCalled();
      expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.SelectStaking);
    });
  });
});
