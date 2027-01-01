import { act, fireEvent, render, screen } from '@testing-library/react';

import { ConfirmTransfer } from '../../../../components/AgentWallet/FundAgent/ConfirmTransfer';
import { AddressZero } from '../../../../constants/address';
import { MiddlewareChainMap } from '../../../../constants/chains';
import { PAGES } from '../../../../constants/pages';
import { BalanceStatus } from '../../../../hooks/useBalanceStatus';
import { FundService } from '../../../../service/Fund';
import { TransferOutcome } from '../../../../types/Transfer';
import {
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
  makeBalanceStatus,
  makeInsufficientGasError,
  makeTransferResult,
} from '../../../helpers/factories';
import { mockUpdateBalances } from '../../../helpers/moneyActionMocks';
import { createQueryClientWrapper } from '../../../helpers/queryClient';

const mockGoto = jest.fn();
const mockSetFundEntrySource = jest.fn();

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../hooks/useBalanceContext', () =>
  require('../../../helpers/moneyActionMocks').balanceContextMock(),
);
jest.mock('../../../../hooks/useBalanceAndRefillRequirementsContext', () =>
  require('../../../helpers/moneyActionMocks').requirementsContextMock(),
);
jest.mock('../../../../hooks', () => ({
  ...require('../../../helpers/moneyActionMocks').realMoneyHooks(),
  useAgentFundingRequests: () => ({ eoaTokenRequirements: {} }),
  usePageState: () => ({ goto: mockGoto }),
  useService: () => ({
    serviceSafes: [{ address: DEFAULT_SAFE_ADDRESS, evmChainId: 100 }],
    serviceEoa: { address: DEFAULT_EOA_ADDRESS },
  }),
  useServices: () => ({
    selectedService: { service_config_id: DEFAULT_SERVICE_CONFIG_ID },
    selectedAgentConfig: {
      middlewareHomeChainId: 'gnosis',
      evmHomeChainId: 100,
    },
  }),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: () => ({
    fundEntrySource: 'normal',
    setFundEntrySource: mockSetFundEntrySource,
  }),
}));
jest.mock('../../../../service/Fund', () => ({
  FundService: { fundAgent: jest.fn() },
}));
jest.mock('../../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));
jest.mock('../../../../components/custom-icons', () => ({
  LoadingOutlined: () => null,
  SuccessOutlined: () => null,
  WarningOutlined: () => null,
}));

const mockFundAgent = FundService.fundAgent as jest.Mock;
const onClose = jest.fn();

const confirmTransfer = (status: BalanceStatus['status'] = 'fresh') => (
  <ConfirmTransfer
    canTransfer={status !== 'never_read'}
    balanceStatus={makeBalanceStatus({ status })}
    fundsToTransfer={{ XDAI: { amount: 1.5 }, OLAS: { amount: 0 } }}
    onClose={onClose}
  />
);

const renderComponent = (status?: BalanceStatus['status']) =>
  render(confirmTransfer(status), { wrapper: createQueryClientWrapper() });

const getConfirmButton = () =>
  screen.getByRole('button', { name: 'Confirm Transfer' });

const confirmWithResult = async (
  result: ReturnType<typeof makeTransferResult>,
) => {
  mockFundAgent.mockResolvedValue(result);
  const view = renderComponent();
  await act(async () => {
    fireEvent.click(getConfirmButton());
  });
  return view;
};

describe('ConfirmTransfer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders the button without a card of its own, so it sits in the inputs card (row 214a)', () => {
    const { container } = renderComponent();
    expect(container.firstElementChild).toBe(getConfirmButton());
  });

  it('sends the entered amounts once on a double click', async () => {
    mockFundAgent.mockReturnValue(new Promise(() => {}));
    renderComponent();
    await act(async () => {
      const button = getConfirmButton();
      button.click();
      button.click();
    });

    expect(mockFundAgent).toHaveBeenCalledTimes(1);
    expect(mockFundAgent).toHaveBeenCalledWith({
      serviceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      funds: {
        gnosis: {
          [DEFAULT_SAFE_ADDRESS]: { [AddressZero]: '1500000000000000000' },
        },
      },
      requested: [
        {
          chain: MiddlewareChainMap.GNOSIS,
          token: AddressZero,
          symbol: 'XDAI',
          amount: '1.5',
        },
      ],
    });
    expect(
      screen.getByRole('heading', { level: 5, name: 'Transfer in Progress' }),
    ).toBeInTheDocument();
  });

  it.each<[TransferOutcome, string]>([
    ['sent', 'Transfer Complete!'],
    ['not_sent', 'Transfer Failed'],
    ['unknown', 'Couldn’t Confirm Transfer'],
  ])(
    'shows a %s result and passes it on when closed',
    async (outcome, title) => {
      await confirmWithResult(makeTransferResult({ outcome }));
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(mockUpdateBalances).toHaveBeenCalledTimes(1);

      fireEvent.click(document.querySelector('.ant-modal-close')!);
      expect(onClose).toHaveBeenCalledWith(outcome);
      expect(screen.queryByText(title)).not.toBeInTheDocument();
    },
  );

  it('leads to the Agent Wallet from an unconfirmed transfer', async () => {
    await confirmWithResult(makeTransferResult({ outcome: 'unknown' }));
    expect(screen.getByText('1.5 XDAI')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View Agent Wallet' }));
    expect(onClose).toHaveBeenCalledWith('unknown');
  });

  it('sends the same request again on Try Again', async () => {
    await confirmWithResult(makeTransferResult({ outcome: 'not_sent' }));
    mockFundAgent.mockResolvedValue(makeTransferResult());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    });
    expect(mockFundAgent).toHaveBeenCalledTimes(2);
    expect(mockFundAgent.mock.calls[1]).toEqual(mockFundAgent.mock.calls[0]);
    expect(screen.getByText('Transfer Complete!')).toBeInTheDocument();
    expect(mockSetFundEntrySource).toHaveBeenCalledTimes(1);
  });

  it('shows the gas window, which leads to Fund Pearl Wallet on its chain', async () => {
    await confirmWithResult(
      makeTransferResult({
        outcome: 'not_sent',
        ...makeInsufficientGasError({ chain: 'base' }),
      }),
    );
    expect(
      screen.getByText('Transfer Failed: Insufficient Balance'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fund Agent' }));
    expect(mockGoto).toHaveBeenCalledWith(PAGES.FundPearlWallet, {
      chain: 'base',
    });
  });

  it.each(['old', 'never_read'] as const)(
    'explains that it has to wait for %s balances, then sends the entered amounts',
    async (status) => {
      mockFundAgent.mockResolvedValue(makeTransferResult());
      const { rerender } = renderComponent(status);
      fireEvent.click(getConfirmButton());
      expect(screen.getByRole('tooltip')).toHaveTextContent('You can continue');
      expect(mockFundAgent).not.toHaveBeenCalled();

      rerender(confirmTransfer('fresh'));
      await act(async () => {
        fireEvent.click(getConfirmButton());
      });
      expect(mockFundAgent).toHaveBeenCalledTimes(1);
      expect(mockFundAgent.mock.calls[0][0].funds).toEqual({
        gnosis: {
          [DEFAULT_SAFE_ADDRESS]: { [AddressZero]: '1500000000000000000' },
        },
      });
    },
  );

  it('holds Try Again while the balances are old', async () => {
    const { rerender } = await confirmWithResult(
      makeTransferResult({ outcome: 'not_sent' }),
    );
    rerender(confirmTransfer('old'));
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(mockFundAgent).toHaveBeenCalledTimes(1);
  });
});
