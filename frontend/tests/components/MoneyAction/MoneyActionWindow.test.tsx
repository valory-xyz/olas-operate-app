import { fireEvent, render, screen, within } from '@testing-library/react';
import { ComponentProps } from 'react';

import { MoneyActionWindow } from '../../../components/MoneyAction';
import { GNOSIS_TOKEN_CONFIG } from '../../../config/tokens';
import { AddressZero } from '../../../constants/address';
import { MiddlewareChainMap } from '../../../constants/chains';
import { MoneyActionState } from '../../../hooks/useMoneyAction';
import { RequestedTransfer, TransferOutcome } from '../../../types/Transfer';
import {
  makeInsufficientGasError,
  makeTransferResult,
  MOCK_TX_HASH_1,
} from '../../helpers/factories';

const mockToggleSupportModal = jest.fn();
jest.mock('../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: mockToggleSupportModal }),
}));
/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../hooks', () => ({
  useInsufficientGasModal: require('../../../hooks/useInsufficientGasModal')
    .useInsufficientGasModal,
}));
/* eslint-enable @typescript-eslint/no-var-requires */

const OLAS = GNOSIS_TOKEN_CONFIG.OLAS!.address!;
const requested: RequestedTransfer[] = [
  {
    chain: MiddlewareChainMap.GNOSIS,
    token: OLAS,
    symbol: 'OLAS',
    amount: '1240.5600009',
  },
  {
    chain: MiddlewareChainMap.GNOSIS,
    token: AddressZero,
    symbol: 'XDAI',
    amount: '12',
  },
];
const TX_URL = `https://gnosis.blockscout.com/tx/${MOCK_TX_HASH_1}`;

const reset = jest.fn();
const onClose = jest.fn();
const onTryAgain = jest.fn();
const onUnknownButton = jest.fn();

const resultState = (
  outcome: TransferOutcome,
  overrides: Parameters<typeof makeTransferResult>[0] = {},
): MoneyActionState => ({
  step: outcome,
  result: makeTransferResult({ outcome, ...overrides }),
});

const renderWindow = (
  state: MoneyActionState,
  props: Partial<ComponentProps<typeof MoneyActionWindow>> = {},
) =>
  render(
    <MoneyActionWindow
      action={{
        state,
        request: { requested, send: jest.fn() },
        run: jest.fn(),
        reset,
      }}
      subject="Withdrawal"
      inProgress={{ title: 'In Progress', description: 'A few minutes.' }}
      sent={{ description: 'Funds transferred.' }}
      unknownButton={{ label: 'View Pearl Wallet', onClick: onUnknownButton }}
      gasCase="pearl-withdraw"
      onFundGas={jest.fn()}
      onTryAgain={onTryAgain}
      onClose={onClose}
      {...props}
    />,
  );

const getCloseIcon = () => document.querySelector('.ant-modal-close');
const pressEscape = () =>
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', keyCode: 27 });
const clickOutside = () =>
  fireEvent.click(document.querySelector('.ant-modal-wrap')!);

