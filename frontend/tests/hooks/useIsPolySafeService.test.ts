import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { ethers } from 'ethers';
import { createElement, PropsWithChildren } from 'react';

import { StakingProgramConfig } from '../../config/stakingPrograms';
import { AgentMap } from '../../constants/agent';
import {
  AgentEvmChainId,
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
} from '../../constants/chains';
import {
  POLY_SAFE_PROXY_CODEHASH,
  STAKING_PROGRAM_IDS,
  StakingProgramId,
} from '../../constants/stakingProgram';
import {
  fetchIsPolySafeService,
  useIsPolySafeService,
} from '../../hooks/useIsPolySafeService';
import { useServices } from '../../hooks/useServices';
import { useStakingProgram } from '../../hooks/useStakingProgram';
import { Address } from '../../types/Address';
import {
  makeChainConfig,
  makeEmptyStakingPrograms,
  makeService,
  makeStakingProgramConfig,
} from '../helpers/factories';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../helpers/queryClient';

const mockGetCodePolygon = jest.fn();
const mockGetCodeGnosis = jest.fn();

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({
  PROVIDERS: {
    137: {
      provider: { getCode: (address: string) => mockGetCodePolygon(address) },
    },
    100: {
      provider: { getCode: (address: string) => mockGetCodeGnosis(address) },
    },
  },
}));
jest.mock('../../config/providers', () => ({ providers: [] }));

jest.mock('../../hooks/useServices', () => ({ useServices: jest.fn() }));
jest.mock('../../hooks/useStakingProgram', () => ({
  useStakingProgram: jest.fn(),
}));

const POLY_SAFE_PROGRAM = STAKING_PROGRAM_IDS.PolystratI;
const STANDARD_SAFE_PROGRAM = STAKING_PROGRAM_IDS.PolystratIV;

const MOCK_STAKING_PROGRAMS: Record<
  AgentEvmChainId,
  Record<string, StakingProgramConfig>
> = {
  ...makeEmptyStakingPrograms(),
  [EvmChainIdMap.Gnosis]: {
    [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3]: makeStakingProgramConfig(),
  },
  [EvmChainIdMap.Polygon]: {
    [POLY_SAFE_PROGRAM]: makeStakingProgramConfig({
      chainId: EvmChainIdMap.Polygon,
      agentsSupported: [AgentMap.Polystrat],
      requiresPolySafe: true,
    }),
    [STANDARD_SAFE_PROGRAM]: makeStakingProgramConfig({
      chainId: EvmChainIdMap.Polygon,
      agentsSupported: [AgentMap.Polystrat],
      requiresPolySafe: false,
    }),
  },
};

const mockIsRetiredStakingProgram = jest.fn();
jest.mock('../../config/stakingPrograms', () => ({
  get STAKING_PROGRAMS() {
    return MOCK_STAKING_PROGRAMS;
  },
}));
jest.mock('../../config/stakingPrograms/byChain', () => ({
  ...jest.requireActual('../../config/stakingPrograms/byChain'),
  isRetiredStakingProgram: (...args: unknown[]) =>
    mockIsRetiredStakingProgram(...args),
}));

/**
 * Runtime bytecode of a real PolySafe proxy on Polygon (multisig of Polystrat
 * service #37, staked in `polystrat_i`). keccak256 of it must equal
 * `POLY_SAFE_PROXY_CODEHASH`.
 */
const POLY_SAFE_PROXY_BYTECODE =
  '0x6080604052600080546001600160a01b0316813563530ca43760e11b1415602857808252602082f35b3682833781823684845af490503d82833e806041573d82fd5b503d81f3fea264697066735822122015938e3bf2c49f5df5c1b7f9569fa85cc5d6f3074bb258a2dc0c7e299bc9e33664736f6c63430008040033';
const STANDARD_SAFE_PROXY_BYTECODE = '0x608060405260006001';

const MULTISIG = '0xD8da8f33e151E9Fb2D2Ed02BC806c4fABe248dFc' as Address;

const mockUseServices = useServices as jest.Mock;
const mockUseStakingProgram = useStakingProgram as jest.Mock;

