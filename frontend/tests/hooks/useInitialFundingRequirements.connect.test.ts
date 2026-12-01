/**
 * Setup's minimum funding for Connect on the chains added for D45, read from
 * the real template, agent and chain config (D55).
 */
import { renderHook } from '@testing-library/react';

import { AgentMap } from '../../constants/agent';
import { EvmChainIdMap } from '../../constants/chains';
import { useInitialFundingRequirements } from '../../hooks/useInitialFundingRequirements';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../config/providers', () => ({ providers: [] }));

const mockGetMasterSafeOf = jest.fn();
jest.mock('../../hooks/useWallet', () => ({
  useMasterWalletContext: () => ({
    getMasterSafeOf: mockGetMasterSafeOf,
    isFetched: true,
  }),
}));

const requirementsOn = (
  chainId: (typeof EvmChainIdMap)[keyof typeof EvmChainIdMap],
) =>
  renderHook(() => useInitialFundingRequirements(AgentMap.Connect, chainId))
    .result.current[chainId];

describe('useInitialFundingRequirements for Connect on the new chains', () => {
  // Agent Safe + 2 × Agent Signer (+ Pearl Safe creation), plus the 2 wei of
  // protocol bonds, rounded up to 4 decimals as on today's chains.
  it.each([
    [EvmChainIdMap.Optimism, 'ETH', 0.0009],
    [EvmChainIdMap.Base, 'ETH', 0.0009],
    [EvmChainIdMap.Arbitrum, 'ETH', 0.0009],
    [EvmChainIdMap.Celo, 'CELO', 27],
  ])(
    'asks %s for the D45 native amount and 5 USDC when the Pearl Safe exists',
    (chainId, symbol, native) => {
      mockGetMasterSafeOf.mockReturnValue({ address: '0xSafe' });

      const requirements = requirementsOn(chainId);

      expect(requirements[symbol]).toBeCloseTo(native, 3);
      expect(requirements.USDC).toBe(5);
    },
  );

  it("adds Celo's Pearl Safe creation amount when there is no Pearl Safe", () => {
    mockGetMasterSafeOf.mockReturnValue(undefined);

    expect(requirementsOn(EvmChainIdMap.Celo).CELO).toBeCloseTo(28.5, 3);
  });
});
