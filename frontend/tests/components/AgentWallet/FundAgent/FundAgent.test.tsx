import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { FundAgent } from '../../../../components/AgentWallet/FundAgent/FundAgent';
import { AddressZero } from '../../../../constants/address';
import { AgentMap } from '../../../../constants/agent';
import { usePearlWalletBalanceStatus, useServices } from '../../../../hooks';
import { TransferOutcome } from '../../../../types/Transfer';
import { TokenAmounts } from '../../../../types/Wallet';
import { makeBalanceStatus } from '../../../helpers/factories';

jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

// Stable references: FundAgent's effects re-run whenever these change.
const mockAvailableAssets = [{ symbol: 'XDAI', amount: 10 }];
const mockAgentWallet = {
  agentName: 'Trader Agent',
  agentImgSrc: null,
  fundInitialValues: {} as Record<string, string>,
  setFundInitialValues: jest.fn(),
};

jest.mock('../../../../hooks', () => ({
  useServices: jest.fn(),
  useAvailableAssets: () => ({
    isLoading: false,
    availableAssets: mockAvailableAssets,
  }),
  usePageState: () => ({ goto: jest.fn() }),
  usePearlWalletBalanceStatus: jest.fn(),
}));

jest.mock('../../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: () => mockAgentWallet,
}));

jest.mock(
  '../../../../components/AgentWallet/FundAgent/ConfirmTransfer',
  () => ({
    ConfirmTransfer: ({
      onClose,
      fundsToTransfer,
    }: {
      onClose: (outcome: TransferOutcome) => void;
      fundsToTransfer: TokenAmounts;
    }) => (
      <>
        <button>Confirm Transfer</button>
        <output>{JSON.stringify(fundsToTransfer)}</output>
        {(['sent', 'not_sent', 'unknown'] as const).map((outcome) => (
          <button key={outcome} onClick={() => onClose(outcome)}>
            {outcome}
          </button>
        ))}
      </>
    ),
  }),
);

jest.mock('../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../helpers/alertMock').alertMock,
  BackButton: () => <button>Back</button>,
  CardFlex: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="inputs-card">{children}</div>
  ),
  cardStyles: {},
  Divider: () => <hr />,
  LoadingSpinner: () => null,
  TokenAmountInput: ({
    totalAmount,
    renderBalance,
  }: {
    totalAmount: number;
    renderBalance: (balance: React.ReactNode) => React.ReactNode;
  }) => <div>{renderBalance(<span>{totalAmount}</span>)}</div>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  TransferDirectionRow: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

const onBack = jest.fn();
const mockUseServices = useServices as jest.Mock;

const renderFundAgent = (
  selectedAgentType: string = AgentMap.PredictTrader,
  balanceStatus = makeBalanceStatus(),
) => {
  (usePearlWalletBalanceStatus as jest.Mock).mockReturnValue(balanceStatus);
  mockUseServices.mockReturnValue({
    selectedAgentType,
    selectedAgentConfig: { evmHomeChainId: 100 },
  });
  return render(<FundAgent onBack={onBack} />);
};

describe('FundAgent', () => {
  beforeEach(() => {
    onBack.mockClear();
    mockAgentWallet.fundInitialValues = {};
  });

  // 11 XDAI, above the 10 in the Pearl Wallet.
  const prefillShortage = () => {
    mockAgentWallet.fundInitialValues = {
      [AddressZero]: '11000000000000000000',
    };
  };

  it('clears the amounts and stays when nothing was sent', () => {
    prefillShortage();
    renderFundAgent();
    expect(screen.getByRole('status')).toHaveTextContent(
      '{"XDAI":{"amount":11}}',
    );

    fireEvent.click(screen.getByRole('button', { name: 'not_sent' }));
    expect(screen.getByRole('status')).toHaveTextContent('{}');
    expect(onBack).not.toHaveBeenCalled();
  });

  it.each(['sent', 'unknown'])('goes back once after %s', (outcome) => {
    renderFundAgent();
    fireEvent.click(screen.getByRole('button', { name: outcome }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('names a shortage against a current balance', () => {
    prefillShortage();
    renderFundAgent();
    expect(screen.getByText(/Not enough funds/)).toBeInTheDocument();
  });

  it('puts Confirm Transfer inside the inputs card (row 214a)', () => {
    renderFundAgent();

    expect(screen.getByTestId('inputs-card')).toContainElement(
      screen.getByRole('button', { name: 'Confirm Transfer' }),
    );
  });

  it('sets the subtitle in the neutral secondary colour (row 214b)', () => {
    renderFundAgent();

    expect(screen.getByText(/Enter the token amounts/)).toHaveClass(
      'text-neutral-secondary',
    );
  });

  it('sets both wallet names in the neutral secondary colour at weight 500 (row 214c)', () => {
    renderFundAgent();

    [
      screen.getByText('Pearl Wallet'),
      screen.getByText('Trader Agent'),
    ].forEach((name) =>
      expect(name).toHaveClass('font-weight-500', 'text-neutral-secondary'),
    );
  });

  it('puts the Connect warning 4px further below the subtitle (row 214e)', () => {
    renderFundAgent(AgentMap.Connect);

    expect(screen.getByTestId('alert')).toHaveClass('text-sm', 'mt-4');
  });

  it('shows "Updating..." for a balance never read, and no shortage', () => {
    prefillShortage();
    renderFundAgent(
      AgentMap.PredictTrader,
      makeBalanceStatus({ status: 'never_read', readAt: null }),
    );
    expect(screen.getByText('Updating...')).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveTextContent('Couldn’t load');
    expect(screen.queryByText(/Not enough funds/)).not.toBeInTheDocument();
  });

  it('marks an old balance with its time', () => {
    renderFundAgent(
      AgentMap.PredictTrader,
      makeBalanceStatus({ status: 'old' }),
    );
    expect(screen.getByText('10').parentElement).toHaveAttribute(
      'data-old',
      'true',
    );
    expect(screen.getByTestId('alert')).toHaveTextContent('Jul 7, 2:02 PM');
  });
});