const setupMocks = ({
  evmHomeChainId = EvmChainIdMap.Polygon as EvmChainId,
  serviceHomeChain = MiddlewareChainMap.POLYGON as SupportedMiddlewareChain,
  hasService = true,
  hasMultisig = true,
  storedStakingProgramId = STANDARD_SAFE_PROGRAM,
  activeStakingProgramId = null as StakingProgramId | null,
  isActiveStakingProgramLoaded = true,
  isRetired = false,
  supportedChains,
}: {
  evmHomeChainId?: EvmChainId;
  supportedChains?: EvmChainId[];
  serviceHomeChain?: SupportedMiddlewareChain;
  hasService?: boolean;
  hasMultisig?: boolean;
  storedStakingProgramId?: StakingProgramId;
  activeStakingProgramId?: StakingProgramId | null;
  isActiveStakingProgramLoaded?: boolean;
  isRetired?: boolean;
} = {}) => {
  mockUseServices.mockReturnValue({
    selectedAgentConfig: { evmHomeChainId, supportedChains },
    selectedService: hasService
      ? makeService({
          home_chain: serviceHomeChain,
          chain_configs: makeChainConfig(serviceHomeChain, {
            multisig: hasMultisig ? MULTISIG : undefined,
            staking_program_id: storedStakingProgramId,
          }),
        })
      : undefined,
  });
  mockUseStakingProgram.mockReturnValue({
    activeStakingProgramId,
    isActiveStakingProgramLoaded,
    selectedStakingProgramId: activeStakingProgramId ?? storedStakingProgramId,
  });
  mockIsRetiredStakingProgram.mockReturnValue(isRetired);
};

const renderIsPolySafe = () =>
  renderHook(() => useIsPolySafeService(), {
    wrapper: createQueryClientWrapper(),
  });

const expectNoRpcCall = () => {
  expect(mockGetCodePolygon).not.toHaveBeenCalled();
  expect(mockGetCodeGnosis).not.toHaveBeenCalled();
};

