import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { useAgentWallet } from '../../../../components/AgentWallet/AgentWalletProvider';
import { PartialWithdrawScreen } from '../../../../components/AgentWallet/PartialWithdraw/PartialWithdrawScreen';
import { useSafeWithdrawableBalance } from '../../../../components/AgentWallet/PartialWithdraw/useSafeWithdrawableBalance';
import { STEPS } from '../../../../components/AgentWallet/types';
import { TransferDirectionRow } from '../../../../components/ui/WalletTransferDirection';
import { GNOSIS_TOKEN_CONFIG, TokenSymbolMap } from '../../../../config/tokens';
import { AddressZero } from '../../../../constants/address';
import { MiddlewareChainMap } from '../../../../constants/chains';
import { COLOR } from '../../../../constants/colors';
import { PAGES } from '../../../../constants/pages';
import {
  AutoRunHoldProvider,
  useAutoRunHold,
} from '../../../../context/AutoRunHoldProvider';
import { useAvailableAgentAssets, useServices } from '../../../../hooks';
import { ServicesService } from '../../../../service/Services';
import { TransferOutcome } from '../../../../types/Transfer';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  makeInsufficientGasError,
  makeTransferResult,
} from '../../../helpers/factories';
import { mockUpdateBalances } from '../../../helpers/moneyActionMocks';
import { createQueryClientWrapper } from '../../../helpers/queryClient';

const mockGoto = jest.fn();

jest.mock(
  '../../../../components/AgentWallet/PartialWithdraw/useSafeWithdrawableBalance',
  () => ({ useSafeWithdrawableBalance: jest.fn() }),
);
jest.mock('../../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: jest.fn(),
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../hooks/useBalanceContext', () =>
  require('../../../helpers/moneyActionMocks').balanceContextMock(),
);
jest.mock('../../../../hooks/useBalanceAndRefillRequirementsContext', () =>
  require('../../../helpers/moneyActionMocks').requirementsContextMock(),
);
jest.mock('../../../../hooks', () => ({
  ...require('../../../helpers/moneyActionMocks').realMoneyHooks(),
  useServices: jest.fn(),
  usePageState: () => ({ goto: mockGoto }),
  useAvailableAgentAssets: jest.fn(),
}));
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../../../service/Services', () => ({
  ServicesService: { withdrawSafe: jest.fn() },
}));

jest.mock('../../../../components/custom-icons', () => ({
  LoadingOutlined: () => <span data-testid="loading-icon" />,
  SuccessOutlined: () => <span data-testid="success-icon" />,
  WarningOutlined: () => <span data-testid="warning-icon" />,
}));

const mockWithdrawSafe = ServicesService.withdrawSafe as jest.Mock;
const mockUseSafeWithdrawableBalance = useSafeWithdrawableBalance as jest.Mock;
const mockUseAgentWallet = useAgentWallet as jest.Mock;
const mockUseServices = useServices as jest.Mock;
const mockUseAvailableAgentAssets = useAvailableAgentAssets as jest.Mock;

const setFundInitialValues = jest.fn();
const updateStep = jest.fn();
const setFundEntrySource = jest.fn();
const onBack = jest.fn();

let isAutoRunHeld: () => boolean;
const HoldProbe = () => {
  isAutoRunHeld = useAutoRunHold().isHeld;
  return null;
};

const WXDAI_ADDRESS = GNOSIS_TOKEN_CONFIG[TokenSymbolMap.WXDAI]!
  .address as string;

const gnosisResponse = {
  [MiddlewareChainMap.GNOSIS]: {
    withdrawable_amounts: {
      '0x0000000000000000000000000000000000000000': '40000000000000000000', // 40 XDAI (fully withdrawable — Safe doesn't pay its own gas)
      [WXDAI_ADDRESS]: '40000000000000000000',
    },
  },
};

// Mirrors useAvailableAgentAssets output: native tokens have `address:
// undefined`, ERC20s (including OLAS) carry their contract address from
// TOKEN_CONFIG. The form's "is native" check is `!asset.address`.
const defaultAvailableAssets = [
  {
    symbol: 'OLAS',
    address: '0xcE11e14225575945b8E6Dc0D4F2dD4C570f79d9f',
    amount: 0,
  },
  { symbol: 'XDAI', amount: 39.69 }, // native (no address)
  {
    symbol: 'WXDAI',
    address: WXDAI_ADDRESS,
    amount: 40,
  },
];

const renderScreen = () =>
  render(<PartialWithdrawScreen onBack={onBack} />, {
    wrapper: createQueryClientWrapper(),
  });

