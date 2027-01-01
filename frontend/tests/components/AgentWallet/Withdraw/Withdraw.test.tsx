import { act, fireEvent, render, screen } from '@testing-library/react';

import { STEPS } from '../../../../components/AgentWallet/types';
import { Withdraw } from '../../../../components/AgentWallet/Withdraw/Withdraw';
import { GNOSIS_TOKEN_CONFIG } from '../../../../config/tokens';
import { AddressZero } from '../../../../constants';
import { PAGES } from '../../../../constants/pages';
import {
  AutoRunHoldProvider,
  useAutoRunHold,
} from '../../../../context/AutoRunHoldProvider';
import { ServicesService } from '../../../../service/Services';
import { TransferOutcome } from '../../../../types/Transfer';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  makeBalanceStatus,
  makeInsufficientGasError,
  makeTransferResult,
} from '../../../helpers/factories';
import { mockUpdateBalances } from '../../../helpers/moneyActionMocks';
import { createQueryClientWrapper } from '../../../helpers/queryClient';

const mockGoto = jest.fn();
const mockAgentWallet = {
  balanceStatus: { status: 'fresh' },
  availableAssets: [
    { symbol: 'OLAS', amount: 0.7 },
    { symbol: 'XDAI', amount: 2 },
    { symbol: 'WXDAI', amount: 0 },
  ],
  setFundInitialValues: jest.fn(),
  setFundEntrySource: jest.fn(),
  updateStep: jest.fn(),
};

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../hooks/useBalanceContext', () =>
  require('../../../helpers/moneyActionMocks').balanceContextMock(),
);
jest.mock('../../../../hooks/useBalanceAndRefillRequirementsContext', () =>
  require('../../../helpers/moneyActionMocks').requirementsContextMock(),
);
jest.mock('../../../../hooks', () => ({
  ...require('../../../helpers/moneyActionMocks').realMoneyHooks(),
  ...require('../../../helpers/moneyActionMocks').balanceContextMock(),
  usePageState: () => ({ goto: mockGoto }),
  useServices: () => ({
    selectedService: { service_config_id: DEFAULT_SERVICE_CONFIG_ID },
    selectedAgentConfig: { evmHomeChainId: 100 },
  }),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: () => mockAgentWallet,
}));
jest.mock(
  '../../../../components/AgentWallet/Withdraw/ChainAndAmountOverview',
  () => ({
    ChainAndAmountOverview: ({ onWithdraw }: { onWithdraw: () => void }) => (
      <button onClick={onWithdraw}>Decommission</button>
    ),
  }),
);
jest.mock('../../../../service/Services', () => ({
  ServicesService: { withdrawBalance: jest.fn() },
}));
jest.mock('../../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));
jest.mock('../../../../components/custom-icons', () => ({
  LoadingOutlined: () => null,
  SuccessOutlined: () => null,
  WarningOutlined: () => null,
}));

const mockWithdrawBalance = ServicesService.withdrawBalance as jest.Mock;

let isAutoRunHeld: () => boolean;
const HoldProbe = () => {
  isAutoRunHeld = useAutoRunHold().isHeld;
  return null;
};

const decommission = async (
  reply: Promise<ReturnType<typeof makeTransferResult>>,
) => {
  mockWithdrawBalance.mockReturnValue(reply);
  render(
    <AutoRunHoldProvider>
      <HoldProbe />
      <Withdraw onBack={jest.fn()} />
    </AutoRunHoldProvider>,
    { wrapper: createQueryClientWrapper() },
  );
  await act(async () => {
    const button = screen.getByRole('button', { name: 'Decommission' });
    button.click();
    button.click();
  });
};

describe('Withdraw (decommission)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAgentWallet.balanceStatus = makeBalanceStatus();
  });

  it('sends one request on a double click and holds Auto-run meanwhile', async () => {
    await decommission(new Promise(() => {}));

    expect(mockWithdrawBalance).toHaveBeenCalledTimes(1);
    expect(mockWithdrawBalance).toHaveBeenCalledWith(
      expect.objectContaining({ serviceConfigId: DEFAULT_SERVICE_CONFIG_ID }),
    );
    expect(
      screen.getByText('Agent Decommission in Progress'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('It usually takes 3-4 minutes.'),
    ).toBeInTheDocument();
    expect(document.querySelector('.ant-modal-content')).toHaveStyle({
      padding: '48px 32px',
    });
    expect(isAutoRunHeld()).toBe(true);
  });

  it.each<[TransferOutcome, string]>([
    ['sent', 'Withdrawal Complete!'],
    ['not_sent', 'Withdrawal Failed'],
    ['unknown', 'Couldn’t Confirm Withdrawal'],
  ])('shows a %s result, which is gone once closed', async (outcome, title) => {
    await decommission(Promise.resolve(makeTransferResult({ outcome })));
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(mockUpdateBalances).toHaveBeenCalledTimes(1);
    expect(isAutoRunHeld()).toBe(false);

    fireEvent.click(document.querySelector('.ant-modal-close')!);
    expect(screen.queryByText(title)).not.toBeInTheDocument();
  });

  it('adds the OLAS coming back from staking to an unconfirmed result', async () => {
    await decommission(
      Promise.resolve(
        makeTransferResult({
          outcome: 'unknown',
          transfers: [
            {
              chain: 'gnosis',
              token: GNOSIS_TOKEN_CONFIG.OLAS!.address!,
              tx_hash: null,
            },
            { chain: 'gnosis', token: AddressZero, tx_hash: null },
          ],
        }),
      ),
    );
    expect(screen.getByText('20.7 OLAS')).toBeInTheDocument();
    expect(screen.getByText('2 XDAI')).toBeInTheDocument();
    expect(screen.queryByText(/WXDAI/)).not.toBeInTheDocument();
  });

  it('names the tokens without an amount when no balance was ever read', async () => {
    mockAgentWallet.balanceStatus = makeBalanceStatus({ status: 'never_read' });
    await decommission(
      Promise.resolve(
        makeTransferResult({ outcome: 'unknown', transfers: [] }),
      ),
    );
    expect(
      screen
        .getAllByTestId('transfer-row')
        .map((row) => row.querySelector('.ant-typography')?.textContent),
    ).toEqual(['OLAS', 'XDAI', 'WXDAI']);
  });

  it.each(['fresh', 'old', 'never_read'] as const)(
    'sends with %s balances, and again on Try Again with Auto-run held',
    async (status) => {
      mockAgentWallet.balanceStatus = makeBalanceStatus({ status });
      await decommission(
        Promise.resolve(makeTransferResult({ outcome: 'not_sent' })),
      );
      expect(mockWithdrawBalance).toHaveBeenCalledTimes(1);
      expect(isAutoRunHeld()).toBe(false);

      mockWithdrawBalance.mockReturnValue(new Promise(() => {}));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      });
      expect(mockWithdrawBalance).toHaveBeenCalledTimes(2);
      expect(isAutoRunHeld()).toBe(true);
    },
  );

  it.each([
    ['sent', 'Go to Pearl Wallet'],
    ['unknown', 'View Pearl Wallet'],
  ] as const)('leads to the Pearl Wallet when %s', async (outcome, name) => {
    await decommission(Promise.resolve(makeTransferResult({ outcome })));
    fireEvent.click(screen.getByRole('button', { name }));
    expect(mockGoto).toHaveBeenCalledWith(PAGES.PearlWallet);
  });

  it('prefills Fund Agent from the gas window', async () => {
    await decommission(
      Promise.resolve(
        makeTransferResult({
          outcome: 'not_sent',
          ...makeInsufficientGasError({
            prefill_amount_wei: '2500000000000000',
          }),
        }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fund Agent' }));

    expect(mockAgentWallet.setFundInitialValues).toHaveBeenCalledWith({
      [AddressZero]: '2500000000000000',
    });
    expect(mockAgentWallet.setFundEntrySource).toHaveBeenCalledWith(
      'gas-error',
    );
    expect(mockAgentWallet.updateStep).toHaveBeenCalledWith(STEPS.FUND_AGENT);
  });
});