describe('useIsPolySafeService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCodePolygon.mockResolvedValue(STANDARD_SAFE_PROXY_BYTECODE);
    mockGetCodeGnosis.mockResolvedValue(STANDARD_SAFE_PROXY_BYTECODE);
  });

  it('sanity: the fixture bytecode hashes to POLY_SAFE_PROXY_CODEHASH', () => {
    expect(ethers.utils.keccak256(POLY_SAFE_PROXY_BYTECODE)).toBe(
      POLY_SAFE_PROXY_CODEHASH,
    );
  });

  it('returns standard Safe without an RPC call on chains that have no PolySafe contracts', () => {
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Gnosis,
      serviceHomeChain: MiddlewareChainMap.GNOSIS,
    });

    const { result } = renderIsPolySafe();
    expect(result.current).toMatchObject({
      isPolySafeService: false,
      isMultisigTypeLoaded: true,
      isMultisigTypeError: false,
    });
    expectNoRpcCall();
  });

  it('returns PolySafe without an RPC call when the service is staked in a PolySafe program', () => {
    setupMocks({ activeStakingProgramId: POLY_SAFE_PROGRAM });

    const { result } = renderIsPolySafe();
    expect(result.current).toMatchObject({
      isPolySafeService: true,
      isMultisigTypeLoaded: true,
    });
    expectNoRpcCall();
  });

  it('returns standard Safe without an RPC call when the service is staked in a standard-Safe program', () => {
    setupMocks({ activeStakingProgramId: STANDARD_SAFE_PROGRAM });

    const { result } = renderIsPolySafe();
    expect(result.current).toMatchObject({
      isPolySafeService: false,
      isMultisigTypeLoaded: true,
    });
    expectNoRpcCall();
  });

  // Regression (review): a stored program is only the user's choice and may
  // predate a failed stake — it must never classify an undeployed service.
  it('ignores the service-stored program when the service is not deployed yet', () => {
    setupMocks({
      hasMultisig: false,
      storedStakingProgramId: POLY_SAFE_PROGRAM,
    });

    const { result } = renderIsPolySafe();
    expect(result.current).toMatchObject({
      isPolySafeService: false,
      isMultisigTypeLoaded: true,
    });
    expectNoRpcCall();
  });

  it('ignores the service-stored program and reads the bytecode when deployed but unstaked', async () => {
    setupMocks({ storedStakingProgramId: POLY_SAFE_PROGRAM });

    const { result } = renderIsPolySafe();
    await waitFor(() => expect(result.current.isMultisigTypeLoaded).toBe(true));
    expect(result.current.isPolySafeService).toBe(false);
    expect(mockGetCodePolygon).toHaveBeenCalledWith(MULTISIG);
  });

  it('returns standard Safe (loaded) when there is no service at all', () => {
    setupMocks({ hasService: false });

    const { result } = renderIsPolySafe();
    expect(result.current).toMatchObject({
      isPolySafeService: false,
      isMultisigTypeLoaded: true,
    });
    expectNoRpcCall();
  });

  it('stays unloaded until the active staking program is known', () => {
    setupMocks({ isActiveStakingProgramLoaded: false });

    const { result } = renderIsPolySafe();
    expect(result.current.isMultisigTypeLoaded).toBe(false);
    expectNoRpcCall();
  });

  it('detects a PolySafe multisig from its bytecode', async () => {
    mockGetCodePolygon.mockResolvedValue(POLY_SAFE_PROXY_BYTECODE);
    setupMocks();

    const { result } = renderIsPolySafe();
    expect(result.current.isMultisigTypeLoaded).toBe(false);

    await waitFor(() => expect(result.current.isMultisigTypeLoaded).toBe(true));
    expect(result.current.isPolySafeService).toBe(true);
    expect(result.current.isMultisigTypeError).toBe(false);
    expect(mockGetCodePolygon).toHaveBeenCalledWith(MULTISIG);
  });

  it('detects a standard Safe multisig from its bytecode', async () => {
    mockGetCodePolygon.mockResolvedValue(STANDARD_SAFE_PROXY_BYTECODE);
    setupMocks();

    const { result } = renderIsPolySafe();
    await waitFor(() => expect(result.current.isMultisigTypeLoaded).toBe(true));
    expect(result.current.isPolySafeService).toBe(false);
  });

  it('uses the provider of the service home chain, not the agent config chain', async () => {
    mockGetCodePolygon.mockResolvedValue(POLY_SAFE_PROXY_BYTECODE);
    // Multi-chain agent configured on Gnosis, instance living on Polygon.
    setupMocks({
      evmHomeChainId: EvmChainIdMap.Gnosis,
      supportedChains: [EvmChainIdMap.Gnosis, EvmChainIdMap.Polygon],
      serviceHomeChain: MiddlewareChainMap.POLYGON,
    });

    const { result } = renderIsPolySafe();
    await waitFor(() => expect(result.current.isMultisigTypeLoaded).toBe(true));
    expect(result.current.isPolySafeService).toBe(true);
    expect(mockGetCodePolygon).toHaveBeenCalledWith(MULTISIG);
    expect(mockGetCodeGnosis).not.toHaveBeenCalled();
  });

  it('reports an error instead of guessing when the RPC call fails, and can retry', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const rpcError = new Error('rpc down');
    mockGetCodePolygon.mockRejectedValue(rpcError);
    setupMocks();

    const { result } = renderIsPolySafe();
    // The query retries once (react-query's default 1s backoff) before
    // surfacing the error, so allow for that delay.
    await waitFor(
      () => expect(result.current.isMultisigTypeLoaded).toBe(true),
      { timeout: 4000 },
    );
    expect(result.current.isMultisigTypeError).toBe(true);
    expect(result.current.isPolySafeService).toBe(false);
    expect(mockGetCodePolygon).toHaveBeenCalledTimes(2);
    // Logged, so a disabled Start can be traced to the chain and multisig.
    expect(consoleError).toHaveBeenCalledWith(
      `Couldn't read the Safe type of multisig ${MULTISIG} on chain ${EvmChainIdMap.Polygon}:`,
      rpcError,
    );

    mockGetCodePolygon.mockResolvedValue(POLY_SAFE_PROXY_BYTECODE);
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.isMultisigTypeError).toBe(false));
    expect(result.current.isPolySafeService).toBe(true);
    expect(mockGetCodePolygon).toHaveBeenCalledTimes(3);
  });
  describe('retiredSafeState', () => {
    it.each([
      [true, POLY_SAFE_PROGRAM, 'withdrawalOnly'],
      [true, STANDARD_SAFE_PROGRAM, 'canSwitch'],
      [false, POLY_SAFE_PROGRAM, 'canSwitch'],
    ])(
      'retired=%s, staked on %s -> %s',
      (isRetired, activeStakingProgramId, expected) => {
        setupMocks({ isRetired, activeStakingProgramId });

        const { result } = renderIsPolySafe();
        expect(result.current.retiredSafeState).toBe(expected);
      },
    );

    it('is an error while the Safe type is unreadable', async () => {
      jest.spyOn(console, 'error').mockImplementation();
      mockGetCodePolygon.mockRejectedValue(new Error('rpc down'));
      setupMocks({ isRetired: true });

      const { result } = renderIsPolySafe();
      await waitFor(
        () => expect(result.current.isMultisigTypeError).toBe(true),
        { timeout: 4000 },
      );
      expect(result.current.isMultisigTypeError).toBe(true);
      expect(result.current.retiredSafeState).toBe('error');
    });

    it('stays an error, never "standard", while a Retry after a failure runs', async () => {
      jest.spyOn(console, 'error').mockImplementation();
      mockGetCodePolygon.mockRejectedValue(new Error('rpc down'));
      setupMocks({ isRetired: true });

      const { result } = renderIsPolySafe();
      await waitFor(
        () => expect(result.current.isMultisigTypeError).toBe(true),
        { timeout: 4000 },
      );
      mockGetCodePolygon.mockReturnValue(new Promise(() => {}));
      act(() => {
        void result.current.refetch();
      });

      await waitFor(() =>
        expect(result.current.isMultisigTypeFetching).toBe(true),
      );
      expect(result.current.retiredSafeState).toBe('error');
      expect(result.current.isMultisigTypeError).toBe(true);
    });

    it('is loading while the Safe type loads', () => {
      mockGetCodePolygon.mockReturnValue(new Promise(() => {}));
      setupMocks({ isRetired: true });

      const { result } = renderIsPolySafe();
      expect(result.current.isMultisigTypeLoaded).toBe(false);
      expect(result.current.retiredSafeState).toBe('loading');
    });

    it('is canSwitch on a live program while the Safe type loads', () => {
      mockGetCodePolygon.mockReturnValue(new Promise(() => {}));
      setupMocks({ isRetired: false });

      const { result } = renderIsPolySafe();
      expect(result.current.isMultisigTypeLoaded).toBe(false);
      expect(result.current.retiredSafeState).toBe('canSwitch');
    });

    it('is canSwitch on a live program when the Safe type is unreadable', async () => {
      jest.spyOn(console, 'error').mockImplementation();
      mockGetCodePolygon.mockRejectedValue(new Error('rpc down'));
      setupMocks({ isRetired: false });

      const { result } = renderIsPolySafe();
      await waitFor(
        () => expect(result.current.isMultisigTypeError).toBe(true),
        { timeout: 4000 },
      );
      expect(result.current.retiredSafeState).toBe('canSwitch');
    });

    it('reports the codehash read as fetching while it runs', () => {
      mockGetCodePolygon.mockReturnValue(new Promise(() => {}));
      setupMocks({ isRetired: true });

      const { result } = renderIsPolySafe();
      expect(result.current.isMultisigTypeFetching).toBe(true);
    });

    it.each([
      [POLY_SAFE_PROXY_BYTECODE, 'withdrawalOnly'],
      [STANDARD_SAFE_PROXY_BYTECODE, 'canSwitch'],
    ])(
      'reads the codehash of a retired, deployed but unstaked service (%#)',
      async (bytecode, expected) => {
        mockGetCodePolygon.mockResolvedValue(bytecode);
        setupMocks({ isRetired: true });

        const { result } = renderIsPolySafe();
        await waitFor(() =>
          expect(result.current.isMultisigTypeLoaded).toBe(true),
        );
        expect(result.current.retiredSafeState).toBe(expected);
      },
    );

    it.each([
      // Deployed but unstaked: no active program, so the stored id decides.
      [null, POLY_SAFE_PROGRAM, POLY_SAFE_PROGRAM],
      [STANDARD_SAFE_PROGRAM, POLY_SAFE_PROGRAM, STANDARD_SAFE_PROGRAM],
    ] as const)(
      'is on a retired program by the selected id (active %s, stored %s → %s)',
      (activeStakingProgramId, storedStakingProgramId, checkedId) => {
        setupMocks({ activeStakingProgramId, storedStakingProgramId });
        mockIsRetiredStakingProgram.mockImplementation(
          (chainId, programId) =>
            chainId === EvmChainIdMap.Polygon && programId === checkedId,
        );

        const { result } = renderIsPolySafe();
        expect(result.current.isOnRetiredProgram).toBe(true);
      },
    );

    it("checks on the agent config's chain, where the selected program lives", () => {
      // Multi-chain agents: the service home chain can differ from the agent's.
      setupMocks({
        evmHomeChainId: EvmChainIdMap.Gnosis,
        serviceHomeChain: MiddlewareChainMap.POLYGON,
        storedStakingProgramId: POLY_SAFE_PROGRAM,
      });

      renderIsPolySafe();
      expect(mockIsRetiredStakingProgram).toHaveBeenCalledWith(
        EvmChainIdMap.Gnosis,
        POLY_SAFE_PROGRAM,
      );
    });

    it('checks the selected program on the agent chain', () => {
      setupMocks({
        activeStakingProgramId: POLY_SAFE_PROGRAM,
        isRetired: true,
      });

      renderIsPolySafe();
      expect(mockIsRetiredStakingProgram).toHaveBeenCalledWith(
        EvmChainIdMap.Polygon,
        POLY_SAFE_PROGRAM,
      );
    });
  });

  describe('a service already started withdrawal-only', () => {
    // Once unstaked, the stored id is `no_staking` and the subgraph no longer
    // names the retired program.
    const setupWithdrawalOnly = (disableTrading: string) => {
      setupMocks({ storedStakingProgramId: 'no_staking' as StakingProgramId });
      mockUseServices.mockReturnValue({
        selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Polygon },
        selectedService: makeService({
          home_chain: MiddlewareChainMap.POLYGON,
          chain_configs: makeChainConfig(MiddlewareChainMap.POLYGON, {
            multisig: MULTISIG,
            staking_program_id: 'no_staking' as StakingProgramId,
          }),
          env_variables: {
            DISABLE_TRADING: {
              name: 'Disable trading',
              description: '',
              value: disableTrading,
              provision_type: 'user',
            },
          },
        }),
      });
    };

    it('is on a retired program and withdrawal-only, whatever the Safe type', () => {
      mockGetCodePolygon.mockReturnValue(new Promise(() => {}));
      setupWithdrawalOnly('true');

      const { result } = renderIsPolySafe();
      expect(result.current.isOnRetiredProgram).toBe(true);
      expect(result.current.retiredSafeState).toBe('withdrawalOnly');
    });

    it('is neither once trading is on again', () => {
      setupWithdrawalOnly('false');

      const { result } = renderIsPolySafe();
      expect(result.current.isOnRetiredProgram).toBe(false);
      expect(result.current.retiredSafeState).toBe('canSwitch');
    });
  });

  it('never reads the code of a service with no multisig, even on refetch', async () => {
    setupMocks({ hasMultisig: false });

    const { result } = renderIsPolySafe();
    await act(async () => {
      await result.current.refetch();
    });
    expect(mockGetCodePolygon).not.toHaveBeenCalled();
  });

  it('shares its codehash cache entry with fetchIsPolySafeService', async () => {
    mockGetCodePolygon.mockResolvedValue(POLY_SAFE_PROXY_BYTECODE);
    setupMocks();
    const queryClient = createTestQueryClient();

    const { result } = renderHook(() => useIsPolySafeService(), {
      wrapper: ({ children }: PropsWithChildren) =>
        createElement(QueryClientProvider, { client: queryClient }, children),
    });
    await waitFor(() => expect(result.current.isMultisigTypeLoaded).toBe(true));

    await expect(
      fetchIsPolySafeService(queryClient, EvmChainIdMap.Polygon, MULTISIG),
    ).resolves.toBe(true);
    expect(mockGetCodePolygon).toHaveBeenCalledTimes(1);
  });
});

