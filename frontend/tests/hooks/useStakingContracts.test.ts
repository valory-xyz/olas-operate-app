import { renderHook } from '@testing-library/react';

import { StakingProgramConfig } from '../../config/stakingPrograms';
import { AgentMap, AgentType } from '../../constants/agent';
import {
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChainMap,
} from '../../constants/chains';
import {
  STAKING_PROGRAM_IDS,
  StakingProgramId,
} from '../../constants/stakingProgram';
import { useIsPolySafeService } from '../../hooks/useIsPolySafeService';
import { useServices } from '../../hooks/useServices';
import { useStakingContracts } from '../../hooks/useStakingContracts';
import { useStakingProgram } from '../../hooks/useStakingProgram';
import {
  makeChainConfig,
  makeService,
  makeStakingProgramConfig,
} from '../helpers/factories';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../config/providers', () => ({ providers: [] }));

jest.mock('../../hooks/useServices', () => ({
  useServices: jest.fn(),
}));

jest.mock('../../hooks/useStakingProgram', () => ({
  useStakingProgram: jest.fn(),
}));

jest.mock('../../hooks/useIsPolySafeService', () => ({
  useIsPolySafeService: jest.fn(),
}));

/**
 * Mock STAKING_PROGRAMS with four programs to test all filtering branches:
 * - PearlBetaMechMarketplace3: active, supports PredictTrader
 * - PearlBeta5: deprecated, supports PredictTrader
 * - PearlBetaMechMarketplace4: active, supports PredictTrader
 * - ModiusAlpha: active, supports Modius only (NOT PredictTrader)
 */
const MARKETPLACE_3 = STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3;
const DEPRECATED_BETA_5 = STAKING_PROGRAM_IDS.PearlBeta5;
const MARKETPLACE_4 = STAKING_PROGRAM_IDS.PearlBetaMechMarketplace4;
const MODIUS_ALPHA = STAKING_PROGRAM_IDS.ModiusAlpha;
// Polygon: one contract pinned to the PolySafe proxy, one accepting a standard Safe.
const POLY_SAFE_PROGRAM = STAKING_PROGRAM_IDS.PolystratI;
const STANDARD_SAFE_PROGRAM = 'polystrat_standard_safe' as StakingProgramId;

const MOCK_STAKING_PROGRAMS: Record<
  EvmChainId,
  Record<string, StakingProgramConfig>
> = {
  [EvmChainIdMap.Gnosis]: {
    [MARKETPLACE_3]: makeStakingProgramConfig({
      name: 'Pearl Beta Mech Marketplace III',
      agentsSupported: [AgentMap.PredictTrader],
    }),
    [DEPRECATED_BETA_5]: makeStakingProgramConfig({
      name: 'Pearl Beta 5',
      deprecated: true,
      agentsSupported: [AgentMap.PredictTrader],
    }),
    [MARKETPLACE_4]: makeStakingProgramConfig({
      name: 'Pearl Beta Mech Marketplace IV',
      agentsSupported: [AgentMap.PredictTrader],
    }),
    [MODIUS_ALPHA]: makeStakingProgramConfig({
      name: 'Modius Alpha',
      agentsSupported: [AgentMap.Modius],
    }),
  },
  [EvmChainIdMap.Base]: {},
  [EvmChainIdMap.Mode]: {},
  [EvmChainIdMap.Optimism]: {},
  [EvmChainIdMap.Ethereum]: {},
  [EvmChainIdMap.Arbitrum]: {},
  [EvmChainIdMap.Celo]: {},
  [EvmChainIdMap.Robinhood]: {
    [STAKING_PROGRAM_IDS.ConnectRobinhoodI]: makeStakingProgramConfig({
      chainId: EvmChainIdMap.Robinhood,
      name: 'Connect I',
      agentsSupported: [AgentMap.Connect],
    }),
  },
  [EvmChainIdMap.Polygon]: {
    [POLY_SAFE_PROGRAM]: makeStakingProgramConfig({
      chainId: EvmChainIdMap.Polygon,
      name: 'Polystrat I',
      agentsSupported: [AgentMap.Polystrat],
      requiresPolySafe: true,
    }),
    [STANDARD_SAFE_PROGRAM]: makeStakingProgramConfig({
      chainId: EvmChainIdMap.Polygon,
      name: 'Polystrat Standard Safe',
      agentsSupported: [AgentMap.Polystrat],
    }),
  },
};

