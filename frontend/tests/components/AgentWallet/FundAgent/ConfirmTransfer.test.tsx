import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createElement, PropsWithChildren } from 'react';

import { ConfirmTransfer } from '../../../../components/AgentWallet/FundAgent/ConfirmTransfer';
import { MiddlewareChainMap } from '../../../../constants/chains';
import { PAGES } from '../../../../constants/pages';
import {
  useAgentFundingRequests,
  useBalanceAndRefillRequirementsContext,
  useBalanceContext,
  usePageState,
  useService,
  useServices,
} from '../../../../hooks';
import { FundService } from '../../../../service/Fund';
import {
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
  makeInsufficientGasError,
} from '../../../helpers/factories';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../hooks', () => ({
  useAgentFundingRequests: jest.fn(),
  useBalanceAndRefillRequirementsContext: jest.fn(),
  useBalanceContext: jest.fn(),
  useInsufficientGasModal: require('../../../../hooks/useInsufficientGasModal')
    .useInsufficientGasModal,
  usePageState: jest.fn(),
  useService: jest.fn(),
  useServices: jest.fn(),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../service/Fund', () => ({
  FundService: { fundAgent: jest.fn() },
}));

jest.mock('../../../../context/SupportModalProvider', () => ({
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
      styles?: { content?: React.CSSProperties };
    }) =>
      open ? (
        <div
          data-testid="transfer-state-modal"
          data-width={width}
          style={styles?.content}
        >
          {children}
        </div>
      ) : null,
  };
});

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../../../components/ui', () => {
  const {
    insufficientGasModalMock,
  } = require('../../../helpers/insufficientGasModalMock');
  return {
    InsufficientSignerGasModal: insufficientGasModalMock,
    TransactionFailed: jest.requireActual(
      '../../../../components/ui/TransactionFailed',
    ).TransactionFailed,
  };
});
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../../components/custom-icons', () => ({
  LoadingOutlined: () => <span data-testid="loading-icon" />,
  SuccessOutlined: () => <span data-testid="success-icon" />,
  WarningOutlined: () => <span data-testid="warning-icon" />,
}));

const mockUseServices = useServices as jest.Mock;
const mockUseService = useService as jest.Mock;
const mockUseAgentFundingRequests = useAgentFundingRequests as jest.Mock;
const mockUseBalanceAndRefillRequirementsContext =
  useBalanceAndRefillRequirementsContext as jest.Mock;
const mockUseBalanceContext = useBalanceContext as jest.Mock;
const mockUsePageState = usePageState as jest.Mock;
const mockFundAgent = FundService.fundAgent as jest.Mock;
const mockGoto = jest.fn();

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const Wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  Wrapper.displayName = 'QueryClientWrapper';
  return Wrapper;
};

const setupHappyPath = () => {
  mockUseServices.mockReturnValue({
    selectedService: { service_config_id: DEFAULT_SERVICE_CONFIG_ID },
    selectedAgentConfig: {
      middlewareHomeChainId: MiddlewareChainMap.GNOSIS,
      evmHomeChainId: 100,
    },
  });
  mockUseService.mockReturnValue({
    serviceSafes: [{ address: DEFAULT_SAFE_ADDRESS, evmChainId: 100 }],
    serviceEoa: { address: DEFAULT_EOA_ADDRESS },
  });
  mockUseAgentFundingRequests.mockReturnValue({ eoaTokenRequirements: {} });
  mockUseBalanceAndRefillRequirementsContext.mockReturnValue({
    refetch: jest.fn(),
  });
  mockUseBalanceContext.mockReturnValue({ updateBalances: jest.fn() });
  mockUsePageState.mockReturnValue({ goto: mockGoto });
};

const renderComponent = () =>
  render(
    <ConfirmTransfer
      canTransfer
      fundsToTransfer={{ XDAI: { amount: 1 } }}
      onSuccess={jest.fn()}
    />,
    { wrapper: createWrapper() },
  );

const clickConfirm = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Transfer' }));
  });
};

