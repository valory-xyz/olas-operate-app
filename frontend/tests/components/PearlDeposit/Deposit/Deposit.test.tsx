import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';

import { EvmChainIdMap } from '../../../../constants/chains';
import { FundingRun } from '../../../../types/FundingRun';
import { makeFundingRun } from '../../../helpers/factories';

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => createElement('img', props),
}));

const mockUsePearlWallet = jest.fn();
const mockTokenBalancesToSentence = jest.fn((value?: unknown) => {
  void value;
  return '1 ETH and 2 USDC';
});

let mockActiveRun: FundingRun | null = null;
jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../../hooks/useFundingRun', () => ({
  useFundingRun: () => ({ activeRun: mockActiveRun }),
}));

jest.mock('../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockUsePearlWallet(),
}));

jest.mock('../../../../utils', () => ({
  tokenBalancesToSentence: (value: unknown) =>
    mockTokenBalancesToSentence(value),
}));

const tokenInputHandlers: Record<string, (value: number | null) => void> = {};

jest.mock('../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../helpers/alertMock').alertMock,
  BackButton: ({ onPrev }: { onPrev: () => void }) =>
    createElement('button', { onClick: onPrev }, 'Back'),
  CardFlex: ({ children }: { children: React.ReactNode }) =>
    createElement('div', null, children),
  cardStyles: {},
  SelectChevron: () =>
    createElement('span', { 'data-testid': 'select-chevron' }),
  TokenAmountInput: ({
    tokenSymbol,
    value,
    totalAmount,
    onChange,
  }: {
    tokenSymbol: string;
    value: number;
    totalAmount: number;
    onChange: (value: number | null) => void;
  }) => {
    tokenInputHandlers[tokenSymbol] = onChange;
    return createElement(
      'button',
      {
        type: 'button',
        onClick: () => onChange(null),
      },
      `${tokenSymbol}:${value}/${totalAmount}`,
    );
  },
  Tooltip: ({
    children,
    title,
    isSingleLine,
  }: {
    children: React.ReactNode;
    title: React.ReactNode;
    isSingleLine?: boolean;
  }) =>
    createElement(
      'div',
      null,
      children,
      title
        ? createElement(
            'span',
            {
              'data-testid': 'tooltip',
              'data-single-line': isSingleLine ? 'true' : undefined,
            },
            title,
          )
        : null,
    ),
  WalletTransferDirection: () =>
    createElement('div', { 'data-testid': 'wallet-direction' }),
}));

jest.mock('antd', () => ({
  Button: ({
    children,
    disabled,
    onClick,
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick?: () => void;
  }) =>
    createElement('button', { disabled, onClick, type: 'button' }, children),
  Flex: ({ children }: { children: React.ReactNode }) =>
    createElement('div', null, children),
  Select: ({
    children,
    value,
    onChange,
    suffixIcon,
  }: {
    children: React.ReactNode;
    value: number;
    onChange: (value: number) => void;
    suffixIcon?: React.ReactNode;
  }) =>
    createElement(
      'span',
      { 'data-testid': 'chain-select-root' },
      createElement(
        'select',
        {
          'data-testid': 'chain-select',
          value: value ?? '',
          onChange: (event: { target: { value: string } }) =>
            onChange(Number(event.target.value)),
        },
        children,
      ),
      suffixIcon,
    ),
  Typography: {
    Title: ({ children }: { children: React.ReactNode }) =>
      createElement('h1', null, children),
    Text: ({
      children,
      className,
    }: {
      children: React.ReactNode;
      className?: string;
    }) => createElement('span', { className }, children),
  },
}));

const SelectOption = ({
  value,
}: {
  value: number;
  children: React.ReactNode;
}) => createElement('option', { value }, String(value));

(
  jest.requireMock('antd') as {
    Select: { Option: typeof SelectOption };
  }
).Select.Option = SelectOption;

/* eslint-disable @typescript-eslint/no-var-requires */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  Deposit,
} = require('../../../../components/PearlDeposit/Deposit/Deposit');
/* eslint-enable @typescript-eslint/no-var-requires */

const mockOnBack = jest.fn();
const mockOnContinue = jest.fn();
const mockOnWalletChainChange = jest.fn();
const mockInitializeDepositAmounts = jest.fn();
const mockOnDepositAmountChange = jest.fn();

