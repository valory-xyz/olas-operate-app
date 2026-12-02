import { render } from '@testing-library/react';
import { createElement, ReactNode } from 'react';

import { OnRampMethodCard } from '../../../../../components/SetupPage/FundYourAgent/components/OnRampMethodCard';
import { EvmChainIdMap } from '../../../../../constants/chains';

jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../config/providers', () => ({ providers: [] }));

// Rendered as it will be once Transak is back.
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

    expect(mockUpdateNetworkConfig).toHaveBeenCalledWith({
      networkId: EvmChainIdMap.Arbitrum,
      networkName: 'arbitrum',
      cryptoCurrencyCode: 'ETH',
      selectedChainId: EvmChainIdMap.Arbitrum,
    });
  });

  it("buys the on-ramp chain's native token for a chain without its own ramp: ETH on Base for Gnosis", () => {
    mockUseServices.mockReturnValue({
      selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Gnosis },
    });

    render(createElement(OnRampMethodCard));

    expect(mockUpdateNetworkConfig).toHaveBeenCalledWith({
      networkId: EvmChainIdMap.Base,
      networkName: 'base',
      cryptoCurrencyCode: 'ETH',
      selectedChainId: EvmChainIdMap.Gnosis,
    });
  });
});
