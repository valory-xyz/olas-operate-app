import { fireEvent, render, screen } from '@testing-library/react';

import { BalancesAndAssets as AgentWalletScreen } from '../../../components/AgentWallet/BalancesAndAssets/BalancesAndAssets';
import { BalancesAndAssets as PearlWalletScreen } from '../../../components/PearlWallet/Withdraw/BalancesAndAssets/BalancesAndAssets';
import { BalanceStatus } from '../../../hooks/useBalanceStatus';
import { makeBalanceStatus } from '../../helpers/factories';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../config/providers', () => ({ providers: [] }));

let mockBalanceStatus: BalanceStatus;
const mockWallet = () => ({
  isLoading: false,
  balanceStatus: mockBalanceStatus,
  availableAssets: [
    { symbol: 'XDAI', amount: mockBalanceStatus.readAt ? 12 : 0 },
    { symbol: 'OLAS', amount: mockBalanceStatus.readAt ? 40 : 0 },
  ],
  stakedAssets: [
    {
      agentName: 'Trader',
      agentImgSrc: null,
      symbol: 'OLAS',
      amount: mockBalanceStatus.readAt ? 100 : 0,
      configId: 'sc-1',
      chainId: 100,
    },
  ],
  chains: [],
  walletChainId: 100,
  masterSafeAddress: '0x1',
  onReset: () => {},
});
jest.mock('../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockWallet(),
}));
jest.mock('../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: () => mockWallet(),
}));
jest.mock('../../../hooks', () => ({
  useMasterWalletContext: () => ({ masterEoa: undefined }),
  usePageState: () => ({ goto: jest.fn() }),
  useService: () => ({}),
  useServices: () => ({ selectedAgentConfig: { evmHomeChainId: 100 } }),
}));
jest.mock('../../../components/ui/tooltips', () => ({
  ...jest.requireActual('../../../components/ui/tooltips/Tooltip'),
  InfoTooltip: () => null,
  WalletsTooltip: () => null,
}));
jest.mock('../../../components/PearlWallet/History', () => ({
  TransactionHistory: () => null,
}));
jest.mock('../../../components/AgentNft', () => ({ AgentNft: () => null }));
jest.mock(
  '../../../components/PearlWallet/Withdraw/BalancesAndAssets/LowPearlWalletBalanceAlert',
  () => ({ LowPearlWalletBalanceAlert: () => null }),
);
jest.mock(
  '../../../components/PearlWallet/Withdraw/BalancesAndAssets/useChainTabsMode',
  () => ({ useChainTabsMode: () => ({ mode: 'named' }) }),
);
jest.mock(
  '../../../components/AgentWallet/BalancesAndAssets/AgentTransactionHistory',
  () => ({ AgentTransactionHistory: () => null }),
);
jest.mock(
  '../../../components/AgentWallet/BalancesAndAssets/AgentWalletOperation',
  () => ({ AgentWalletOperation: () => null }),
);

const onWithdraw = jest.fn();
const SCREENS: [string, () => JSX.Element, string[]][] = [
  [
    'Pearl Wallet',
    () => <PearlWalletScreen onWithdraw={onWithdraw} onDeposit={jest.fn()} />,
    ['12.0000', '40.0000', '100'],
  ],
  [
    'Agent Wallet',
    () => (
      <AgentWalletScreen
        onPartialWithdraw={jest.fn()}
        onDecommissionConfirmed={jest.fn()}
        onFundAgent={jest.fn()}
      />
    ),
    ['12.0000', '40.0000'],
  ],
];

describe.each(SCREENS)('%s', (_, renderScreen, amounts) => {
  beforeEach(() => jest.clearAllMocks());

  it('shows "Updating..." in every row, never 0, when the first read failed', () => {
    mockBalanceStatus = makeBalanceStatus({
      status: 'never_read',
      readAt: null,
    });
    render(renderScreen());
    expect(screen.getAllByText('Updating...')).toHaveLength(amounts.length);
    expect(screen.queryByText(/^0/)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load');
  });

  it('marks the last amounts as old when a later read failed', () => {
    mockBalanceStatus = makeBalanceStatus({ status: 'old' });
    render(renderScreen());
    amounts.forEach((amount) =>
      expect(screen.getByText(amount).parentElement).toHaveAttribute(
        'data-old',
        'true',
      ),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Jul 7, 2:02 PM');
  });
});

describe('Withdraw on the Pearl Wallet', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(['never_read', 'old', 'fresh'] as const)(
    'goes on only with current balances (%s)',
    (status) => {
      mockBalanceStatus = makeBalanceStatus({ status });
      render(
        <PearlWalletScreen onWithdraw={onWithdraw} onDeposit={jest.fn()} />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
      expect(onWithdraw).toHaveBeenCalledTimes(status === 'fresh' ? 1 : 0);
    },
  );
});
