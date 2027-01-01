import { act, fireEvent, render, screen } from '@testing-library/react';

import { EnterWithdrawalAddress } from '../../../../../components/PearlWallet/Withdraw/EnterWithdrawalAddress/EnterWithdrawalAddress';
import { GNOSIS_TOKEN_CONFIG } from '../../../../../config/tokens';
import { AddressZero } from '../../../../../constants/address';
import { PAGES } from '../../../../../constants/pages';
import { BalanceStatus } from '../../../../../hooks/useBalanceStatus';
import { WalletService } from '../../../../../service/Wallet';
import { TransferOutcome } from '../../../../../types/Transfer';
import { PasswordAttemptsError } from '../../../../../utils/error';
import {
  makeBalanceStatus,
  makeInsufficientGasError,
  makeTransferResult,
  MOCK_TX_HASH_1,
} from '../../../../helpers/factories';
import { mockUpdateBalances } from '../../../../helpers/moneyActionMocks';
import { passwordLimiterOpen } from '../../../../helpers/passwordLimiterMock';
import { createQueryClientWrapper } from '../../../../helpers/queryClient';

const ADDRESS = '0x1111111111111111111111111111111111111111';
const OTHER_ADDRESS = '0x2222222222222222222222222222222222222222';

const PEARL_SAFE = '0x3333333333333333333333333333333333333333';
const AGENT_SAFE = '0x4444444444444444444444444444444444444444';

const mockGoto = jest.fn();
const mockOnReset = jest.fn();
const mockOnPasswordRefused = jest.fn();
const mockValidatePassword = jest.fn();
let mockBalanceStatus = makeBalanceStatus();
const mockReviewedTransfers = [
  {
    chain: 'gnosis',
    token: GNOSIS_TOKEN_CONFIG.OLAS!.address!,
    symbol: 'OLAS',
    amount: '1240.560000000000000001',
    baseUnits: '1240560000000000000001',
  },
  {
    chain: 'gnosis',
    token: AddressZero,
    symbol: 'XDAI',
    amount: '12',
    baseUnits: '12000000000000000000',
  },
];

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../../hooks/useBalanceContext', () =>
  require('../../../../helpers/moneyActionMocks').balanceContextMock(),
);
jest.mock('../../../../../hooks/useBalanceAndRefillRequirementsContext', () =>
  require('../../../../helpers/moneyActionMocks').requirementsContextMock(),
);
jest.mock('../../../../../hooks', () => ({
  ...require('../../../../helpers/moneyActionMocks').realMoneyHooks(),
  useOnPasswordRefused: () => mockOnPasswordRefused,
  useMasterWalletContext: () => ({
    masterSafes: [
      { address: '0x5555555555555555555555555555555555555555' },
      { address: PEARL_SAFE },
    ],
  }),
  usePageState: () => ({ goto: mockGoto }),
  usePasswordLimiter: () => passwordLimiterOpen(),
  useValidatePassword: () => ({
    isLoading: false,
    lastCheck: null,
    validatePassword: mockValidatePassword,
  }),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../../service/Wallet', () => ({
  WalletService: { withdraw: jest.fn() },
}));
jest.mock('../../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => ({
    onReset: mockOnReset,
    walletChainId: 100,
    balanceStatus: mockBalanceStatus,
    reviewedTransfers: mockReviewedTransfers,
  }),
}));
jest.mock('../../../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));
jest.mock('../../../../../components/custom-icons', () => ({
  LoadingOutlined: () => null,
  SuccessOutlined: () => null,
  WarningOutlined: () => null,
}));

const mockWithdraw = WalletService.withdraw as jest.Mock;

const renderScreen = () => {
  const { rerender } = render(<EnterWithdrawalAddress onBack={jest.fn()} />, {
    wrapper: createQueryClientWrapper(),
  });
  return {
    setBalanceStatus: (status: BalanceStatus['status']) => {
      mockBalanceStatus = makeBalanceStatus({ status });
      rerender(<EnterWithdrawalAddress onBack={jest.fn()} />);
    },
  };
};

const continueWith = (address: string) => {
  fireEvent.change(screen.getByPlaceholderText('0x...'), {
    target: { value: address },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

const enterPassword = () =>
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
    target: { value: 'pass' },
  });

const clickWithdraw = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Funds' }));
  });

const withdrawWithResult = async (
  result: ReturnType<typeof makeTransferResult>,
) => {
  mockWithdraw.mockResolvedValue(result);
  renderScreen();
  continueWith(ADDRESS);
  enterPassword();
  await clickWithdraw();
};

