import { renderHook } from '@testing-library/react';

import { EvmChainIdMap } from '../../constants';
import { StakingProgramId } from '../../constants/stakingProgram';
import { useActiveStakingProgramId } from '../../hooks/useActiveStakingProgramId';
import { useRewardsHistory } from '../../hooks/useRewardsHistory';
import { AgentConfig } from '../../types/Agent';
import {
  DEFAULT_EOA_ADDRESS,
  DEFAULT_STAKING_PROGRAM_ID,
} from '../helpers/factories';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../config/agents', () => ({ AGENT_CONFIG: {} }));
jest.mock('../../hooks/useRewardsHistory', () => ({
  useRewardsHistory: jest.fn(),
}));

const mockUseRewardsHistory = useRewardsHistory as jest.Mock;

// --- Helpers ---

const GNOSIS_CHAIN_ID = EvmChainIdMap.Gnosis;

const mockGetCurrentStakingProgramByServiceId = jest.fn();
const mockGetStakingProgramIdByAddress = jest.fn();

const makeMockServiceApi = () => ({
  getCurrentStakingProgramByServiceIdOrNull:
    mockGetCurrentStakingProgramByServiceId,
  getStakingProgramIdByAddress: mockGetStakingProgramIdByAddress,
});

const makeMockAgentConfig = (
  overrides: Partial<AgentConfig> = {},
): AgentConfig =>
  ({
    serviceApi: makeMockServiceApi(),
    evmHomeChainId: GNOSIS_CHAIN_ID,
    ...overrides,
  }) as unknown as AgentConfig;

const setupRewardsHistory = (
  overrides: Partial<ReturnType<typeof useRewardsHistory>> = {},
) => {
  mockUseRewardsHistory.mockReturnValue({
    recentStakingContractAddress: undefined,
    isFetched: false,
    isLoading: false,
    isError: false,
    ...overrides,
  });
};

// --- Tests ---

describe('useActiveStakingProgramId', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupRewardsHistory();
  });

  it('returns null when recentStakingContractAddress is undefined', () => {
    setupRewardsHistory({ recentStakingContractAddress: undefined });
    const agentConfig = makeMockAgentConfig();
    const { result } = renderHook(() => useActiveStakingProgramId(agentConfig));
    expect(result.current.data).toBeNull();
    expect(mockGetStakingProgramIdByAddress).not.toHaveBeenCalled();
  });

  it('calls getStakingProgramIdByAddress when address is present', () => {
    mockGetStakingProgramIdByAddress.mockReturnValue(
      DEFAULT_STAKING_PROGRAM_ID,
    );
    setupRewardsHistory({
      recentStakingContractAddress: DEFAULT_EOA_ADDRESS,
      isFetched: true,
    });
    const agentConfig = makeMockAgentConfig();
    const { result } = renderHook(() => useActiveStakingProgramId(agentConfig));
    expect(result.current.data).toBe(DEFAULT_STAKING_PROGRAM_ID);
    expect(mockGetStakingProgramIdByAddress).toHaveBeenCalledWith(
      GNOSIS_CHAIN_ID,
      DEFAULT_EOA_ADDRESS,
    );
  });

  it('returns null when getStakingProgramIdByAddress returns null', () => {
    mockGetStakingProgramIdByAddress.mockReturnValue(null);
    setupRewardsHistory({
      recentStakingContractAddress: DEFAULT_EOA_ADDRESS,
      isFetched: true,
    });
    const agentConfig = makeMockAgentConfig();
    const { result } = renderHook(() => useActiveStakingProgramId(agentConfig));
    expect(result.current.data).toBeNull();
  });

  it('passes through isFetched, isLoading, and isError from useRewardsHistory', () => {
    setupRewardsHistory({
      isFetched: true,
      isLoading: true,
      isError: true,
    });
    const agentConfig = makeMockAgentConfig();
    const { result } = renderHook(() => useActiveStakingProgramId(agentConfig));
    expect(result.current.isFetched).toBe(true);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isError).toBe(true);
  });

  it('uses evmHomeChainId from the provided agentConfig', () => {
    const baseChainId = EvmChainIdMap.Base;
    mockGetStakingProgramIdByAddress.mockReturnValue(
      'some_program' as StakingProgramId,
    );
    setupRewardsHistory({
      recentStakingContractAddress: DEFAULT_EOA_ADDRESS,
      isFetched: true,
    });
    const agentConfig = makeMockAgentConfig({
      evmHomeChainId: baseChainId,
    } as Partial<AgentConfig>);
    const { result } = renderHook(() => useActiveStakingProgramId(agentConfig));
    expect(mockGetStakingProgramIdByAddress).toHaveBeenCalledWith(
      baseChainId,
      DEFAULT_EOA_ADDRESS,
    );
    expect(result.current.data).toBe('some_program');
  });
});
