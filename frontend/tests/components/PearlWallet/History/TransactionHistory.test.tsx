import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { TransactionHistory } from '../../../../components/PearlWallet/History/TransactionHistory';
import { EvmChainIdMap } from '../../../../constants/chains';
import {
  DEFAULT_SAFE_ADDRESS,
  makeFundsMovement,
  MOCK_TX_HASH_1,
} from '../../../helpers/factories';
import { styledRulesOf } from '../../../helpers/styledRules';

const mockUsePearlWallet = jest.fn();
jest.mock('../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockUsePearlWallet(),
}));

const mockUseTransactionHistory = jest.fn();
jest.mock('../../../../hooks/useTransactionHistory', () => ({
  useTransactionHistory: (args: unknown) => mockUseTransactionHistory(args),
}));

const mockUseServices = jest.fn(() => ({
  services: undefined,
  getAgentTypeFromService: () => null,
}));
jest.mock('../../../../hooks/useServices', () => ({
  useServices: () => mockUseServices(),
}));

// Stub out the icon module so the section renders without ant icon font deps.
jest.mock(
  '../../../../components/PearlWallet/History/TransactionRowIcon',
  () => ({
    TransactionRowIcon: () => <span data-testid="row-icon" />,
  }),
);

describe('TransactionHistory section', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePearlWallet.mockReturnValue({
      walletChainId: EvmChainIdMap.Gnosis,
      masterSafeAddress: DEFAULT_SAFE_ADDRESS,
    });
  });

  it('renders nothing when there is no Master Safe', () => {
    mockUsePearlWallet.mockReturnValueOnce({
      walletChainId: EvmChainIdMap.Gnosis,
      masterSafeAddress: null,
    });
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: null,
      isSuccess: false,
      isLoading: false,
      isError: false,
    });

    const { container } = render(<TransactionHistory />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the empty state when fetched with zero rows', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    expect(
      screen.getByText('There are no transaction records yet.'),
    ).toBeInTheDocument();
  });

  it('shows the empty state in the neutral 64 px icon tile with tertiary text (rows 55a, 55b)', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    const text = screen.getByText('There are no transaction records yet.');
    expect(text).toHaveClass('text-neutral-tertiary');

    const tile = text.previousElementSibling as HTMLElement;
    const icon = tile.querySelector('svg') as SVGElement;
    // lucide inbox's tray outline
    expect(
      icon.querySelector(
        'polyline[points="22 12 16 12 14 15 10 15 8 12 2 12"]',
      ),
    ).toBeTruthy();
    expect(icon).toHaveAttribute('width', '32');
    expect(icon).toHaveAttribute('color', '#617084');
    expect(getComputedStyle(tile)).toMatchObject({
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#dfe6ec',
      width: '64px',
      height: '64px',
      borderRadius: '12px',
      boxSizing: 'border-box',
    });
    expect(getComputedStyle(tile).backgroundImage).toContain(
      'empty-icon-background-neutral.svg',
    );
  });

  it('spaces the empty-state tile and text 24 px apart (row 55c)', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    const emptyState = screen.getByText('There are no transaction records yet.')
      .parentElement as HTMLElement;
    expect(emptyState).toHaveStyle({ gap: '24px' });
  });

  it('shows the unavailable-network state in the same tile with tertiary text (rows 55a, 55b)', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: null,
      isSuccess: false,
      isLoading: false,
      isError: false,
      isUnavailable: true,
    });

    render(<TransactionHistory />);
    const text = screen.getByText(
      'Transaction history is not available on this network yet.',
    );
    expect(text).toHaveClass('text-neutral-tertiary');
    const tile = text.previousElementSibling as HTMLElement;
    const icon = tile.querySelector('svg') as SVGElement;
    // tabler history's clock-hand stroke
    expect(icon.querySelector('path[d="M12 8l0 4l2 2"]')).toBeTruthy();
    expect(icon).toHaveAttribute('width', '32');
    expect(getComputedStyle(tile).width).toBe('64px');
  });

  it('hides the data-delay banner when there are no transactions', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    expect(
      screen.queryByText('Recent transactions may not appear yet'),
    ).not.toBeInTheDocument();
  });

  it('renders the loading state while loading', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: null,
      isSuccess: false,
      isLoading: true,
      isError: false,
    });

    render(<TransactionHistory />);
    // The grey arc spinner, not antd's dots
    expect(
      screen.getByRole('status', { name: 'Loading' }).querySelector('svg'),
    ).toHaveAttribute('width', '20');
  });

  it('renders an error message when the query errors out', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: null,
      isSuccess: false,
      isLoading: false,
      isError: true,
    });

    render(<TransactionHistory />);
    expect(screen.getByText('Error loading transaction history.')).toHaveClass(
      'text-neutral-tertiary',
    );
    expect(
      screen.queryByText('There are no transaction records yet.'),
    ).not.toBeInTheDocument();
  });

  it('pads the error block 24 px 8 px inside the 16 px card (row 195a)', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [],
      meta: null,
      isSuccess: false,
      isLoading: false,
      isError: true,
    });

    render(<TransactionHistory />);
    const block = screen.getByText(
      'Error loading transaction history.',
    ).parentElement!;
    expect(styledRulesOf(block)).toContain('{padding:24px 8px;}');
  });

  it('renders rows and the wide data-delay banner when the query succeeds (row 44)', () => {
    const movement = makeFundsMovement({
      category: 'MASTER_FUNDING_IN',
      amount: '10000000000000000000', // 10 native
      transactionHash: MOCK_TX_HASH_1,
    });

    mockUseTransactionHistory.mockReturnValue({
      rows: [
        {
          id: 'row-1',
          category: movement.category,
          blockTimestamp: 1_720_000_000,
          transactionHash: movement.transactionHash,
          agentSafeAddress: null,
          transfers: [
            {
              tokenAddress: null,
              amount: movement.amount,
              direction: 'in' as const,
            },
          ],
        },
      ],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
      isDataDelayed: true,
    });

    render(<TransactionHistory />);
    expect(screen.getByText('Deposit')).toBeInTheDocument();
    expect(screen.getByText('+10.00')).toBeInTheDocument();
    // The data-delay banner shows alongside actual history when the subgraph
    // is lagging the chain head.
    expect(
      screen.getByText('Recent transactions may not appear yet'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveClass('mb-12');
    expect(screen.getByRole('alert')).toHaveClass('custom-alert--wide');
  });

  it.each([
    [EvmChainIdMap.Polygon, '796376351906', 'in', '+<0.01'],
    [EvmChainIdMap.Gnosis, '940000000000', 'out', '-<0.01'],
    [EvmChainIdMap.Optimism, '3000000000000', 'internal', '<0.00001'],
  ] as const)(
    'renders a dust native amount on chain %s (%s) as below precision, not zero',
    (chainId, amount, direction, expected) => {
      mockUsePearlWallet.mockReturnValue({
        walletChainId: chainId,
        masterSafeAddress: DEFAULT_SAFE_ADDRESS,
      });
      mockUseTransactionHistory.mockReturnValue({
        rows: [
          {
            id: 'row-dust',
            category: 'MASTER_FUNDING_IN',
            blockTimestamp: 1_720_000_000,
            transactionHash: MOCK_TX_HASH_1,
            agentSafeAddress: null,
            transfers: [{ tokenAddress: null, amount, direction }],
          },
        ],
        meta: { block: { number: 1 }, hasIndexingErrors: false },
        isSuccess: true,
        isLoading: false,
        isError: false,
      });

      render(<TransactionHistory />);
      expect(screen.getByText(expected)).toBeInTheDocument();
    },
  );

  it('sizes the amount column 100 px and the token column at least 88 px on one line (row 101a)', () => {
    mockUseTransactionHistory.mockReturnValue({
      rows: [
        {
          id: 'row-widths',
          category: 'MASTER_FUNDING_IN',
          blockTimestamp: 1_720_000_000,
          transactionHash: MOCK_TX_HASH_1,
          agentSafeAddress: null,
          transfers: [
            {
              tokenAddress: null,
              amount: '10000000000000000000',
              direction: 'in' as const,
            },
          ],
        },
      ],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    const transfers = screen.getByText('+10.00').parentElement as HTMLElement;
    expect(getComputedStyle(transfers)).toMatchObject({
      gridTemplateColumns: '100px minmax(88px,max-content)',
      columnGap: '24px',
    });
    expect(
      getComputedStyle(transfers.children[1] as HTMLElement).whiteSpace,
    ).toBe('nowrap');
  });

  it('renders timestamp with year in transaction row', () => {
    const movement = makeFundsMovement({
      category: 'MASTER_FUNDING_IN',
      amount: '10000000000000000000',
      transactionHash: MOCK_TX_HASH_1,
    });

    mockUseTransactionHistory.mockReturnValue({
      rows: [
        {
          id: 'row-year',
          category: movement.category,
          blockTimestamp: 1_720_000_000, // Jul 3, 2024
          transactionHash: movement.transactionHash,
          agentSafeAddress: null,
          transfers: [
            {
              tokenAddress: null,
              amount: movement.amount,
              direction: 'in' as const,
            },
          ],
        },
      ],
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
    });

    render(<TransactionHistory />);
    // Verify the timestamp includes the year AND uses "at" (not a comma)
    // between the date and time, e.g. "Jul 3, 2024 at 9:46 AM".
    expect(screen.getByText(/2024 at /)).toBeInTheDocument();
  });

  it('pages rows client-side via a "Load more" button', () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({
      id: `row-${i}`,
      category: 'MASTER_FUNDING_IN' as const,
      blockTimestamp: 1_720_000_000 - i,
      transactionHash: MOCK_TX_HASH_1,
      agentSafeAddress: null,
      transfers: [
        {
          tokenAddress: null,
          amount: '10000000000000000000',
          direction: 'in' as const,
        },
      ],
    }));

    mockUseTransactionHistory.mockReturnValue({
      rows,
      meta: { block: { number: 1 }, hasIndexingErrors: false },
      isSuccess: true,
      isLoading: false,
      isError: false,
      isUnavailable: false,
    });

    render(<TransactionHistory />);

    // First page shows 10 of 15, with a "Load more" affordance.
    expect(screen.getAllByTestId('row-icon')).toHaveLength(10);
    const loadMore = screen.getByRole('button', { name: 'Load more' });

    fireEvent.click(loadMore);

    // All 15 now visible; the button is gone.
    expect(screen.getAllByTestId('row-icon')).toHaveLength(15);
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
  });
});