jest.mock('../../config/stakingPrograms', () => ({
  get STAKING_PROGRAMS() {
    return MOCK_STAKING_PROGRAMS;
  },
}));

const mockUseServices = useServices as jest.Mock;
const mockUseStakingProgram = useStakingProgram as jest.Mock;
const mockUseIsPolySafeService = useIsPolySafeService as jest.Mock;
const mockRefetchMultisigType = jest.fn();

const setupMocks = ({
  isActiveStakingProgramLoaded = true,
  activeStakingProgramId = MARKETPLACE_3 as StakingProgramId | null,
  serviceStakingProgramId = null as StakingProgramId | null,
  evmHomeChainId = EvmChainIdMap.Gnosis as EvmChainId,
  selectedAgentType = AgentMap.PredictTrader as AgentType,
  isPolySafeService = false,
  isMultisigTypeLoaded = true,
  isMultisigTypeError = false,
  agentConfig = {},
}: {
  isActiveStakingProgramLoaded?: boolean;
  activeStakingProgramId?: StakingProgramId | null;
  serviceStakingProgramId?: StakingProgramId | null;
  evmHomeChainId?: EvmChainId;
  selectedAgentType?: AgentType;
  isPolySafeService?: boolean;
  isMultisigTypeLoaded?: boolean;
  isMultisigTypeError?: boolean;
  agentConfig?: Record<string, unknown>;
} = {}) => {
  mockUseIsPolySafeService.mockReturnValue({
    isPolySafeService,
    isMultisigTypeLoaded,
    isMultisigTypeError,
    refetch: mockRefetchMultisigType,
  });
  mockUseServices.mockReturnValue({
    selectedAgentConfig: { evmHomeChainId, ...agentConfig },
    selectedAgentType,
    selectedService: serviceStakingProgramId
      ? makeService({
          chain_configs: makeChainConfig(MiddlewareChainMap.GNOSIS, {
            staking_program_id: serviceStakingProgramId,
          }),
        })
      : undefined,
  });
  mockUseStakingProgram.mockReturnValue({
    isActiveStakingProgramLoaded,
    activeStakingProgramId,
  });
};