describe('EnterWithdrawalAddress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockValidatePassword.mockResolvedValue(true);
    mockBalanceStatus = makeBalanceStatus();
  });

  it('shows the reviewed amounts, never rounded up', () => {
    renderScreen();
    expect(screen.getByText('1,240.56 OLAS')).toBeInTheDocument();
    expect(screen.getByText('12 XDAI')).toBeInTheDocument();
  });

  it('sends the reviewed amounts to the address once the password is right', async () => {
    await withdrawWithResult(makeTransferResult());

    expect(mockWithdraw).toHaveBeenCalledTimes(1);
    expect(mockWithdraw).toHaveBeenCalledWith(
      {
        password: 'pass',
        to: ADDRESS,
        withdraw_assets: {
          gnosis: {
            [GNOSIS_TOKEN_CONFIG.OLAS!.address!]: '1240560000000000000001',
            [AddressZero]: '12000000000000000000',
          },
        },
      },
      mockReviewedTransfers,
    );
  });

  it('sends one request on a double click', async () => {
    mockWithdraw.mockReturnValue(new Promise(() => {}));
    renderScreen();
    continueWith(ADDRESS);
    enterPassword();
    await act(async () => {
      const button = screen.getByRole('button', { name: 'Withdraw Funds' });
      button.click();
      button.click();
    });
    expect(mockWithdraw).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Withdrawal in Progress')).toBeInTheDocument();
  });

  it('sends nothing after Cancel, even if the password check then succeeds', async () => {
    let answerCheck: (isValid: boolean) => void = () => {};
    mockValidatePassword.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        answerCheck = resolve;
      }),
    );
    renderScreen();
    continueWith(ADDRESS);
    enterPassword();
    await clickWithdraw();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.queryByPlaceholderText('Enter your password'),
    ).not.toBeInTheDocument();
    await act(async () => answerCheck(true));
    expect(mockWithdraw).not.toHaveBeenCalled();

    // A new confirmation goes only to the new address.
    mockWithdraw.mockResolvedValue(makeTransferResult());
    continueWith(OTHER_ADDRESS);
    expect(screen.getByPlaceholderText('Enter your password')).toHaveValue('');
    enterPassword();
    await clickWithdraw();
    expect(mockWithdraw).toHaveBeenCalledTimes(1);
    expect(mockWithdraw.mock.calls[0][0].to).toBe(OTHER_ADDRESS);
  });

  it('sends nothing when the password check does not pass', async () => {
    mockValidatePassword.mockResolvedValue(false);
    await withdrawWithResult(makeTransferResult());
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('goes back to the password prompt when the middleware refuses the try', async () => {
    const refusal = new PasswordAttemptsError('slowed', 4);
    mockWithdraw.mockRejectedValue(refusal);
    renderScreen();
    continueWith(ADDRESS);
    enterPassword();
    await clickWithdraw();

    expect(mockOnPasswordRefused).toHaveBeenCalledWith(refusal);
    expect(
      screen.getByPlaceholderText('Enter your password'),
    ).toBeInTheDocument();
  });

  it.each<[TransferOutcome, string]>([
    ['sent', 'Withdrawal Complete!'],
    ['not_sent', 'Withdrawal Failed'],
    ['unknown', 'Couldn’t Confirm Withdrawal'],
  ])(
    'shows a %s result; closing it clears the withdrawal',
    async (outcome, title) => {
      await withdrawWithResult(makeTransferResult({ outcome }));
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(mockUpdateBalances).toHaveBeenCalledTimes(1);

      fireEvent.click(document.querySelector('.ant-modal-close')!);
      expect(screen.queryByText(title)).not.toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText('Enter your password'),
      ).not.toBeInTheDocument();
      expect(mockOnReset).toHaveBeenCalledWith(true);
    },
  );

  it('treats a destination the middleware refuses as failed', async () => {
    await withdrawWithResult(
      makeTransferResult({
        outcome: 'not_sent',
        error_code: 'INVALID_DESTINATION',
      }),
    );
    expect(screen.getByText('Withdrawal Failed')).toBeInTheDocument();
  });

  it('links the transaction of a complete withdrawal', async () => {
    await withdrawWithResult(makeTransferResult());
    expect(
      screen.getByRole('link', { name: /Review transaction/ }),
    ).toHaveAttribute('href', expect.stringContaining(MOCK_TX_HASH_1));
  });

  it('sends the same withdrawal again on Try Again', async () => {
    await withdrawWithResult(makeTransferResult({ outcome: 'not_sent' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    });
    expect(mockWithdraw).toHaveBeenCalledTimes(2);
    expect(mockWithdraw.mock.calls[1]).toEqual(mockWithdraw.mock.calls[0]);
  });

  it('shows the gas window, which leads to Fund Pearl Wallet on its chain', async () => {
    await withdrawWithResult(
      makeTransferResult({
        outcome: 'not_sent',
        ...makeInsufficientGasError({ chain: 'base' }),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fund Pearl Wallet' }));
    expect(mockGoto).toHaveBeenCalledWith(PAGES.FundPearlWallet, {
      chain: 'base',
    });
  });

  it('rows 215c, 215f: label and helper caption in secondary text', () => {
    renderScreen();
    expect(screen.getByText(/^Withdrawal address/)).toHaveClass(
      'text-neutral-secondary',
    );
    expect(screen.getByText(/Ensure this is an EVM-compatible/)).toHaveClass(
      'text-neutral-secondary',
    );
  });

  it('row 215e: address input is the default size with no padding override', () => {
    renderScreen();
    const input = screen.getByPlaceholderText('0x...');
    expect(input).not.toHaveClass('ant-input-sm');
    expect(input.style.padding).toBe('');
  });

  it('rows 162a, 162b: password step is 400 wide with 24 px padding', () => {
    renderScreen();
    continueWith(ADDRESS);
    expect(screen.getByRole('dialog')).toHaveStyle({ width: '400px' });
    expect(document.querySelector('.ant-modal-content')).toHaveStyle({
      padding: '24px',
    });
  });

  const REFUSALS: [string, string][] = [
    [
      AddressZero,
      'Funds sent to the zero address are lost. Enter another address.',
    ],
    [
      '1111111111111111111111111111111111111111',
      'The address must start with 0x. Check that you copied all of it.',
    ],
    [
      PEARL_SAFE,
      'This is your Pearl Wallet address. Enter an external wallet address.',
    ],
    ['0x1234', 'Enter a valid address. Check that you copied all of it.'],
  ];
  it.each(REFUSALS)(
    'refuses %s, and the text goes away on edit',
    (address, text) => {
      renderScreen();
      fireEvent.change(screen.getByPlaceholderText('0x...'), {
        target: { value: address },
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      continueWith(address);
      expect(screen.getByRole('alert')).toHaveTextContent(text);
      expect(screen.queryByText(/Ensure this is an EVM/)).toBeNull();
      expect(
        screen.queryByPlaceholderText('Enter your password'),
      ).not.toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText('0x...'), {
        target: { value: '0x' },
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      continueWith(address);
      expect(screen.getByRole('alert')).toHaveTextContent(text);
    },
  );

  it('accepts the Safe of an agent', () => {
    renderScreen();
    continueWith(AGENT_SAFE);
    expect(
      screen.getByPlaceholderText('Enter your password'),
    ).toBeInTheDocument();
  });

  it('waits while the balances are old, then sends the reviewed amounts', async () => {
    mockWithdraw.mockResolvedValue(makeTransferResult());
    const { setBalanceStatus } = renderScreen();

    setBalanceStatus('old');
    continueWith(ADDRESS);
    expect(screen.getByRole('tooltip')).toHaveTextContent('once the update');
    expect(
      screen.queryByPlaceholderText('Enter your password'),
    ).not.toBeInTheDocument();

    setBalanceStatus('fresh');
    continueWith(ADDRESS);
    enterPassword();
    setBalanceStatus('old');
    await clickWithdraw();
    expect(mockValidatePassword).not.toHaveBeenCalled();
    expect(mockWithdraw).not.toHaveBeenCalled();

    setBalanceStatus('fresh');
    await clickWithdraw();
    expect(mockWithdraw.mock.calls[0][0].withdraw_assets.gnosis).toEqual({
      [GNOSIS_TOKEN_CONFIG.OLAS!.address!]: '1240560000000000000001',
      [AddressZero]: '12000000000000000000',
    });
  });

  it('holds Try Again while the balances are old', async () => {
    mockWithdraw.mockResolvedValue(makeTransferResult({ outcome: 'not_sent' }));
    const { setBalanceStatus } = renderScreen();
    continueWith(ADDRESS);
    enterPassword();
    await clickWithdraw();

    setBalanceStatus('old');
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(mockWithdraw).toHaveBeenCalledTimes(1);
  });
});