describe('ConfirmTransfer (Case 3 — Fund Agent)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupHappyPath();
  });

  it('renders the button without a card of its own, so it sits in the inputs card (row 214a)', () => {
    const { container } = renderComponent();
    expect(container.firstElementChild).toBe(
      screen.getByRole('button', { name: 'Confirm Transfer' }),
    );
  });

  it('renders the InsufficientSignerGasModal when fundAgent rejects with INSUFFICIENT_SIGNER_GAS', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(makeInsufficientGasError());

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(screen.getByTestId('insufficient-gas-modal')).toBeInTheDocument();
    });
    expect(screen.getByTestId('gas-modal-case')).toHaveTextContent(
      'fund-agent',
    );
    expect(screen.getByTestId('gas-modal-chain')).toHaveTextContent('gnosis');
    expect(screen.getByTestId('gas-modal-amount')).toHaveTextContent(
      '750000000000000000',
    );
    expect(
      screen.queryByTestId('transfer-state-modal'),
    ).not.toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('falls back to TransferFailed for non-gas errors (regression guard)', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(new Error('Network timeout'));

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(screen.getByText('Transfer Failed')).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId('insufficient-gas-modal'),
    ).not.toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('sets the failed-transfer title as a level-5 modal title (row 46n)', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(new Error('Network timeout'));

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 5, name: 'Transfer Failed' }),
      ).toBeInTheDocument();
    });
    consoleSpy.mockRestore();
  });

  it('sets the in-progress title as a level-5 modal title (row 46n)', async () => {
    mockFundAgent.mockReturnValue(new Promise(() => {}));

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 5, name: 'Transfer in Progress' }),
      ).toBeInTheDocument();
    });
  });

  it('sets the complete title as a level-5 modal title (row 46n)', async () => {
    mockFundAgent.mockResolvedValue(undefined);

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 5, name: 'Transfer Complete!' }),
      ).toBeInTheDocument();
    });
  });

  it('rows 151b, 151c: result modal is 460 wide with 32 px padding', async () => {
    mockFundAgent.mockReturnValue(new Promise(() => {}));

    renderComponent();
    await clickConfirm();

    const modal = await screen.findByTestId('transfer-state-modal');
    expect(modal).toHaveAttribute('data-width', '460');
    expect(modal).toHaveStyle({ padding: '32px' });
  });

  it('row 151d: result description uses the secondary text colour', async () => {
    mockFundAgent.mockResolvedValue(undefined);

    renderComponent();
    await clickConfirm();

    const description = await screen.findByText(
      'Funds transferred to the Agent wallet.',
    );
    expect(description).toHaveClass('ant-typography-secondary');
    expect(description).not.toHaveClass('text-neutral-tertiary');
  });

  it('rows 156a, 157a: failed actions are middle size, 12 px apart', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(new Error('Network timeout'));

    renderComponent();
    await clickConfirm();

    const tryAgain = await screen.findByRole('button', { name: 'Try Again' });
    const support = screen.getByRole('button', { name: 'Contact Support' });
    expect(tryAgain).not.toHaveClass('ant-btn-lg');
    expect(support).not.toHaveClass('ant-btn-lg');
    expect(tryAgain.parentElement).toHaveStyle({ gap: '12px' });
    consoleSpy.mockRestore();
  });

  it('row 156a: Close on the complete state is middle size', async () => {
    mockFundAgent.mockResolvedValue(undefined);

    renderComponent();
    await clickConfirm();

    expect(
      await screen.findByRole('button', { name: 'Close' }),
    ).not.toHaveClass('ant-btn-lg');
  });

  it('navigates to FundPearlWallet with the gas-error chain when Fund CTA is clicked', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(
      makeInsufficientGasError({
        chain: 'base',
        prefill_amount_wei: '2500000000000000',
      }),
    );

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(screen.getByTestId('insufficient-gas-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('gas-modal-fund'));

    expect(mockGoto).toHaveBeenCalledWith(PAGES.FundPearlWallet, {
      chain: 'base',
    });
    consoleSpy.mockRestore();
  });

  it('closes the gas modal without navigating when dismissed', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockFundAgent.mockRejectedValue(makeInsufficientGasError());

    renderComponent();
    await clickConfirm();

    await waitFor(() => {
      expect(screen.getByTestId('insufficient-gas-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('gas-modal-close'));

    expect(
      screen.queryByTestId('insufficient-gas-modal'),
    ).not.toBeInTheDocument();
    expect(mockGoto).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