const setupWalletMock = (
  overrides: Partial<ReturnType<typeof mockUsePearlWallet>> = {},
) => {
  mockUsePearlWallet.mockReturnValue({
    onDepositAmountChange: mockOnDepositAmountChange,
    amountsToDeposit: {
      ETH: { amount: 6 },
      USDC: { amount: 0 },
    },
    availableAssets: [
      { symbol: 'ETH', amount: 5 },
      { symbol: 'USDC', amount: 10 },
    ],
    masterSafeAddress: '0xABcdEFABcdEFabcdEfAbCdefabcdeFABcDEFabCD',
    walletChainId: EvmChainIdMap.Base,
    initializeDepositAmounts: mockInitializeDepositAmounts,
    defaultRequirementDepositValues: { ETH: { amount: 1 } },
    chains: [{ chainId: EvmChainIdMap.Base, chainName: 'Base' }],
    onWalletChainChange: mockOnWalletChainChange,
    ...overrides,
  });
};

describe('Deposit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(tokenInputHandlers).forEach(
      (key) => delete tokenInputHandlers[key],
    );
    mockActiveRun = null;
    setupWalletMock();
  });

  it('initializes deposit amounts on mount', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(mockInitializeDepositAmounts).toHaveBeenCalledTimes(1);
  });

  it('shows the low balance alert for the current chain', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByTestId('alert')).toHaveTextContent(
      'Low Pearl Wallet Balance on Base Chain',
    );
    expect(mockTokenBalancesToSentence).toHaveBeenCalledWith({
      ETH: { amount: 1 },
    });
  });

  it('gives the titled low balance alert the wide padding (row 44)', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });

  it('hides the low balance alert when no chain is selected', () => {
    setupWalletMock({
      walletChainId: null,
      defaultRequirementDepositValues: {},
    });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.queryByTestId('alert')).toBeNull();
  });

  it('updates the selected chain without navigation reset', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    fireEvent.change(screen.getByTestId('chain-select'), {
      target: { value: String(EvmChainIdMap.Base) },
    });

    expect(mockOnWalletChainChange).toHaveBeenCalledWith(EvmChainIdMap.Base, {
      canNavigateOnReset: false,
    });
  });

  it('shows the chevron as the arrow of the chain select (row 62c)', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(
      within(screen.getByTestId('chain-select-root')).getByTestId(
        'select-chevron',
      ),
    ).toBeInTheDocument();
  });

  it('normalizes empty token input values to zero', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    fireEvent.click(screen.getByText('ETH:6/5'));

    expect(mockOnDepositAmountChange).toHaveBeenCalledWith('ETH', {
      amount: 0,
    });
  });

  it('falls back to zero when an asset has no existing deposit amount', () => {
    setupWalletMock({
      amountsToDeposit: {
        ETH: { amount: 1 },
      },
    });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('USDC:0/10')).toBeInTheDocument();
  });

  it('disables continue when no deposit amount is selected', () => {
    setupWalletMock({
      amountsToDeposit: {
        ETH: { amount: 0 },
        USDC: { amount: 0 },
      },
    });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('Continue')).toBeDisabled();
  });

  it('disables continue when the Pearl Wallet is not ready', () => {
    setupWalletMock({ masterSafeAddress: null });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('Continue')).toBeDisabled();
  });

  it('gives the one-line setup tooltip the smaller radius (row 17d)', () => {
    setupWalletMock({ masterSafeAddress: null });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByTestId('tooltip')).toHaveTextContent(
      'Complete agent setup to enable',
    );
    expect(screen.getByTestId('tooltip')).toHaveAttribute(
      'data-single-line',
      'true',
    );
  });

  it('asks for the amounts to deposit', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(
      screen.getByText('Enter the token amounts you want to deposit.'),
    ).toBeInTheDocument();
  });

  it('sets the subtitle in secondary text (row 213a)', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(
      screen.getByText('Enter the token amounts you want to deposit.'),
    ).toHaveClass('text-neutral-secondary');
  });

  it('allows continue when the wallet already holds more than the entered amounts', () => {
    setupWalletMock({
      amountsToDeposit: { ETH: { amount: 5 }, USDC: { amount: 3 } },
    });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('Continue')).toBeEnabled();
  });

  it('disables continue while another funding run is in progress', () => {
    mockActiveRun = makeFundingRun({ mode: 'onboard', status: 'PROCESSING' });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('Continue')).toBeDisabled();
    expect(screen.getByTestId('tooltip')).toHaveTextContent(
      'Your agent setup funding is still in progress. Finish it first.',
    );
    expect(screen.getByTestId('tooltip')).not.toHaveAttribute(
      'data-single-line',
    );
  });

  it('does not block continue on a run that was only quoted', () => {
    mockActiveRun = makeFundingRun({ mode: 'onboard' });

    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    expect(screen.getByText('Continue')).toBeEnabled();
  });

  it('continues when deposit amounts are selected and the wallet exists', () => {
    render(
      createElement(Deposit, {
        onBack: mockOnBack,
        onContinue: mockOnContinue,
      }),
    );

    fireEvent.click(screen.getByText('Continue'));

    expect(mockOnContinue).toHaveBeenCalledTimes(1);
  });
});