describe('fetchIsPolySafeService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('answers standard Safe without an RPC call on chains with no PolySafe programs', async () => {
    await expect(
      fetchIsPolySafeService(
        createTestQueryClient(),
        EvmChainIdMap.Gnosis,
        MULTISIG,
      ),
    ).resolves.toBe(false);
    expectNoRpcCall();
  });

  it('answers standard Safe without an RPC call for a service with no multisig yet', async () => {
    await expect(
      fetchIsPolySafeService(createTestQueryClient(), EvmChainIdMap.Polygon),
    ).resolves.toBe(false);
    expectNoRpcCall();
  });

  it.each([
    [POLY_SAFE_PROXY_BYTECODE, true],
    [STANDARD_SAFE_PROXY_BYTECODE, false],
  ])('reads the codehash, once per multisig', async (bytecode, expected) => {
    mockGetCodePolygon.mockResolvedValue(bytecode);
    const queryClient = createTestQueryClient();

    for (let i = 0; i < 2; i += 1) {
      await expect(
        fetchIsPolySafeService(queryClient, EvmChainIdMap.Polygon, MULTISIG),
      ).resolves.toBe(expected);
    }
    expect(mockGetCodePolygon).toHaveBeenCalledTimes(1);
  });

  it('rejects when the codehash cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation();
    mockGetCodePolygon.mockRejectedValue(new Error('rpc down'));

    await expect(
      fetchIsPolySafeService(
        createTestQueryClient(),
        EvmChainIdMap.Polygon,
        MULTISIG,
      ),
    ).rejects.toThrow('rpc down');
  });
});
