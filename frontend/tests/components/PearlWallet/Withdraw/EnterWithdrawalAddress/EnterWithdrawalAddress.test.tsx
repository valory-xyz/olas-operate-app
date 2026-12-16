import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { EnterWithdrawalAddress } from '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/EnterWithdrawalAddress';
import { useWithdrawFunds } from '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/useWithdrawFunds';
import { PAGES } from '../../../../../constants/pages';
import { makeInsufficientGasError } from '../../../../helpers/factories';

jest.mock(
  '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/useWithdrawFunds',
  () => ({ useWithdrawFunds: jest.fn() }),
);

jest.mock(
  '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/ChainAndAmountOverview',
  () => ({
    ChainAndAmountOverview: () => <div data-testid="chain-amount-overview" />,
  }),
);

jest.mock(
  '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/EnterPasswordBeforeWithdrawal',
  () => ({
    EnterPasswordBeforeWithdrawal: ({
      onWithdrawalFunds,
    }: {
      onWithdrawalFunds: () => void;
    }) => (
      <button data-testid="confirm-withdraw" onClick={onWithdrawalFunds}>
        Confirm
      </button>
    ),
  }),
);

const mockGoto = jest.fn();
/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../../hooks', () => ({
  usePageState: () => ({ goto: mockGoto }),
  useInsufficientGasModal:
    require('../../../../../hooks/useInsufficientGasModal')
      .useInsufficientGasModal,
}));
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ error: jest.fn() }),
}));

jest.mock('../../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => ({ onReset: jest.fn() }),
}));

jest.mock('../../../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));

jest.mock('antd', () => {
  const antd = jest.requireActual('antd');
  return {
    ...antd,
    Modal: ({
      children,
      open,
      width,
      styles,
    }: {
      children: React.ReactNode;
      open: boolean;
      width?: number;
      styles?: {
        content?: React.CSSProperties;
        header?: React.CSSProperties;
      };
    }) =>
      open ? (
        <div
          data-testid="password-modal"
          data-width={width}
          data-header-margin-bottom={styles?.header?.marginBottom}
          style={styles?.content}
        >
          {children}
        </div>
      ) : null,
  };
});

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../../components/ui', () => {
  const {
    insufficientGasModalMock,
  } = require('../../../../helpers/insufficientGasModalMock');
  return {
    CardFlex: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
    ),
    cardStyles: {},
    InsufficientSignerGasModal: insufficientGasModalMock,
    WithdrawalFailed: jest.requireActual(
      '../../../../../components/ui/TransactionFailed',
    ).WithdrawalFailed,
  };
});
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../../components/custom-icons', () => ({
  LoadingOutlined: () => <span data-testid="loading-icon" />,
  SuccessOutlined: () => <span data-testid="success-icon" />,
  WarningOutlined: () => <span data-testid="warning-icon" />,
}));

jest.mock('ethers/lib/utils', () => ({
  ...jest.requireActual('ethers/lib/utils'),
  isAddress: () => true,
}));

const mockUseWithdrawFunds = useWithdrawFunds as jest.Mock;

const openPasswordModal = () => {
  const input = document.querySelector('input') as HTMLInputElement;
  fireEvent.change(input, {
    target: { value: '0x0000000000000000000000000000000000000001' },
  });
  const continueBtn = screen.getByRole('button', { name: 'Continue' });
  fireEvent.click(continueBtn);
};