const setUpHookMocks = (
  overrides: {
    isBalanceLoading?: boolean;
    isBalanceError?: boolean;
  } = {},
) => {
  mockUseSafeWithdrawableBalance.mockReturnValue({
    data: overrides.isBalanceError ? undefined : gnosisResponse,
    isLoading: overrides.isBalanceLoading ?? false,
    isError: overrides.isBalanceError ?? false,
    refetch: jest.fn(),
  });
};

describe('PartialWithdrawScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAgentWallet.mockReturnValue({
      setFundInitialValues,
      setFundEntrySource,
      updateStep,
    });
    mockUseServices.mockReturnValue({
      selectedService: { service_config_id: DEFAULT_SERVICE_CONFIG_ID },
      selectedAgentConfig: {
        evmHomeChainId: 100,
        middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
      },
    });
    mockUseAvailableAgentAssets.mockReturnValue({
      availableAssets: defaultAvailableAssets,
      isLoading: false,
    });
    setUpHookMocks();
  });

  it('shows a Skeleton while the withdrawable balance is loading', () => {
    setUpHookMocks({ isBalanceLoading: true });
    const { container } = renderScreen();
    // Antd Skeleton renders elements with ant-skeleton class.
    expect(container.querySelector('.ant-skeleton')).toBeInTheDocument();
  });

  it('renders the error state with Retry + Back when GET fails', () => {
    const refetch = jest.fn();
    mockUseSafeWithdrawableBalance.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });

    renderScreen();

    expect(
      screen.getByText(/Couldn't load withdrawable balance/i),
    ).toBeInTheDocument();
    const retryButton = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(retryButton);
    expect(refetch).toHaveBeenCalledTimes(1);
    // The page's back control is also named Back, so look beside Retry.
    fireEvent.click(
      within(retryButton.parentElement!).getByRole('button', { name: 'Back' }),
    );
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the error state with a 24 px triangle-alert and a secondary title (rows 216c, 216d)', () => {
    mockUseSafeWithdrawableBalance.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: jest.fn(),
    });

    renderScreen();

    const title = screen.getByText(/Couldn't load withdrawable balance/i);
    expect(title).toHaveClass('text-neutral-secondary');
    expect(screen.queryByTestId('warning-icon')).toBeNull();
    const icon = title.parentElement!.previousElementSibling!;
    expect(icon.tagName).toBe('svg');
    expect(icon).toHaveAttribute('width', '24');
    expect(icon).toHaveAttribute('color', COLOR.TEXT_NEUTRAL_PRIMARY);
  });

  it('sets the subtitle and the wallet names in secondary text (rows 216a, 216b)', () => {
    mockUseAgentWallet.mockReturnValue({
      agentName: 'Agent X',
      setFundInitialValues,
      setFundEntrySource,
      updateStep,
    });
    renderScreen();

    expect(screen.getByText(/Enter the token amounts/)).toHaveClass(
      'text-neutral-secondary',
    );
    ['Agent X', 'Pearl Wallet'].forEach((name) =>
      expect(screen.getByText(name)).toHaveClass(
        'font-weight-500',
        'text-neutral-secondary',
      ),
    );
  });

  it('sets the page title as a level-3 heading, 24 / 32 like other page titles (row 46q)', () => {
    renderScreen();

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'Withdraw from Agent Wallet',
      }),
    ).toBeInTheDocument();
  });

  it('draws the transfer strip on the library pattern (row 109b)', () => {
    renderScreen();

    const strip = screen
      .getByText('From')
      .closest(`.${TransferDirectionRow.styledComponentId}`);
    expect(strip).not.toBeNull();
    expect(getComputedStyle(strip!).backgroundImage).toContain(
      'transfer-direction-pattern.svg',
    );
  });

  it('renders one row per available asset in useAvailableAgentAssets order', () => {
    renderScreen();

    const tokenLabels = screen.getAllByText(/OLAS|XDAI|WXDAI/);
    // First three matches should be in availableAssets order.
    expect(tokenLabels[0]).toHaveTextContent('OLAS');
    expect(tokenLabels[1]).toHaveTextContent('XDAI');
    expect(tokenLabels[2]).toHaveTextContent('WXDAI');
  });

  it('does not render an info-icon tooltip on any row (backend no longer returns a gas reserve — Safes do not pay their own gas)', () => {
    const { container } = renderScreen();

    // Each TokenAmountInput renders one balance-row container.  Since the
    // gas_reserve field was dropped in olas-operate-middleware#449, the
    // FE no longer renders any conditional info icon — every row should
    // have only the wallet icon (1 svg).
    const balanceRows = container.querySelectorAll('.token-value-and-helper');
    expect(balanceRows.length).toBe(3);
    const iconCounts = Array.from(balanceRows).map(
      (row) => row.querySelectorAll('svg').length,
    );
    expect(iconCounts).toEqual([1, 1, 1]);
  });

  it('disables the Withdraw button when all amounts are zero', () => {
    renderScreen();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled();
  });

  const enterFiveXdai = () =>
    // XDAI is the second row, after OLAS.
    fireEvent.change(screen.getAllByRole('spinbutton')[1], {
      target: { value: '5' },
    });

  const pasteXdai = (text: string) =>
    fireEvent.paste(screen.getAllByRole('spinbutton')[1], {
      clipboardData: { getData: () => text },
    });

  it('blocks a pasted amount above the withdrawable balance until it fits', () => {
    renderScreen();
    fireEvent.change(screen.getAllByRole('spinbutton')[2], {
      target: { value: '1' },
    });

    pasteXdai('40.5');
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled();
    pasteXdai('40');
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeEnabled();
  });

  const withdraw = async (
    reply: Promise<ReturnType<typeof makeTransferResult>>,
  ) => {
    mockWithdrawSafe.mockReturnValue(reply);
    render(
      <AutoRunHoldProvider>
        <HoldProbe />
        <PartialWithdrawScreen onBack={onBack} />
      </AutoRunHoldProvider>,
      { wrapper: createQueryClientWrapper() },
    );
    enterFiveXdai();
    await act(async () => {
      const button = screen.getByRole('button', { name: 'Withdraw' });
      button.click();
      button.click();
    });
  };

  it('sends the non-zero amounts once on a double click and holds Auto-run meanwhile', async () => {
    await withdraw(new Promise(() => {}));

    expect(mockWithdrawSafe).toHaveBeenCalledTimes(1);
    expect(mockWithdrawSafe).toHaveBeenCalledWith({
      serviceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      amounts: { gnosis: { [AddressZero]: '5000000000000000000' } },
      requested: [
        { chain: 'gnosis', token: AddressZero, symbol: 'XDAI', amount: '5' },
      ],
    });
    expect(screen.getByText('Withdrawal in Progress')).toBeInTheDocument();
    expect(document.querySelector('.ant-modal-content')).toHaveStyle({
      padding: '48px 32px',
    });
    expect(screen.getByText('Withdraw').closest('button')).toBeDisabled();
    expect(isAutoRunHeld()).toBe(true);
  });

  it.each<[TransferOutcome, string]>([
    ['sent', 'Withdrawal Complete!'],
    ['not_sent', 'Withdrawal Failed'],
    ['unknown', 'Couldn’t Confirm Withdrawal'],
  ])(
    'shows a %s result; closing it clears the amounts',
    async (outcome, title) => {
      await withdraw(Promise.resolve(makeTransferResult({ outcome })));
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(mockUpdateBalances).toHaveBeenCalledTimes(1);
      expect(isAutoRunHeld()).toBe(false);

      fireEvent.click(document.querySelector('.ant-modal-close')!);
      expect(screen.queryByText(title)).not.toBeInTheDocument();
      expect(screen.getAllByRole('spinbutton')[1]).toHaveValue('0');
    },
  );

  it('sends the same request again on Try Again', async () => {
    await withdraw(
      Promise.resolve(makeTransferResult({ outcome: 'not_sent' })),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    });
    expect(mockWithdrawSafe).toHaveBeenCalledTimes(2);
    expect(mockWithdrawSafe.mock.calls[1]).toEqual(
      mockWithdrawSafe.mock.calls[0],
    );
  });

  it('leads to the Pearl Wallet from an unconfirmed withdrawal', async () => {
    await withdraw(Promise.resolve(makeTransferResult({ outcome: 'unknown' })));
    fireEvent.click(screen.getByRole('button', { name: 'View Pearl Wallet' }));
    expect(mockGoto).toHaveBeenCalledWith(PAGES.PearlWallet);
  });

  it('prefills Fund Agent from the gas window', async () => {
    await withdraw(
      Promise.resolve(
        makeTransferResult({
          outcome: 'not_sent',
          ...makeInsufficientGasError(),
        }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fund Agent' }));
    expect(updateStep).toHaveBeenCalledWith(STEPS.FUND_AGENT);
    expect(setFundInitialValues).toHaveBeenCalledWith({
      [AddressZero]: '750000000000000000',
    });
    expect(setFundEntrySource).toHaveBeenCalledWith('gas-error');
  });
});