describe('useStakingContracts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('currentStakingProgramId', () => {
    it('returns activeStakingProgramId when isActiveStakingProgramLoaded is true', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_3,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.currentStakingProgramId).toBe(MARKETPLACE_3);
    });

    it('returns null when isActiveStakingProgramLoaded is false', () => {
      setupMocks({
        isActiveStakingProgramLoaded: false,
        activeStakingProgramId: MARKETPLACE_3,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.currentStakingProgramId).toBeNull();
    });

    it('falls back to the service-stored program when active is unknown', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
        serviceStakingProgramId: MARKETPLACE_4,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.currentStakingProgramId).toBe(MARKETPLACE_4);
    });

    it('prefers the on-chain active program over the service-stored one', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_3,
        serviceStakingProgramId: MARKETPLACE_4,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.currentStakingProgramId).toBe(MARKETPLACE_3);
    });

    // Regression (OPE-1841): the agent-config default must never surface as
    // "current" — it marked a contract the user never joined as "Selected".
    it('returns null when neither active nor service-stored program is known', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
        serviceStakingProgramId: null,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.currentStakingProgramId).toBeNull();
    });
  });

  describe('orderedStakingProgramIds', () => {
    it('returns empty array when isActiveStakingProgramLoaded is false', () => {
      setupMocks({ isActiveStakingProgramLoaded: false });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toEqual([]);
    });

    it('filters out deprecated programs', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).not.toContain(
        DEPRECATED_BETA_5,
      );
    });

    it('filters out programs that do not support the selected agent type', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).not.toContain(
        MODIUS_ALPHA,
      );
    });

    it('includes non-deprecated programs that support the agent type', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toContain(MARKETPLACE_3);
      expect(result.current.orderedStakingProgramIds).toContain(MARKETPLACE_4);
    });

    it('places the active staking program first', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_4,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds[0]).toBe(MARKETPLACE_4);
      expect(result.current.orderedStakingProgramIds).toContain(MARKETPLACE_3);
    });

    it('does not duplicate the active program in the list', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_3,
      });

      const { result } = renderHook(() => useStakingContracts());
      const occurrences = result.current.orderedStakingProgramIds.filter(
        (id) => id === MARKETPLACE_3,
      );
      expect(occurrences).toHaveLength(1);
    });

    // Regression (OPE-1841): a user staked in a deprecated contract could
    // never see it in the list, so the list could never mark their actual
    // contract as selected.
    it('keeps a deprecated program in the list when it is the current one', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: DEPRECATED_BETA_5,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toEqual([
        DEPRECATED_BETA_5,
        MARKETPLACE_3,
        MARKETPLACE_4,
      ]);
    });

    it('filters out a deprecated program when it is not the current one', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_3,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).not.toContain(
        DEPRECATED_BETA_5,
      );
    });

    it('returns programs in correct order: active first then remaining', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_4,
      });

      const { result } = renderHook(() => useStakingContracts());
      // MARKETPLACE_4 is active (first), MARKETPLACE_3 is non-deprecated + supported (appended)
      // DEPRECATED_BETA_5 is deprecated (filtered), MODIUS_ALPHA is unsupported (filtered)
      expect(result.current.orderedStakingProgramIds).toEqual([
        MARKETPLACE_4,
        MARKETPLACE_3,
      ]);
    });

    it('includes active program even if it does not support the selected agent type', () => {
      // MODIUS_ALPHA does NOT support PredictTrader — but it IS the active program.
      // The implementation promotes active before the agent-support filter,
      // so the active program bypasses the agent-support check.
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MODIUS_ALPHA,
      });

      const { result } = renderHook(() => useStakingContracts());
      // MODIUS_ALPHA is active → promoted first despite not supporting the agent type
      expect(result.current.orderedStakingProgramIds).toContain(MODIUS_ALPHA);
      expect(result.current.orderedStakingProgramIds[0]).toBe(MODIUS_ALPHA);
      // MARKETPLACE_3 and MARKETPLACE_4 still included (non-deprecated, supported)
      expect(result.current.orderedStakingProgramIds).toEqual([
        MODIUS_ALPHA,
        MARKETPLACE_3,
        MARKETPLACE_4,
      ]);
    });

    it('places the service-stored program first when active is unknown', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
        serviceStakingProgramId: MARKETPLACE_4,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toEqual([
        MARKETPLACE_4,
        MARKETPLACE_3,
      ]);
    });

    it('returns all supported non-deprecated programs when no active program', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toEqual([
        MARKETPLACE_3,
        MARKETPLACE_4,
      ]);
    });

    it('returns empty when chain has no programs', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: null,
        evmHomeChainId: EvmChainIdMap.Base,
      });

      const { result } = renderHook(() => useStakingContracts());
      expect(result.current.orderedStakingProgramIds).toEqual([]);
    });

    // Regression: when `availableStakingProgramIds` was an unmemoized
    // `Object.keys(...).map(...)`, every render produced a fresh array ref,
    // which forced the downstream `useMemo` to recompute and return a new
    // `orderedStakingProgramIds` ref every render — defeating memoization for
    // every consumer. Consumers like `SelectActivityRewardsConfiguration`'s
    // stable-order effect then fired on every render and (combined with a
    // permissive guard) hit "Maximum update depth exceeded".
    it('returns the same orderedStakingProgramIds ref across renders when inputs are stable', () => {
      setupMocks({
        isActiveStakingProgramLoaded: true,
        activeStakingProgramId: MARKETPLACE_3,
      });

      const { result, rerender } = renderHook(() => useStakingContracts());
      const firstRef = result.current.orderedStakingProgramIds;

      rerender();
      expect(result.current.orderedStakingProgramIds).toBe(firstRef);

      rerender();
      expect(result.current.orderedStakingProgramIds).toBe(firstRef);
    });
  });
});

describe('useStakingContracts — multisig compatibility (OPE-1919)', () => {
  const setupPolygon = (overrides: Parameters<typeof setupMocks>[0] = {}) =>
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Polygon,
      selectedAgentType: AgentMap.Polystrat,
      activeStakingProgramId: null,
      ...overrides,
    });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows only PolySafe contracts to a PolySafe-deployed service', () => {
    setupPolygon({ isPolySafeService: true });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      POLY_SAFE_PROGRAM,
    ]);
  });

  it('shows only standard-Safe contracts to a standard-Safe service', () => {
    setupPolygon({ isPolySafeService: false });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      STANDARD_SAFE_PROGRAM,
    ]);
  });

  it('keeps the current program first even when it is incompatible', () => {
    setupPolygon({
      isPolySafeService: false,
      activeStakingProgramId: POLY_SAFE_PROGRAM,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      POLY_SAFE_PROGRAM,
      STANDARD_SAFE_PROGRAM,
    ]);
  });

  it('returns an empty list and isStakingContractsLoaded=false until the multisig type is known', () => {
    setupPolygon({ isMultisigTypeLoaded: false });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([]);
    expect(result.current.isStakingContractsLoaded).toBe(false);
  });

  it('reports isStakingContractsLoaded=false while the active program is loading', () => {
    setupPolygon({ isActiveStakingProgramLoaded: false });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.isStakingContractsLoaded).toBe(false);
  });

  it('reports isStakingContractsLoaded=true once both sources are loaded', () => {
    setupPolygon();

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.isStakingContractsLoaded).toBe(true);
  });

  it('is unaffected on chains without PolySafe contracts', () => {
    setupMocks({ activeStakingProgramId: null, isPolySafeService: false });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      MARKETPLACE_3,
      MARKETPLACE_4,
    ]);
  });
});