describe('EnterWithdrawalAddress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: false,
      error: null,
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });
  });

  it('renders the InsufficientSignerGasModal on INSUFFICIENT_SIGNER_GAS with caseType="pearl-withdraw"', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: makeInsufficientGasError({ chain: 'optimism' }),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(screen.getByTestId('insufficient-gas-modal')).toBeInTheDocument();
    expect(screen.getByTestId('gas-modal-case')).toHaveTextContent(
      'pearl-withdraw',
    );
    expect(screen.getByTestId('gas-modal-chain')).toHaveTextContent('optimism');
    expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
  });

  it('falls back to the generic WithdrawalFailed for non-gas errors (regression guard)', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: new Error('Bad password'),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(
      screen.queryByTestId('insufficient-gas-modal'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('password-modal')).toBeInTheDocument();
    expect(screen.getByText('Withdrawal Failed')).toBeInTheDocument();
  });

  it('navigates to FundPearlWallet with the gas-error chain on CTA click', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: makeInsufficientGasError({
        chain: 'base',
        prefill_amount_wei: '2500000000000000',
      }),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();
    fireEvent.click(screen.getByTestId('gas-modal-fund'));

    expect(mockGoto).toHaveBeenCalledWith(PAGES.FundPearlWallet, {
      chain: 'base',
    });
  });

  it('closes the gas modal without navigating when dismissed', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: makeInsufficientGasError(),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();
    fireEvent.click(screen.getByTestId('gas-modal-close'));

    expect(
      screen.queryByTestId('insufficient-gas-modal'),
    ).not.toBeInTheDocument();
    expect(mockGoto).not.toHaveBeenCalled();
  });

  it('sets the in-progress title as a level-5 modal title (row 46m)', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: true,
      isError: false,
      isSuccess: false,
      error: null,
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(
      screen.getByRole('heading', {
        level: 5,
        name: 'Withdrawal in Progress',
      }),
    ).toBeInTheDocument();
  });

  it('sets the complete title as a level-5 modal title (row 46m)', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: true,
      error: null,
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(
      screen.getByRole('heading', { level: 5, name: 'Withdrawal Complete!' }),
    ).toBeInTheDocument();
  });

  it('sets the failed title as a level-5 modal title (row 46m)', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: new Error('Bad password'),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(
      screen.getByRole('heading', { level: 5, name: 'Withdrawal Failed' }),
    ).toBeInTheDocument();
  });

  it('rows 215c, 215f: label and helper caption in secondary text', () => {
    render(<EnterWithdrawalAddress onBack={jest.fn()} />);

    expect(screen.getByText(/^Withdrawal address/)).toHaveClass(
      'text-neutral-secondary',
    );
    expect(screen.getByText(/Ensure this is an EVM-compatible/)).toHaveClass(
      'text-neutral-secondary',
    );
  });

  it('row 215e: address input is the default size with no padding override', () => {
    render(<EnterWithdrawalAddress onBack={jest.fn()} />);

    const input = screen.getByPlaceholderText('0x...');
    expect(input).not.toHaveClass('ant-input-sm');
    expect(input.style.padding).toBe('');
  });

  it('rows 162a-162c: password step is 400 wide, 24 px padding, 24 px under the title', () => {
    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    const modal = screen.getByTestId('password-modal');
    expect(modal).toHaveAttribute('data-width', '400');
    expect(modal).toHaveStyle({ padding: '24px' });
    expect(modal).toHaveAttribute('data-header-margin-bottom', '24');
  });

  it.each([
    {
      state: 'in progress',
      status: { isLoading: true, isError: false, isSuccess: false },
      description: /It usually takes a few minutes/,
    },
    {
      state: 'complete',
      status: { isLoading: false, isError: false, isSuccess: true },
      description: 'Funds transferred to your external wallet.',
    },
    {
      state: 'failed',
      status: { isLoading: false, isError: true, isSuccess: false },
      description: /Something went wrong with your withdrawal/,
    },
  ])(
    'rows 163a, 163b: $state modal is 460 wide with a secondary description',
    ({ status, description }) => {
      mockUseWithdrawFunds.mockReturnValue({
        ...status,
        error: status.isError ? new Error('Bad password') : null,
        txnHashes: [],
        onAuthorizeWithdrawal: jest.fn(),
      });

      render(<EnterWithdrawalAddress onBack={jest.fn()} />);
      openPasswordModal();

      expect(screen.getByTestId('password-modal')).toHaveAttribute(
        'data-width',
        '460',
      );
      expect(screen.getByText(description)).toHaveClass(
        'ant-typography-secondary',
      );
    },
  );

  it('rows 164a, 165a: failed actions are middle size, 12 px apart', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: true,
      isSuccess: false,
      error: new Error('Bad password'),
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    const tryAgain = screen.getByRole('button', { name: 'Try Again' });
    expect(tryAgain).not.toHaveClass('ant-btn-lg');
    expect(
      screen.getByRole('button', { name: 'Contact Support' }),
    ).not.toHaveClass('ant-btn-lg');
    expect(tryAgain.parentElement).toHaveStyle({ gap: '12px' });
  });

  it('row 164a: Close on the complete state is middle size', () => {
    mockUseWithdrawFunds.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: true,
      error: null,
      txnHashes: [],
      onAuthorizeWithdrawal: jest.fn(),
    });

    render(<EnterWithdrawalAddress onBack={jest.fn()} />);
    openPasswordModal();

    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveClass(
      'ant-btn-lg',
    );
  });
});
