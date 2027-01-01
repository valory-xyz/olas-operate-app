import { render, screen } from '@testing-library/react';
import React from 'react';

import { LowPearlWalletBalanceAlert } from '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/LowPearlWalletBalanceAlert';
import { EvmChainIdMap } from '../../../../../constants/chains';
import {
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
} from '../../../../helpers/factories';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../../../../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../config/providers', () => ({ providers: [] }));

jest.mock('../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../helpers/alertMock').alertMock,
}));

jest.mock('antd', () => ({
  Flex: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Typography: {
    Text: ({ children }: { children: React.ReactNode }) => (
      <span>{children}</span>
    ),
  },
}));

const mockUsePearlWallet = jest.fn();
jest.mock('../../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockUsePearlWallet(),
}));

const mockUseBalanceAndRefillRequirementsContext = jest.fn();
const mockUseMasterWalletContext = jest.fn();
const mockGetChainBalanceState = jest.fn();
const mockUseFundingEligibleServices = jest.fn();
jest.mock('../../../../../hooks', () => ({
  useBalanceAndRefillRequirementsContext: () =>
    mockUseBalanceAndRefillRequirementsContext(),
  useBalanceContext: () => ({ getChainBalanceState: mockGetChainBalanceState }),
  useFundingEligibleServices: () => mockUseFundingEligibleServices(),
  useMasterWalletContext: () => mockUseMasterWalletContext(),
}));

const mockGetInitialDepositForMasterSafe = jest.fn();
jest.mock('../../../../../components/PearlWallet/utils', () => ({
  getInitialDepositForMasterSafe: (...args: unknown[]) =>
    mockGetInitialDepositForMasterSafe(...args),
}));

const mockTokenBalancesToSentence = jest.fn();
jest.mock('../../../../../utils', () => ({
  tokenBalancesToSentence: (v: unknown) => mockTokenBalancesToSentence(v),
}));

const GNOSIS_CHAIN = {
  chainId: EvmChainIdMap.Gnosis,
  chainName: 'Gnosis',
};

describe('LowPearlWalletBalanceAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetChainBalanceState.mockReturnValue({ status: 'fresh' });
    mockUsePearlWallet.mockReturnValue({ chains: [GNOSIS_CHAIN] });
    mockUseBalanceAndRefillRequirementsContext.mockReturnValue({
      isPearlWalletRefillRequired: true,
      getRefillRequirementsOf: jest.fn(),
    });
    mockUseMasterWalletContext.mockReturnValue({
      getMasterSafeOf: () => ({ address: DEFAULT_SAFE_ADDRESS }),
    });
    mockUseFundingEligibleServices.mockReturnValue({
      getFundingEligibleServiceConfigIdsOf: () => [DEFAULT_SERVICE_CONFIG_ID],
    });
    mockGetInitialDepositForMasterSafe.mockReturnValue({ XDAI: { amount: 1 } });
    mockTokenBalancesToSentence.mockReturnValue('1 XDAI');
  });

  it('renders nothing when isPearlWalletRefillRequired is false', () => {
    mockUseBalanceAndRefillRequirementsContext.mockReturnValue({
      isPearlWalletRefillRequired: false,
      getRefillRequirementsOf: jest.fn(),
    });

    const { container } = render(<LowPearlWalletBalanceAlert />);
    expect(container.firstChild).toBeNull();
  });

  it('renders token amounts from eligible services only', () => {
    render(<LowPearlWalletBalanceAlert />);

    expect(screen.getByTestId('alert')).toBeInTheDocument();
    expect(screen.getByText('1 XDAI')).toBeInTheDocument();

    // Only the eligible service ID was passed to getInitialDepositForMasterSafe
    expect(mockGetInitialDepositForMasterSafe).toHaveBeenCalledWith(
      EvmChainIdMap.Gnosis,
      DEFAULT_SAFE_ADDRESS,
      [DEFAULT_SERVICE_CONFIG_ID],
      expect.any(Function),
    );
  });

  it('keeps the roomier padding of an alert with a title (row 44)', () => {
    render(<LowPearlWalletBalanceAlert />);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });

  it('sits 16 px below the header (row 191a)', () => {
    render(<LowPearlWalletBalanceAlert />);
    expect(screen.getByTestId('alert')).toHaveClass('mt-16');
  });

  it('skips rendering a chain row when no master safe exists for that chain', () => {
    mockUsePearlWallet.mockReturnValue({ chains: [GNOSIS_CHAIN] });
    mockUseMasterWalletContext.mockReturnValue({
      getMasterSafeOf: () => undefined,
    });

    render(<LowPearlWalletBalanceAlert />);

    // Alert still renders (isPearlWalletRefillRequired is true)
    expect(screen.getByTestId('alert')).toBeInTheDocument();
    // But no token sentence was computed — getInitialDepositForMasterSafe not called
    expect(mockGetInitialDepositForMasterSafe).not.toHaveBeenCalled();
    expect(mockTokenBalancesToSentence).not.toHaveBeenCalled();
  });

  it('is hidden for a chain that was never read', () => {
    mockGetChainBalanceState.mockReturnValue({ status: 'never_read' });
    const { container } = render(<LowPearlWalletBalanceAlert />);
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves out only the chain that was never read', () => {
    mockUsePearlWallet.mockReturnValue({
      chains: [
        GNOSIS_CHAIN,
        { chainId: EvmChainIdMap.Base, chainName: 'Base' },
      ],
    });
    mockGetChainBalanceState.mockImplementation((chainId) => ({
      status: chainId === EvmChainIdMap.Base ? 'never_read' : 'old',
    }));
    render(<LowPearlWalletBalanceAlert />);
    expect(screen.getByText('Gnosis')).toBeInTheDocument();
    expect(screen.queryByText('Base')).not.toBeInTheDocument();
  });
});