describe('MoneyActionWindow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows nothing before a request', () => {
    renderWindow({ step: 'idle' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("can't be closed by button, Escape or a click outside while in progress", () => {
    renderWindow({ step: 'in_progress' });
    expect(
      screen.getByRole('heading', { level: 5, name: 'In Progress' }),
    ).toBeInTheDocument();
    expect(screen.getByText('A few minutes.')).toHaveClass(
      'ant-typography-secondary',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    pressEscape();
    clickOutside();
    expect(reset).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each<[TransferOutcome, string]>([
    ['sent', 'Withdrawal Complete!'],
    ['not_sent', 'Withdrawal Failed'],
    ['unknown', 'Couldn’t Confirm Withdrawal'],
  ])('names a %s outcome and clears it on close', (outcome, title) => {
    renderWindow(resultState(outcome));
    expect(
      screen.getByRole('heading', { level: 5, name: title }),
    ).toBeInTheDocument();

    fireEvent.click(getCloseIcon()!);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith(outcome);
  });

  it('offers Try Again and support, at middle size, when nothing was sent', () => {
    renderWindow(resultState('not_sent', { error_code: 'SOMETHING_NEW' }));

    const tryAgain = screen.getByRole('button', { name: 'Try Again' });
    const support = screen.getByRole('button', { name: 'Contact Support' });
    expect(tryAgain).not.toHaveClass('ant-btn-lg');
    expect(support).not.toHaveClass('ant-btn-lg');
    expect(tryAgain.parentElement).toHaveStyle({ gap: '12px' });
    fireEvent.click(tryAgain);
    expect(onTryAgain).toHaveBeenCalledTimes(1);
    fireEvent.click(support);
    expect(mockToggleSupportModal).toHaveBeenCalledTimes(1);
  });

  it('shows the gas window for the gas error', () => {
    renderWindow(resultState('not_sent', makeInsufficientGasError()));
    expect(
      screen.getByText('Withdrawal Failed: Insufficient Balance'),
    ).toBeInTheDocument();
  });

  it('links a shared transaction once on the complete window', () => {
    renderWindow(
      resultState('sent', {
        transfers: requested.map(({ chain, token }) => ({
          chain,
          token,
          tx_hash: MOCK_TX_HASH_1,
        })),
      }),
      { sent: { description: 'Done.', hasTransactionLinks: true } },
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', TX_URL);
  });

  it('is complete without a link when a sent rest has no transaction', () => {
    renderWindow(
      resultState('sent', {
        transfers: [
          {
            chain: MiddlewareChainMap.GNOSIS,
            token: AddressZero,
            tx_hash: null,
          },
        ],
      }),
      { sent: { description: 'Done.', hasTransactionLinks: true } },
    );
    expect(screen.getByText('Withdrawal Complete!')).toBeInTheDocument();
    expect(screen.queryByText('Not confirmed')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  describe('unknown', () => {
    it('links the known transaction, marks the other token and has no Try Again', () => {
      renderWindow(
        resultState('unknown', {
          transfers: [
            {
              chain: MiddlewareChainMap.GNOSIS,
              token: OLAS,
              tx_hash: MOCK_TX_HASH_1,
            },
            {
              chain: MiddlewareChainMap.GNOSIS,
              token: AddressZero,
              tx_hash: null,
            },
          ],
        }),
      );

      expect(
        screen.getByText(
          'Some or all of these funds may have been sent. Check your balances before you try again.',
        ),
      ).toBeInTheDocument();
      const [olas, xdai] = screen.getAllByTestId('transfer-row');
      expect(within(olas).getByText('1,240.56 OLAS')).toBeInTheDocument();
      expect(within(olas).getByRole('link')).toHaveAttribute('href', TX_URL);
      expect(within(xdai).getByText('12 XDAI')).toBeInTheDocument();
      expect(within(xdai).getByText('Not confirmed')).toBeInTheDocument();
      expect(within(xdai).queryByRole('link')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Try Again' }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Contact Support' }),
      ).toBeInTheDocument();
    });

    it('gives two tokens of one transaction a row and a link each', () => {
      renderWindow(
        resultState('unknown', {
          transfers: requested.map(({ chain, token }) => ({
            chain,
            token,
            tx_hash: MOCK_TX_HASH_1,
          })),
        }),
      );
      expect(screen.getAllByTestId('transfer-row')).toHaveLength(2);
      expect(screen.getAllByRole('link')).toHaveLength(2);
    });

    it('names a token that was not in the request without an amount', () => {
      renderWindow(
        resultState('unknown', {
          transfers: [
            {
              chain: MiddlewareChainMap.GNOSIS,
              token: GNOSIS_TOKEN_CONFIG.WXDAI!.address!,
              tx_hash: null,
            },
          ],
        }),
      );
      expect(screen.getByText('WXDAI')).toBeInTheDocument();
    });

    it('falls back to the requested tokens when the reply lists none', () => {
      renderWindow(resultState('unknown', { transfers: [] }));
      expect(screen.getAllByText('Not confirmed')).toHaveLength(2);
    });

    it('clears the result, then follows its main button', () => {
      renderWindow(resultState('unknown'));
      fireEvent.click(
        screen.getByRole('button', { name: 'View Pearl Wallet' }),
      );
      expect(reset).toHaveBeenCalledTimes(1);
      expect(onUnknownButton).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    [{ step: 'in_progress' } as MoneyActionState, '48px 32px'],
    [resultState('sent'), '32px'],
  ])(
    'is 460 wide, with the in-progress padding of its screen',
    (state, pad) => {
      renderWindow(state, {
        inProgress: { title: '', description: '', padding: '48px 32px' },
      });
      expect(screen.getByRole('dialog')).toHaveStyle({ width: '460px' });
      expect(document.querySelector('.ant-modal-content')).toHaveStyle({
        padding: pad,
      });
    },
  );
});
