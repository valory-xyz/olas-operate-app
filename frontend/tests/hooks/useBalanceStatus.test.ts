import { renderHook } from '@testing-library/react';

import { EvmChainIdMap } from '../../constants/chains';
import {
  useAgentWalletBalanceStatus,
  usePearlWalletBalanceStatus,
} from '../../hooks/useBalanceStatus';
import {
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
  SECOND_SAFE_ADDRESS,
} from '../helpers/factories';

jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

const mockGetChainBalanceState = jest.fn();
jest.mock('../../hooks/useBalanceContext', () => ({
  useBalanceContext: () => ({
    isLoading: false,
    getChainBalanceState: mockGetChainBalanceState,
  }),
}));
jest.mock('../../hooks/useWallet', () => ({
  useMasterWalletContext: () => ({
    getMasterSafeOf: () => ({ address: DEFAULT_SAFE_ADDRESS }),
  }),
}));
jest.mock('../../hooks/useServices', () => ({
  useServices: () => ({
    selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Base },
    selectedService: { service_config_id: DEFAULT_SERVICE_CONFIG_ID },
  }),
}));
jest.mock('../../hooks/useService', () => ({
  useService: () => ({
    getServiceSafeOf: () => ({ address: SECOND_SAFE_ADDRESS }),
  }),
}));

describe('balance status', () => {
  const state = { status: 'old', readAt: 1 };
  beforeEach(() => mockGetChainBalanceState.mockReturnValue(state));

  it("is the Pearl Wallet's on the given chain", () => {
    const { result } = renderHook(() =>
      usePearlWalletBalanceStatus(EvmChainIdMap.Gnosis),
    );
    expect(result.current).toEqual({
      ...state,
      chainName: 'Gnosis',
      isLoading: false,
    });
    expect(mockGetChainBalanceState).toHaveBeenCalledWith(
      EvmChainIdMap.Gnosis,
      DEFAULT_SAFE_ADDRESS,
    );
  });

  it("is the selected agent's on its own chain", () => {
    const { result } = renderHook(() => useAgentWalletBalanceStatus());
    expect(result.current).toEqual({
      ...state,
      chainName: 'Base',
      isLoading: false,
    });
    expect(mockGetChainBalanceState).toHaveBeenCalledWith(
      EvmChainIdMap.Base,
      SECOND_SAFE_ADDRESS,
    );
  });
});