describe('useStakingContracts — multisig type verification failure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns an empty list and isStakingContractsError when the multisig type could not be verified', () => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Polygon,
      selectedAgentType: AgentMap.Polystrat,
      activeStakingProgramId: null,
      isMultisigTypeError: true,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([]);
    expect(result.current.isStakingContractsLoaded).toBe(true);
    expect(result.current.isStakingContractsError).toBe(true);
  });

  it('retryStakingContracts refetches the multisig type', () => {
    setupMocks({ isMultisigTypeError: true });

    const { result } = renderHook(() => useStakingContracts());
    result.current.retryStakingContracts();
    expect(mockRefetchMultisigType).toHaveBeenCalledTimes(1);
  });

  it('does not report an error while still loading', () => {
    setupMocks({ isMultisigTypeLoaded: false, isMultisigTypeError: true });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.isStakingContractsError).toBe(false);
  });
});

describe('useStakingContracts — the Unstaked option (optional staking)', () => {
  const CONNECT_CONFIG = {
    hasStaking: false,
    defaultStakingProgramId: 'no_staking',
    stakingChains: [EvmChainIdMap.Gnosis, EvmChainIdMap.Robinhood],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists Unstaked first for Connect on a chain where it can stake', () => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Robinhood,
      selectedAgentType: AgentMap.Connect,
      activeStakingProgramId: null,
      agentConfig: CONNECT_CONFIG,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      'no_staking',
      STAKING_PROGRAM_IDS.ConnectRobinhoodI,
    ]);
    // the contracts alone, for "no compatible contracts"
    expect(result.current.stakingContractIds).toEqual([
      STAKING_PROGRAM_IDS.ConnectRobinhoodI,
    ]);
  });

  it('keeps Unstaked first while the instance is staked', () => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Robinhood,
      selectedAgentType: AgentMap.Connect,
      activeStakingProgramId: STAKING_PROGRAM_IDS.ConnectRobinhoodI,
      agentConfig: CONNECT_CONFIG,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds[0]).toBe('no_staking');
  });

  it("takes the current program from the service, not the subgraph's cached contract", () => {
    // unstaked through Confirm Switch; the subgraph still names connect_i
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Gnosis,
      selectedAgentType: AgentMap.Connect,
      activeStakingProgramId: STAKING_PROGRAM_IDS.ConnectGnosisI,
      serviceStakingProgramId: 'no_staking',
      agentConfig: CONNECT_CONFIG,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.currentStakingProgramId).toBe('no_staking');
  });

  it.each([
    ['the contracts load', { isActiveStakingProgramLoaded: false }],
    ['the multisig type cannot be read', { isMultisigTypeError: true }],
  ])('lists no lone Unstaked option while %s', (_, state) => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Gnosis,
      selectedAgentType: AgentMap.Connect,
      activeStakingProgramId: null,
      agentConfig: CONNECT_CONFIG,
      ...state,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([]);
  });

  it('offers no Unstaked option on Polygon', () => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Polygon,
      selectedAgentType: AgentMap.Connect,
      activeStakingProgramId: null,
      agentConfig: CONNECT_CONFIG,
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).not.toContain('no_staking');
  });

  it('never offers Unstaked to an agent whose staking is not optional', () => {
    setupMocks({
      activeStakingProgramId: null,
      agentConfig: { hasStaking: true, defaultStakingProgramId: MARKETPLACE_3 },
    });

    const { result } = renderHook(() => useStakingContracts());
    expect(result.current.orderedStakingProgramIds).toEqual([
      MARKETPLACE_3,
      MARKETPLACE_4,
    ]);
  });
});
