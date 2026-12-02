import { render } from '@testing-library/react';
import { createElement, ReactNode } from 'react';

import { OnRampMethodCard } from '../../../../../components/SetupPage/FundYourAgent/components/OnRampMethodCard';
import { EvmChainIdMap } from '../../../../../constants/chains';

jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../config/providers', () => ({ providers: [] }));

// IS_TRANSAK_UNAVAILABLE is true in production; the network config is set
// either way, but the card is tested as it renders once Transak is back.
jest.mock('../../../../../constants/onramp', () => ({
  ...jest.requireActual('../../../../../constants/onramp'),
  IS_TRANSAK_UNAVAILABLE: false,
}));

const mockUpdateNetworkConfig = jest.fn();
const mockUseServices = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useGetBridgeRequirementsParams: () => jest.fn(),
  useOnRampContext: () => ({ updateNetworkConfig: mockUpdateNetworkConfig }),
  useServices: () => mockUseServices(),
  useSetup: () => ({ goto: jest.fn() }),
  useTotalFiatFromNativeToken: () => ({ isLoading: true, data: undefined }),
  useTotalNativeTokenRequired: () => ({
    isLoading: true,
    hasError: false,
    totalNativeToken: undefined,
  }),
}));

jest.mock('../../../../../components/ui', () => ({
  Alert: () => null,
  CardFlex: ({ children }: { children: ReactNode }) =>
    createElement('div', null, children),
  CardTitle: ({ children }: { children: ReactNode }) =>
    createElement('div', null, children),
  TokenRequirements: () => null,
}));

describe('OnRampMethodCard', () => {
  beforeEach(() => jest.clearAllMocks());

  it("names the onboarding on-ramp network as Transak does, not by Pearl's chain name", () => {
    mockUseServices.mockReturnValue({
      selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Arbitrum },
    });

    render(createElement(OnRampMethodCard));

    expect(mockUpdateNetworkConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        networkId: EvmChainIdMap.Arbitrum,
        networkName: 'arbitrum',
        selectedChainId: EvmChainIdMap.Arbitrum,
      }),
    );
  });
});
