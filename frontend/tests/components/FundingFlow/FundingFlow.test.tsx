import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';

import {
  BACKUP_WALLET_CHANGED_DESCRIPTION,
  BACKUP_WALLET_REFUSED_DESCRIPTION,
  NO_VISIBLE_STEP_BANNER,
} from '../../../components/FundingFlow/constants';
import {
  FundingFlow,
  FundingFlowProps,
} from '../../../components/FundingFlow/FundingFlow';
import { ETHEREUM_TOKEN_CONFIG, TokenSymbolMap } from '../../../config/tokens';
import { CONFIRM_BACKUP_WALLET_MESSAGE } from '../../../constants/backupWallet';
import { EvmChainIdMap } from '../../../constants/chains';
import { COLOR } from '../../../constants/colors';
import { PAGES } from '../../../constants/pages';
import { SETUP_SCREEN } from '../../../constants/setupScreen';
import { mainTheme } from '../../../constants/theme';
import type { BackupWalletLinkAction } from '../../../hooks/useLinkBackupWallet';
import { FundingRequestService } from '../../../service/FundingRequest';
import { Address } from '../../../types/Address';
import { BackupOwnerErrorCode } from '../../../types/BackupWallet';
import {
  FundingRun,
  FundingRunPriceStop,
  FundingRunStep,
} from '../../../types/FundingRun';
import { copyToClipboard } from '../../../utils/copyToClipboard';
import { SafeCreationError } from '../../../utils/error';
import {
  FUNDING_RUN_BASE_USDC,
  FUNDING_RUN_NATIVE,
  FUNDING_RUN_POLYGON_OLAS,
  FUNDING_RUN_POLYGON_PUSD,
  makeFundingRun,
  makeFundingRunStep,
} from '../../helpers/factories';
import {
  mockUsePasswordLimiter,
  passwordLimiterOpen,
} from '../../helpers/passwordLimiterMock';
import { styledRulesOf } from '../../helpers/styledRules';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockCreate = jest.fn();
const mockRefreshQuote = jest.fn();
const mockRetry = jest.fn();
const mockCancel = jest.fn();
const mockCancelIfOnlyQuoted = jest.fn();
const mockRefetchRequirements = jest.fn();
const mockToggleSupportModal = jest.fn();
const mockMessageSuccess = jest.fn();
const mockMessageError = jest.fn();

const POLYGON_USDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
const SOURCES = {
  ethereum: [
    FUNDING_RUN_NATIVE,
    ETHEREUM_TOKEN_CONFIG[TokenSymbolMap.USDC]!.address as string,
  ],
  base: [FUNDING_RUN_NATIVE, FUNDING_RUN_BASE_USDC],
  optimism: [FUNDING_RUN_NATIVE, '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85'],
  polygon: [FUNDING_RUN_NATIVE, POLYGON_USDC],
  arbitrum_one: [
    FUNDING_RUN_NATIVE,
    '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  ],
  gnosis: [FUNDING_RUN_NATIVE],
  robinhood: [FUNDING_RUN_NATIVE],
};

type HookState = {
  activeRun: FundingRun | null;
  activeRunUnfetched?: boolean;
  activeRunError?: boolean;
  createPending?: boolean;
  refreshPending?: boolean;
  retryPending?: boolean;
  createError?: Error;
  createdRun?: FundingRun;
  sourcesLoading?: boolean;
  sourcesError?: boolean;
};
const mockRefetchActiveRun = jest.fn();
const mockRefreshPrice = jest.fn();
const mockRefetchSources = jest.fn();
const mockCreateReset = jest.fn();
let mockHookState: HookState = { activeRun: null };
const CREATE_ERROR = new Error('Failed to create the funding run');

jest.mock('../../../hooks/useFundingRun', () => ({
  useFundingRun: () => ({
    activeRun: mockHookState.activeRun,
    isActiveRunFetched: !mockHookState.activeRunUnfetched,
    isActiveRunError: !!mockHookState.activeRunError,
    refetchActiveRun: mockRefetchActiveRun,
    sources:
      mockHookState.sourcesLoading || mockHookState.sourcesError
        ? undefined
        : SOURCES,
    isSourcesLoading: !!mockHookState.sourcesLoading,
    isSourcesError: !!mockHookState.sourcesError,
    refetchSources: mockRefetchSources,
    createMutation: {
      mutate: mockCreate,
      reset: mockCreateReset,
      isPending: !!mockHookState.createPending,
      isError: !!mockHookState.createError,
      error: mockHookState.createError ?? null,
      data: mockHookState.createdRun,
    },
    refreshQuoteMutation: {
      mutate: mockRefreshQuote,
      mutateAsync: mockRefreshPrice,
      isPending: !!mockHookState.refreshPending,
    },
    retryMutation: {
      mutate: mockRetry,
      isPending: !!mockHookState.retryPending,
    },
    cancelMutation: { mutate: mockCancel, isPending: false },
    cancelIfOnlyQuoted: mockCancelIfOnlyQuoted,
  }),
}));

let mockMasterSafeChainIds: number[] = [];
let mockIsMasterWalletsFetched = true;
jest.mock('../../../hooks/useWallet', () => ({
  useMasterWalletContext: () => ({
    getMasterSafeOf: (chainId: number) =>
      mockMasterSafeChainIds.includes(chainId)
        ? { address: '0x5afe5afe5afe5afe5afe5afe5afe5afe5afe5afe' }
        : undefined,
    isFetched: mockIsMasterWalletsFetched,
  }),
}));

const mockGotoSetup = jest.fn();
jest.mock('../../../hooks/useSetup', () => ({
  useSetup: () => ({ goto: mockGotoSetup }),
}));

const mockGotoPage = jest.fn();
jest.mock('../../../hooks/usePageState', () => ({
  usePageState: () => ({ goto: mockGotoPage }),
}));

const mockLogEvent = jest.fn();
jest.mock('../../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ logEvent: mockLogEvent }),
}));

let mockRunLinkAction: BackupWalletLinkAction = { action: 'proceed' };
const mockLinkRunWallet = jest.fn();
const mockLinkAddress = jest.fn();
const mockRefetchBackupOwnerStatus = jest.fn();
let mockRunReplaceAction: BackupWalletLinkAction = { action: 'pickAnother' };
jest.mock('../../../hooks/useLinkBackupWallet', () => ({
  useBackupWalletLinkAction: (address?: string) => {
    mockLinkAddress(address);
    return {
      linkAction: mockRunLinkAction,
      replaceAction: mockRunReplaceAction,
      link: mockLinkRunWallet,
      refetchStatus: mockRefetchBackupOwnerStatus,
    };
  },
}));

const mockCheckPassword = jest.fn();
jest.mock('../../../hooks/useValidatePassword', () => ({
  useValidatePassword: () => ({
    isLoading: false,
    checkPassword: (password: string) => mockCheckPassword(password),
  }),
}));

jest.mock('../../../hooks/usePasswordLimiter', () => ({
  usePasswordLimiter: () => mockUsePasswordLimiter(),
}));

jest.mock('../../../hooks/useBalanceAndRefillRequirementsContext', () => ({
  useBalanceAndRefillRequirementsContext: () => ({
    refetch: mockRefetchRequirements,
  }),
}));

jest.mock('../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: mockToggleSupportModal }),
}));

jest.mock('../../../context/MessageProvider', () => ({
  useMessageApi: () => ({
    success: mockMessageSuccess,
    error: mockMessageError,
  }),
}));

jest.mock('../../../components/ui/AgentSetupCompleteModal', () => ({
  AgentSetupCompleteModal: () => <div>Setup Complete</div>,
}));

jest.mock('../../../service/FundingRequest', () => ({
  FundingRequestService: { submit: jest.fn() },
}));

jest.mock('../../../utils/copyToClipboard', () => ({
  copyToClipboard: jest.fn(),
}));

const mockSubmit = FundingRequestService.submit as jest.Mock;
const mockCopyToClipboard = copyToClipboard as jest.Mock;
const mockOnTransferCompleted = jest.fn();

const ONBOARD_PROPS: FundingFlowProps = {
  mode: 'onboard',
  serviceConfigId: 'sc-1',
  backupOwner: '0x1111111111111111111111111111111111111111',
  destinationChain: 'polygon',
  onBack: jest.fn(),
  onTransferCompleted: mockOnTransferCompleted,
};

const renderFlow = (props: Partial<FundingFlowProps> = {}) =>
  render(
    <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
  );

const processingRun = (overrides: Partial<FundingRun> = {}) => {
  const base = makeFundingRun();
  return makeFundingRun({
    status: 'PROCESSING',
    steps: base.steps.map((step) => {
      if (step.id === 'receive') {
        return { ...step, status: 'DONE', finished_at: 1790592100 };
      }
      if (step.id === 'bridge') return { ...step, status: 'PROCESSING' };
      return step;
    }),
    ...overrides,
  });
};

/** A run whose only step is the hidden Safe step, as in the Safe-only onboard run. */
const hiddenStepRun = (
  runOverrides: Partial<FundingRun> = {},
  stepOverrides: Partial<FundingRunStep> = {},
) =>
  makeFundingRun({
    quote: null,
    to_receive: [],
    steps: [
      makeFundingRunStep({
        id: 'safe',
        kind: 'SAFE_AND_TRANSFER',
        token: null,
        amount: null,
        visible: false,
        ...stepOverrides,
      }),
    ],
    ...runOverrides,
  });

/** A run some of whose deposit has arrived: it holds the user's funds. */
const partlyFundedRun = (overrides: Partial<FundingRun> = {}) =>
  makeFundingRun({
    quote: {
      ...makeFundingRun().quote!,
      received_amount: '4000000',
      outstanding_amount: '11000000',
    },
    ...overrides,
  });

beforeEach(() => {
  jest.resetAllMocks();
  mockUsePasswordLimiter.mockReturnValue(passwordLimiterOpen());
  mockHookState = { activeRun: null };
  mockMasterSafeChainIds = [EvmChainIdMap.Polygon];
  mockIsMasterWalletsFetched = true;
  mockCancelIfOnlyQuoted.mockResolvedValue(true);
  mockRunLinkAction = { action: 'proceed' };
  mockCreateReset.mockImplementation(() => {
    mockHookState = { ...mockHookState, createError: undefined };
  });
});

describe('FundingFlow — selection', () => {
  it('lists the backend source chains, with "Other chain" last', () => {
    renderFlow();

    const labels = screen
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
      .filter((label) => label && label !== 'Back');
    expect(labels).toEqual([
      'Ethereum',
      'Base',
      'Optimism',
      'Polygon',
      'Arbitrum',
      'Gnosis',
      'Robinhood',
      'Other chain',
    ]);
    expect(screen.queryByText(/Celo|Solana/)).not.toBeInTheDocument();
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it('offers only xDAI on Gnosis and only ETH on Robinhood', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Gnosis/ }));
    expect(screen.getByRole('button', { name: /XDAI/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /USDC/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Robinhood/ }));
    expect(screen.getByRole('button', { name: /ETH/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /USDC/ })).toBeNull();
  });

  it('creates an onboarding run when a token is picked, with no confirm step', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    expect(mockCreate).toHaveBeenCalledWith(
      {
        mode: 'onboard',
        source: { chain: 'base', token: FUNDING_RUN_BASE_USDC },
        destination: { chain: 'polygon' },
        service_config_id: 'sc-1',
        backup_owner: '0x1111111111111111111111111111111111111111',
      },
      expect.anything(),
    );
    expect(screen.queryByRole('button', { name: /confirm/i })).toBeNull();
  });

  it('sends deposit targets in deposit mode', () => {
    const depositAmounts = { [FUNDING_RUN_NATIVE]: '5000000000000000000' };
    renderFlow({
      mode: 'deposit',
      depositAmounts,
    } as Partial<FundingFlowProps>);
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    expect(mockCreate).toHaveBeenCalledWith(
      {
        mode: 'deposit',
        source: { chain: 'base', token: FUNDING_RUN_BASE_USDC },
        destination: { chain: 'polygon' },
        deposit_amounts: depositAmounts,
      },
      expect.anything(),
    );
  });

  const tokenLabels = () =>
    screen
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
      .filter((label) => label && !['Back', 'Change'].includes(label));

  it('offers the single required token on its own chain only', () => {
    renderFlow({
      fallbackToReceive: [
        { symbol: 'pUSD', amount: 10, address: FUNDING_RUN_POLYGON_PUSD },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'pUSD', 'Other token']);

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    expect(tokenLabels()).toEqual(['ETH', 'USDC', 'Other token']);
  });

  it('offers no extra token while the destination chain has no Master Safe', () => {
    mockMasterSafeChainIds = [];
    renderFlow({
      fallbackToReceive: [
        { symbol: 'pUSD', amount: 10, address: FUNDING_RUN_POLYGON_PUSD },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it('waits for the Master Safe check before listing tokens, so none pops in late', () => {
    mockIsMasterWalletsFetched = false;
    const props = {
      fallbackToReceive: [
        { symbol: 'pUSD', amount: 10, address: FUNDING_RUN_POLYGON_PUSD },
      ],
    } as Partial<FundingFlowProps>;
    const { rerender } = renderFlow(props);

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(screen.queryByRole('button', { name: 'Other token' })).toBeNull();

    mockIsMasterWalletsFetched = true;
    rerender(
      <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
    );
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'pUSD', 'Other token']);
  });

  it('offers no extra token for an onboarding requirement with no address', () => {
    renderFlow({ fallbackToReceive: [{ symbol: 'pUSD', amount: 10 }] });

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it('lists tokens when the destination chain has no EVM chain id', () => {
    renderFlow({ destinationChain: 'solana' });

    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    expect(tokenLabels()).toEqual(['ETH', 'USDC', 'Other token']);
  });

  it('offers no extra token when more than one token is required', () => {
    renderFlow({
      fallbackToReceive: [
        { symbol: 'pUSD', amount: 10, address: FUNDING_RUN_POLYGON_PUSD },
        { symbol: 'OLAS', amount: 40, address: FUNDING_RUN_POLYGON_OLAS },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it('offers no extra token when more than one deposit amount is non-zero', () => {
    renderFlow({
      mode: 'deposit',
      depositAmounts: {
        [FUNDING_RUN_POLYGON_PUSD]: '10000000',
        [FUNDING_RUN_POLYGON_OLAS]: '1000000000000000000',
      },
    } as Partial<FundingFlowProps>);

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it.each([
    ['a listed token in another case', POLYGON_USDC.toLowerCase()],
    ['the native token', FUNDING_RUN_NATIVE],
  ])('lists a required deposit token once when it is %s', (_name, token) => {
    renderFlow({
      mode: 'deposit',
      depositAmounts: { [token]: '1000000' },
    } as Partial<FundingFlowProps>);

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it('lists a required token that is already offered once', () => {
    renderFlow({
      fallbackToReceive: [
        { symbol: 'POL', amount: 10, address: FUNDING_RUN_NATIVE },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    expect(tokenLabels()).toEqual(['POL', 'USDC', 'Other token']);
  });

  it('creates the run with the required token, taken from deposit amounts in deposit mode', () => {
    const depositAmounts = {
      [FUNDING_RUN_POLYGON_PUSD]: '10000000',
      [FUNDING_RUN_POLYGON_OLAS]: '0',
    };
    renderFlow({
      mode: 'deposit',
      depositAmounts,
    } as Partial<FundingFlowProps>);

    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    fireEvent.click(screen.getByRole('button', { name: /pUSD/ }));

    expect(mockCreate).toHaveBeenCalledWith(
      {
        mode: 'deposit',
        source: { chain: 'polygon', token: FUNDING_RUN_POLYGON_PUSD },
        destination: { chain: 'polygon' },
        deposit_amounts: depositAmounts,
      },
      expect.anything(),
    );
  });

  it('shows "Getting a quote" while the run is being created', () => {
    mockHookState = { activeRun: null, createPending: true };
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    expect(screen.getByText('Getting a quote')).toBeInTheDocument();
  });
});

describe('FundingFlow — failures around the run', () => {
  it('shows a failed create as a quote failure, and Retry recreates the same selection', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    expect(mockCreate).toHaveBeenCalledTimes(1);

    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[1][0]).toEqual(mockCreate.mock.calls[0][0]);
  });

  it('shows a refused required token as a quote failure, and Retry re-posts that token', () => {
    const props = {
      fallbackToReceive: [
        { symbol: 'pUSD', amount: 10, address: FUNDING_RUN_POLYGON_PUSD },
      ],
    } as Partial<FundingFlowProps>;
    const { rerender } = renderFlow(props);
    fireEvent.click(screen.getByRole('button', { name: /Polygon/ }));
    fireEvent.click(screen.getByRole('button', { name: /pUSD/ }));

    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(
      <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
    );
    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[1][0].source).toEqual({
      chain: 'polygon',
      token: FUNDING_RUN_POLYGON_PUSD,
    });
  });

  it('shows why a create failed, in a toast and in the failed panel', () => {
    const error = new Error('Invalid deposit amounts.');
    mockCreate.mockImplementation((_request, options) =>
      options.onError(error),
    );
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    expect(mockMessageError).toHaveBeenCalledWith('Invalid deposit amounts.');

    mockHookState = { activeRun: null, createError: error };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(screen.getByText('Invalid deposit amounts.')).toBeInTheDocument();
    expect(
      screen.queryByText('Check your connection and try again.'),
    ).toBeNull();
  });

  it('shows the live run found after a failed create instead of the failure', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();

    // The refetch after the error surfaces the run that blocked the create.
    const live = makeFundingRun({
      id: 'fr-live-after-409',
      source: {
        ...makeFundingRun().source,
        deposit_address: '0x2222222222222222222222222222222222222222',
      },
    });
    mockHookState = { activeRun: live, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.queryByText("Couldn't get a quote")).toBeNull();
    expect(
      screen.getByText('0x2222222222222222222222222222222222222222'),
    ).toBeInTheDocument();
  });

  it('returns to chain selection once the live run behind a failed create goes away', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(mockCreateReset).not.toHaveBeenCalled();

    mockHookState = {
      activeRun: makeFundingRun({ id: 'fr-live-behind-409' }),
      createError: CREATE_ERROR,
    };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(mockCreateReset).toHaveBeenCalledTimes(1);

    mockHookState = { ...mockHookState, activeRun: null };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Getting a quote')).toBeNull();
    expect(screen.queryByText("Couldn't get a quote")).toBeNull();
  });

  it('still shows a new create failure after an earlier one was cleared', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    mockHookState = {
      activeRun: makeFundingRun({ id: 'fr-live-then-gone' }),
      createError: CREATE_ERROR,
    };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    mockHookState = { ...mockHookState, activeRun: null };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    fireEvent.click(screen.getByRole('button', { name: /Optimism/ }));
    fireEvent.click(screen.getByRole('button', { name: /ETH/ }));
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('shows the failure when a Change create fails and cancels the run on screen', () => {
    const shown = makeFundingRun({ id: 'fr-replaced-by-change' });
    mockHookState = { activeRun: shown };
    const { rerender } = renderFlow();
    const [, changeToken] = screen.getAllByRole('button', { name: 'Change' });
    fireEvent.click(changeToken);
    fireEvent.click(screen.getByRole('button', { name: /ETH/ }));

    mockHookState = { activeRun: shown, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(mockCreateReset).toHaveBeenCalledTimes(1);

    // The refetch finds the old run cancelled by the failed create.
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('clears a failed create on Change, so the next selection starts clean', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Change' })[0]);
    expect(mockCreateReset).toHaveBeenCalledTimes(1);

    mockHookState = { activeRun: null };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    fireEvent.click(screen.getByRole('button', { name: /Optimism/ }));
    fireEvent.click(screen.getByRole('button', { name: /ETH/ }));

    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[1][0].source.chain).toBe('optimism');
    expect(screen.getByText('Getting a quote')).toBeInTheDocument();
  });

  it('says the status may be stale when a poll fails with a run on screen', () => {
    mockHookState = { activeRun: makeFundingRun(), activeRunError: true };
    renderFlow();

    expect(
      screen.getByText('Connection lost. Showing the last known status.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Waiting for your transfer')).toBeInTheDocument();
  });

  it('tells the user when the retry request itself fails', () => {
    mockRetry.mockImplementation((_id, options) =>
      options.onError(new Error('Funding run failed. Please check the logs.')),
    );
    const run = processingRun();
    mockHookState = {
      activeRun: {
        ...run,
        status: 'FAILED',
        error: { step_id: 'bridge', message: 'Step failed.' },
      },
    };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockMessageError).toHaveBeenCalledWith(
      'Funding run failed. Please check the logs.',
    );
  });

  it('tells the user when a quote refresh fails', () => {
    mockRefreshQuote.mockImplementation((_id, options) =>
      options.onError(
        new Error('Funding run conflicts with the current run state.'),
      ),
    );
    mockHookState = { activeRun: makeFundingRun({ status: 'QUOTE_FAILED' }) };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockMessageError).toHaveBeenCalledWith(
      'Funding run conflicts with the current run state.',
    );
  });

  it('shows neither selection nor a run until the active-run check finishes', () => {
    mockHookState = { activeRun: null, activeRunUnfetched: true };
    renderFlow();

    expect(
      screen.queryByText('Select the preferred chain to send funds from:'),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /Base/ })).toBeNull();
  });

  it('does not offer a new selection when the active run could not be checked', () => {
    mockHookState = { activeRun: null, activeRunError: true };
    renderFlow();

    expect(
      screen.getByText("Couldn't check your funding status."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Select the preferred chain to send funds from:'),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRefetchActiveRun).toHaveBeenCalled();
  });

  it('treats a cancelled run as no run', () => {
    mockHookState = { activeRun: makeFundingRun({ status: 'CANCELLED' }) };
    renderFlow();

    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it.each([
    ['another mode', { mode: 'signer_gas' }],
    [
      'another chain',
      { destination: { chain: 'gnosis', wallet: 'master_safe' } },
    ],
    ['another agent', { service_config_id: 'sc-other' }],
  ] as const)(
    'discards a quoted run for %s, so this flow starts its own',
    (_label, overrides) => {
      mockHookState = {
        activeRun: makeFundingRun({ status: 'QUOTE_FAILED', ...overrides }),
      };
      renderFlow();

      expect(
        screen.getByText('Select the preferred chain to send funds from:'),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Base/ }));
      fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
      expect(mockCreate).toHaveBeenCalled();
    },
  );

  it('offers Change, not Cancel, on its own waiting run', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    expect(screen.getAllByRole('button', { name: 'Change' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it("shows another agent's partly funded run read-only, so it finishes", () => {
    mockHookState = {
      activeRun: partlyFundedRun({ service_config_id: 'sc-other' }),
    };
    renderFlow();

    expect(
      screen.getByText(
        'This transfer is funding another agent. Finish it before funding this one.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
  });

  it("labels another mode's partly funded run as a transfer in progress", () => {
    mockHookState = { activeRun: partlyFundedRun({ mode: 'deposit' }) };
    renderFlow();

    expect(
      screen.getByText(
        'Another transfer is in progress. Finish it before starting a new one.',
      ),
    ).toBeInTheDocument();
  });

  it('offers no Change or Back on its own run once funds have arrived', () => {
    mockHookState = { activeRun: partlyFundedRun() };
    renderFlow();

    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
  });

  it.each([
    ['deposit', { depositAmounts: { [FUNDING_RUN_NATIVE]: '1' } }],
    ['signer_gas', {}],
  ] as const)(
    "handles another chain's run in a %s host: discards it quoted, labels it started",
    (mode, extra) => {
      const props = { mode, ...extra } as Partial<FundingFlowProps>;
      const otherChain = {
        mode,
        destination: { chain: 'gnosis', wallet: 'master_safe' },
      } as const;
      mockHookState = { activeRun: makeFundingRun(otherChain) };
      const { unmount } = renderFlow(props);
      expect(
        screen.getByText('Select the preferred chain to send funds from:'),
      ).toBeInTheDocument();
      unmount();

      mockHookState = { activeRun: partlyFundedRun(otherChain) };
      renderFlow(props);
      expect(
        screen.getByText(
          'Another transfer is in progress. Finish it before starting a new one.',
        ),
      ).toBeInTheDocument();
    },
  );

  it("doesn't show a run's success once the host switches to another agent", () => {
    const live = makeFundingRun({ id: 'fr-agent-a' });
    mockHookState = { activeRun: live };
    const { rerender } = renderFlow();

    mockHookState = { activeRun: { ...live, status: 'COMPLETED' } };
    rerender(<FundingFlow {...ONBOARD_PROPS} serviceConfigId="sc-2" />);

    expect(screen.queryByText('Setup Complete')).toBeNull();
  });

  it("never shows another agent's success, even after seeing its run live", () => {
    const live = partlyFundedRun({
      id: 'fr-other-agent',
      service_config_id: 'sc-other',
    });
    mockHookState = { activeRun: live };
    const { rerender } = renderFlow();

    mockHookState = { activeRun: { ...live, status: 'COMPLETED' } };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.queryByText('Setup Complete')).toBeNull();
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it('explains why tokens cannot be picked when there is nothing to deposit', () => {
    renderFlow({
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>);
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));

    expect(
      screen.getByText(
        'There is nothing to deposit. Go back and enter the amounts first.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /USDC/ })).toBeDisabled();
  });

  it('offers no Change on a deposit run when the host has no amounts to resend', () => {
    mockHookState = { activeRun: makeFundingRun({ mode: 'deposit' }) };
    renderFlow({
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>);

    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
  });
});

describe('FundingFlow — "To receive"', () => {
  it("shows the run's net delivery", () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow({ fallbackToReceive: [{ symbol: 'OLAS', amount: 999 }] });

    expect(screen.getByText('To receive on')).toBeInTheDocument();
    expect(screen.getByText('6.00 POL')).toBeInTheDocument();
    expect(screen.getByText('40.00 OLAS')).toBeInTheDocument();
    expect(screen.getByText('10.00 pUSD')).toBeInTheDocument();
    expect(screen.queryByText('999.00 OLAS')).toBeNull();
  });

  it("shows the entry point's requirement before a run exists, skipping zero amounts", () => {
    renderFlow({
      fallbackToReceive: [
        { symbol: 'POL', amount: 15 },
        { symbol: 'OLAS', amount: 0 },
      ],
    });

    expect(screen.getByText('15.00 POL')).toBeInTheDocument();
    expect(screen.queryByText(/OLAS/)).toBeNull();
  });

  it('keeps the same token order when the run replaces the requirement', () => {
    const fallbackToReceive = [
      { symbol: 'pUSD', amount: 10 },
      { symbol: 'POL', amount: 6 },
      { symbol: 'OLAS', amount: 40 },
    ];
    const tokenOrder = () =>
      screen
        .getAllByText(/^\d+\.\d{2} \w+$/)
        .map((node) => node.textContent?.split(' ')[1]);

    const { rerender } = renderFlow({ fallbackToReceive });
    expect(tokenOrder()).toEqual(['OLAS', 'POL', 'pUSD']);

    mockHookState = { activeRun: makeFundingRun() };
    rerender(
      <FundingFlow {...ONBOARD_PROPS} fallbackToReceive={fallbackToReceive} />,
    );
    expect(tokenOrder()).toEqual(['OLAS', 'POL', 'pUSD']);
  });

  it('marks the amount of a token the app does not know instead of leaving it blank', () => {
    mockHookState = {
      activeRun: makeFundingRun({
        to_receive: [
          {
            token: '0x9999999999999999999999999999999999999999',
            symbol: 'NEW',
            amount: '1000',
          },
        ],
      }),
    };
    renderFlow();

    expect(screen.getByText('Some NEW')).toBeInTheDocument();
  });

  it('labels a token whose symbol the middleware could not read', () => {
    mockHookState = {
      activeRun: makeFundingRun({
        to_receive: [
          {
            token: '0x9999999999999999999999999999999999999999',
            symbol: null,
            amount: '1000',
          },
          {
            token: '0x8888888888888888888888888888888888888888',
            symbol: null,
            amount: '2000',
          },
        ],
      }),
    };
    renderFlow();

    expect(screen.getAllByText('Some token')).toHaveLength(2);
  });

  const toReceiveHeader = () =>
    screen.getByText('To receive on').parentElement?.textContent;

  it('still names the destination chain when nothing is left to receive', () => {
    mockHookState = { activeRun: makeFundingRun({ to_receive: [] }) };
    renderFlow();

    expect(toReceiveHeader()).toBe('To receive onPolygon');
    expect(screen.queryByText(/^\d[\d.]* \S+$/)).toBeNull();
  });

  it.each([
    ['onboard', {}],
    ['deposit', { depositAmounts: { [FUNDING_RUN_NATIVE]: '1' } }],
    ['signer_gas', {}],
  ])(
    'names the destination chain in %s mode, from the run once it exists',
    (mode, extra) => {
      const props = {
        mode,
        ...extra,
        destinationChain: 'polygon',
        fallbackToReceive: [{ symbol: 'POL', amount: 1 }],
      } as Partial<FundingFlowProps>;
      const { rerender } = renderFlow(props);
      expect(toReceiveHeader()).toBe('To receive onPolygon');

      // A started run for another destination is shown, so its chain wins.
      mockHookState = {
        activeRun: partlyFundedRun({
          mode: mode as FundingRun['mode'],
          destination: { chain: 'gnosis', wallet: 'master_safe' },
        }),
      };
      rerender(
        <FundingFlow
          {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)}
        />,
      );
      expect(toReceiveHeader()).toBe('To receive onGnosis');
    },
  );

  it('puts the chain line and the tokens on one wrapping row, 12px apart (rows 123b, 123c)', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    const row = screen.getByText('To receive on').parentElement
      ?.parentElement as HTMLElement;
    expect(row).not.toHaveClass('ant-flex-vertical');
    expect(row).toHaveClass('ant-flex-wrap-wrap');
    expect(row).toHaveStyle({ gap: '12px' });
    expect(row).toContainElement(screen.getByText('6.00 POL'));
  });

  it('separates the tokens with a 3px dot (row 123d)', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    expect(screen.queryByText('•')).toBeNull();
    const separator = screen.getByText('6.00 POL').parentElement
      ?.previousElementSibling as HTMLElement;
    const style = getComputedStyle(separator);
    expect(style.width).toBe('3px');
    expect(style.height).toBe('3px');
    expect(style.borderRadius).toBe('50%');
  });
});

describe('FundingFlow — quote and deposit address', () => {
  it('renders the quote and the address together, and resumes an existing run on mount', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    expect(screen.getByText('Waiting for your transfer')).toBeInTheDocument();
    expect(screen.getByText('15.00')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Send funds from your external wallet on Base chain to the wallet address below.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(makeFundingRun().source.deposit_address),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Select the preferred chain to send funds from:'),
    ).toBeNull();
  });

  it('copies the deposit address and confirms it', async () => {
    mockCopyToClipboard.mockResolvedValue(undefined);
    const run = makeFundingRun();
    mockHookState = { activeRun: run };
    renderFlow();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
    });

    expect(mockCopyToClipboard).toHaveBeenCalledWith(
      run.source.deposit_address,
    );
    expect(mockMessageSuccess).toHaveBeenCalledWith('Address copied!');
  });

  it('says so when the address could not be copied', async () => {
    mockCopyToClipboard.mockRejectedValue(new Error('denied'));
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
    });

    expect(mockMessageSuccess).not.toHaveBeenCalled();
    expect(mockMessageError).toHaveBeenCalledWith(
      "Couldn't copy the address. Please copy it manually.",
    );
  });

  it('says funds on another chain "might" be lost, never "will"', () => {
    mockHookState = { activeRun: makeFundingRun() };
    const { container } = renderFlow();

    expect(
      screen.getByText('Funds sent on another chain might be lost.'),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/will be lost/);
  });

  const exactRun = (overrides: Partial<FundingRun> = {}) =>
    makeFundingRun({
      source: {
        chain: 'polygon',
        token: FUNDING_RUN_POLYGON_PUSD,
        symbol: 'pUSD',
        decimals: 6,
        deposit_address: '0x5afe5afe5afe5afe5afe5afe5afe5afe5afe5afe',
      },
      quote: {
        ...makeFundingRun().quote!,
        required_amount: '10000000',
        outstanding_amount: '10000000',
        exact: true,
      },
      to_receive: [
        { token: FUNDING_RUN_POLYGON_PUSD, symbol: 'pUSD', amount: '10000000' },
      ],
      steps: [
        makeFundingRunStep({
          token: FUNDING_RUN_POLYGON_PUSD,
          amount: '10000000',
        }),
      ],
      ...overrides,
    });

  it('shows an exact amount with no quote countdown or buffer note', () => {
    jest.useFakeTimers();
    try {
      mockHookState = { activeRun: exactRun() };
      renderFlow();

      expect(screen.getByText('10.00')).toBeInTheDocument();
      expect(
        screen.getByText('0x5afe5afe5afe5afe5afe5afe5afe5afe5afe5afe'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Quote update in/)).toBeNull();
      expect(
        screen.queryByRole('button', { name: /Refresh quote/ }),
      ).toBeNull();

      const amountRow = screen.getByText('pUSD', {
        selector: '.text-lg',
      }).parentElement!;
      amountRow
        .querySelectorAll('*')
        .forEach((element) => fireEvent.mouseEnter(element));
      // Longer than the tooltip's open delay.
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(screen.queryByText(/Includes extra/)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  const hoverBufferIcon = () => {
    const icon = screen.getByText('USDC', {
      selector: '.text-lg',
    }).parentElement!.nextElementSibling!;
    expect(icon.tagName.toLowerCase()).toBe('svg');
    fireEvent.mouseEnter(icon);
  };

  it('explains the buffer and names the coin that unused funds arrive in', async () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    expect(screen.getByText(/Quote update in/)).toBeInTheDocument();
    hoverBufferIcon();

    expect(
      await screen.findByText(
        'Includes extra for possible price changes. Unused funds should arrive in your Pearl Wallet as POL.',
      ),
    ).toBeInTheDocument();
  });

  it('names USDC when unused funds arrive as USDC', async () => {
    const run = makeFundingRun();
    mockHookState = {
      activeRun: { ...run, quote: { ...run.quote!, leftover_symbol: 'USDC' } },
    };
    renderFlow();
    hoverBufferIcon();

    expect(
      await screen.findByText(/should arrive in your Pearl Wallet as USDC\./),
    ).toBeInTheDocument();
  });

  it('shows a single received row and the success state for a completed exact run', () => {
    mockHookState = {
      activeRun: exactRun({
        id: 'fr-exact-done',
        status: 'COMPLETED',
        steps: [
          makeFundingRunStep({
            token: FUNDING_RUN_POLYGON_PUSD,
            amount: '10000000',
            status: 'DONE',
            finished_at: 1790592300,
          }),
        ],
      }),
    };
    renderFlow();

    expect(screen.getAllByText(/^Received /)).toHaveLength(1);
    expect(screen.getByText('Received 10.00 pUSD')).toBeInTheDocument();
    expect(screen.getByText('Your agent is ready!')).toBeInTheDocument();
  });

  it('shows no address before the first quote lands', () => {
    mockHookState = { activeRun: makeFundingRun({ quote: null }) };
    renderFlow();

    expect(screen.getByText('Getting a quote')).toBeInTheDocument();
    expect(
      screen.queryByText(makeFundingRun().source.deposit_address),
    ).toBeNull();
  });

  it('counts down to the next quote and refreshes on click', () => {
    jest.useFakeTimers();
    try {
      const now = 1_790_592_000;
      jest.setSystemTime(now * 1000);
      mockHookState = {
        activeRun: makeFundingRun({
          quote: { ...makeFundingRun().quote!, next_refresh_at: now + 162 },
        }),
      };
      renderFlow();
      expect(screen.getByText(/Quote update in 2:42/)).toBeInTheDocument();

      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(screen.getByText(/Quote update in 2:40/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Refresh quote/ }));
      expect(mockRefreshQuote).toHaveBeenCalledWith(
        makeFundingRun().id,
        expect.anything(),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows a partial receipt and the reduced outstanding amount', () => {
    mockHookState = {
      activeRun: makeFundingRun({
        quote: {
          ...makeFundingRun().quote!,
          received_amount: '4000000',
          outstanding_amount: '11000000',
        },
      }),
    };
    renderFlow();

    expect(screen.getByText('4.00 USDC received')).toBeInTheDocument();
    expect(screen.getByText('11.00')).toBeInTheDocument();
  });

  it('shows small amounts to about 4 significant digits instead of rounding them up to 0.01', () => {
    mockHookState = {
      activeRun: makeFundingRun({
        source: {
          ...makeFundingRun().source,
          token: FUNDING_RUN_NATIVE,
          symbol: 'ETH',
          decimals: 18,
        },
        destination: { chain: 'base', wallet: 'master_safe' },
        quote: {
          required_amount: '1000000000000000',
          received_amount: '260000000000000',
          outstanding_amount: '740000000000000',
          quoted_at: 1790592071,
          next_refresh_at: 1790592251,
          leftover_symbol: 'ETH',
          exact: false,
        },
        to_receive: [
          {
            token: FUNDING_RUN_NATIVE,
            symbol: 'ETH',
            amount: '740000000000000',
          },
        ],
      }),
    };
    renderFlow();

    expect(screen.getByText('0.00074')).toBeInTheDocument();
    expect(screen.getByText('0.00026 ETH received')).toBeInTheDocument();
    expect(screen.getByText('0.00074 ETH')).toBeInTheDocument();
    expect(screen.queryByText(/0\.01/)).toBeNull();
  });

  it("shows the middleware's quote failure message as the title, once, above the app's advice", () => {
    mockHookState = {
      activeRun: makeFundingRun({
        status: 'QUOTE_FAILED',
        quote_message: "Couldn't get a quote",
      }),
    };
    renderFlow();

    expect(screen.getAllByText("Couldn't get a quote")).toHaveLength(1);
    expect(
      screen.getByText('Check your connection and try again.'),
    ).toBeInTheDocument();
  });

  it("shows an onboarding run's undeliverable-token reason without the connection advice", () => {
    mockHookState = {
      activeRun: makeFundingRun({
        status: 'QUOTE_FAILED',
        quote_message: "OLAS can't be delivered to Gnosis yet",
      }),
    };
    renderFlow();

    expect(
      screen.getByText("OLAS can't be delivered to Gnosis yet"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Couldn't get a quote")).toBeNull();
    expect(
      screen.queryByText('Check your connection and try again.'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('shows the quote failure with Retry and Contact Support', () => {
    mockHookState = { activeRun: makeFundingRun({ status: 'QUOTE_FAILED' }) };
    renderFlow();

    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRefreshQuote).toHaveBeenCalledWith(
      makeFundingRun().id,
      expect.anything(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Contact Support' }));
    expect(mockToggleSupportModal).toHaveBeenCalled();
  });

  it('Change on the token recreates the run with the new selection', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();

    const [, changeToken] = screen.getAllByRole('button', { name: 'Change' });
    fireEvent.click(changeToken);
    fireEvent.click(screen.getByRole('button', { name: /ETH/ }));

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        source: { chain: 'base', token: FUNDING_RUN_NATIVE },
      }),
      expect.anything(),
    );
  });
});

describe('FundingFlow — progress', () => {
  it('hides the Change controls once processing starts', () => {
    mockHookState = { activeRun: processingRun() };
    renderFlow();

    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    expect(screen.getByText('Setting up your agent')).toBeInTheDocument();
    expect(screen.getByText('Moving funds to Polygon')).toBeInTheDocument();
  });

  it.each([false, true])(
    'shows the setup line, without a slow note, while a run with no visible step processes (is_slow: %s)',
    (isSlow) => {
      mockHookState = {
        activeRun: hiddenStepRun({ status: 'PROCESSING' }, { is_slow: isSlow }),
      };
      renderFlow();

      expect(screen.getByText(NO_VISIBLE_STEP_BANNER)).toBeInTheDocument();
      expect(screen.queryByText('Taking longer than usual...')).toBeNull();
    },
  );

  it('logs finished visible steps newest-first with Details links', () => {
    const run = processingRun();
    mockHookState = {
      activeRun: {
        ...run,
        steps: run.steps.map((step) => {
          if (step.id === 'bridge') {
            return {
              ...step,
              status: 'DONE',
              finished_at: 1790592200,
              explorer_link: 'https://polygonscan.com/tx/0xbridge',
            };
          }
          if (step.id === 'native') return { ...step, status: 'PROCESSING' };
          if (step.id === 'safe') {
            return { ...step, status: 'DONE', finished_at: 1790592999 };
          }
          return step;
        }),
      },
    };
    renderFlow();

    const rows = screen.getAllByText(/^(Received|Moved|Got) /);
    expect(rows.map((row) => row.textContent)).toEqual([
      'Moved 14.80 USDC to Polygon',
      'Received 15.00 USDC',
    ]);
    expect(screen.getByRole('link', { name: /Details/ })).toHaveAttribute(
      'href',
      'https://polygonscan.com/tx/0xbridge',
    );
    expect(screen.getByRole('link', { name: /Details/ })).toHaveClass(
      'text-sm',
    );
    expect(screen.getByText('Getting POL')).toBeInTheDocument();
  });

  /** The banner holding `text`: its nearest ancestor drawing a top line. */
  const findBanner = (text: string) =>
    screen
      .getAllByText(text)
      .map((element) => {
        let node: HTMLElement | null = element;
        while (node && !getComputedStyle(node).borderTop) {
          node = node.parentElement;
        }
        return node;
      })
      .find(Boolean);

  it.each([
    {
      tone: 'brand',
      makeRun: () => processingRun(),
      text: 'Moving funds to Polygon',
      border: '#ECDCF9',
    },
    {
      tone: 'success',
      makeRun: () =>
        makeFundingRun({
          id: 'fr-banner-completed',
          status: 'COMPLETED',
          steps: makeFundingRun().steps.map((step) => ({
            ...step,
            status: 'DONE' as const,
            finished_at: 1790592300,
          })),
        }),
      text: 'Your agent is ready!',
      border: '#C4F2D4',
    },
    {
      tone: 'error',
      makeRun: () => failedAtBridge('The bridge is paused. Try again later.'),
      text: 'The bridge is paused. Try again later.',
      border: '#FFD6DA',
    },
    {
      tone: 'info',
      makeRun: () => makeFundingRun(),
      text: 'Waiting for your transfer',
      border: '#DBE0FF',
    },
  ])(
    'draws the $tone banner with its tone lines',
    ({ makeRun, text, border }) => {
      mockHookState = { activeRun: makeRun() };
      renderFlow();

      const banner = findBanner(text);
      expect(banner).toBeDefined();
      const style = getComputedStyle(banner!);
      expect(style.borderTop).toBe(`1px solid ${border}`);
      expect(style.borderBottom).toBe(`1px solid ${border}`);
    },
  );

  it('shows "Taking longer than usual..." for a slow step', () => {
    const run = processingRun();
    mockHookState = {
      activeRun: {
        ...run,
        steps: run.steps.map((step) =>
          step.id === 'bridge' ? { ...step, is_slow: true } : step,
        ),
      },
    };
    renderFlow();

    expect(screen.getByText('Taking longer than usual...')).toHaveClass(
      'text-xs',
    );
    expect(
      getComputedStyle(screen.getByText('Taking longer than usual...')).color,
    ).toBe('rgb(189, 137, 235)');
  });

  it('words swaps per mode', () => {
    const swapping = (mode: FundingRun['mode']) => {
      const run = processingRun({ mode });
      return {
        ...run,
        steps: run.steps.map((step) => {
          if (step.kind === 'SWAP')
            return { ...step, status: 'PROCESSING' as const };
          if (step.visible) return { ...step, status: 'DONE' as const };
          return step;
        }),
      };
    };

    mockHookState = { activeRun: swapping('onboard') };
    const { unmount } = renderFlow();
    expect(
      screen.getByText('Getting OLAS for activity rewards'),
    ).toBeInTheDocument();
    unmount();

    mockHookState = { activeRun: swapping('deposit') };
    renderFlow({
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>);
    expect(screen.getByText('Getting OLAS')).toBeInTheDocument();
  });

  it('never renders the delegation-clearing step, whatever its status', () => {
    const run = processingRun();
    mockHookState = {
      activeRun: {
        ...run,
        steps: run.steps.map((step) =>
          step.kind === 'CLEAR_DELEGATION'
            ? { ...step, status: 'FAILED', finished_at: 1790599999 }
            : step,
        ),
      },
    };
    renderFlow();

    expect(screen.getByText('Moving funds to Polygon')).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't/)).toBeNull();
  });

  const failedAtBridge = (message: string): FundingRun => {
    const run = processingRun();
    return {
      ...run,
      status: 'FAILED',
      steps: run.steps.map((step) =>
        step.id === 'bridge'
          ? { ...step, status: 'FAILED', finished_at: 1790592200 }
          : step,
      ),
      error: { step_id: 'bridge', message },
    };
  };

  it("shows the middleware's failure message in the banner and the row, and retries it", () => {
    const run = failedAtBridge('The bridge is paused. Try again later.');
    mockHookState = { activeRun: run };
    renderFlow();

    expect(
      screen.getAllByText('The bridge is paused. Try again later.'),
    ).toHaveLength(2);
    expect(screen.queryByText("Couldn't bridge to Polygon")).toBeNull();
    expect(
      screen.getByText("Don't worry, your funds remain safe."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  });

  it('names the failed step in the banner and the row when the middleware sends no message', () => {
    mockHookState = { activeRun: failedAtBridge('') };
    renderFlow();

    expect(screen.getAllByText("Couldn't bridge to Polygon")).toHaveLength(2);
  });

  it('shows a generic failure with Retry when no step can be named', () => {
    const run = processingRun();
    mockHookState = {
      activeRun: { ...run, status: 'FAILED', error: null },
    };
    renderFlow();

    expect(screen.getAllByText("Couldn't finish the transfer")).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  });

  it('cancels a failed run and returns to chain selection', () => {
    const run = failedAtBridge("Couldn't bridge to Polygon");
    mockHookState = { activeRun: run };
    mockCancel.mockImplementation((_id, options) => {
      mockHookState = { activeRun: { ...run, status: 'CANCELLED' } };
      options.onSuccess();
    });
    const { rerender } = renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockCancel).toHaveBeenCalledWith(run.id, expect.anything());
    expect(mockCreateReset).toHaveBeenCalled();

    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Getting a quote')).toBeNull();
  });

  it('keeps a failed run on screen and explains why when it cannot be cancelled yet', () => {
    const run = failedAtBridge("Couldn't bridge to Polygon");
    mockHookState = { activeRun: run };
    mockCancel.mockImplementation((_id, options) =>
      options.onError(
        new Error('Funding run conflicts with the current run state.'),
      ),
    );
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockMessageError).toHaveBeenCalledWith(
      "Couldn't cancel: a transfer may still be in progress. Try again in a few minutes.",
    );
    expect(screen.getAllByText("Couldn't bridge to Polygon")).toHaveLength(2);
  });

  it('offers Cancel only on a failed run', () => {
    mockHookState = { activeRun: processingRun() };
    renderFlow();

    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('reports a hidden Safe-step failure on the last visible step', () => {
    const run = processingRun();
    mockHookState = {
      activeRun: {
        ...run,
        status: 'FAILED',
        steps: run.steps.map((step) =>
          step.visible
            ? { ...step, status: 'DONE', finished_at: 1790592200 }
            : step,
        ),
        error: { step_id: 'safe', message: '' },
      },
    };
    renderFlow();

    expect(screen.getAllByText("Couldn't get OLAS")).toHaveLength(2);
  });

  it('shows the failure, not the setup line, for a failed run with only hidden steps', () => {
    mockHookState = {
      activeRun: hiddenStepRun(
        { status: 'FAILED', error: { step_id: 'safe', message: '' } },
        { status: 'FAILED' },
      ),
    };
    renderFlow();

    expect(screen.getAllByText("Couldn't finish the transfer")).toHaveLength(2);
    expect(screen.queryByText(NO_VISIBLE_STEP_BANNER)).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('FundingFlow — completion', () => {
  // Every test gets its own run id: acknowledged runs are remembered for the
  // whole module, so a shared id would pass for the wrong reason.
  const completed = (mode: FundingRun['mode'], id: string) =>
    makeFundingRun({
      id,
      mode,
      status: 'COMPLETED',
      steps: makeFundingRun().steps.map((step) => ({
        ...step,
        status: 'DONE' as const,
        finished_at: 1790592300,
      })),
    });

  it('refreshes funding requirements once when the run completes', () => {
    const live = processingRun({ id: 'fr-refresh-reqs' });
    mockHookState = { activeRun: live };
    const { rerender } = renderFlow();
    expect(mockRefetchRequirements).not.toHaveBeenCalled();

    mockHookState = { activeRun: completed('onboard', 'fr-refresh-reqs') };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(mockRefetchRequirements).toHaveBeenCalledTimes(1);
  });

  it('shows the setup-complete modal for an onboarding run, even on first render', () => {
    mockHookState = { activeRun: completed('onboard', 'fr-onboard-first') };
    renderFlow();

    expect(screen.getByText('Your agent is ready!')).toBeInTheDocument();
    expect(screen.getByText('Setup Complete')).toBeInTheDocument();
  });

  it('shows the transfer-completed modal for a deposit run seen live', () => {
    const live = processingRun({ id: 'fr-deposit-seen', mode: 'deposit' });
    mockHookState = { activeRun: live };
    const props = {
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>;
    const { rerender } = renderFlow(props);

    mockHookState = { activeRun: completed('deposit', 'fr-deposit-seen') };
    rerender(
      <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
    );

    expect(screen.getByText('Transfer is done')).toBeInTheDocument();
    expect(screen.getByText('Transfer Completed!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Pearl Wallet' }));
    expect(mockOnTransferCompleted).toHaveBeenCalled();
    expect(screen.queryByText('Transfer is done')).toBeNull();
    expect(screen.queryByText('Transfer Completed!')).toBeNull();
  });

  it('shows the transfer-completed modal for a signer-gas run seen live', () => {
    const live = processingRun({ id: 'fr-signer-seen', mode: 'signer_gas' });
    mockHookState = { activeRun: live };
    const props = { mode: 'signer_gas' } as Partial<FundingFlowProps>;
    const { rerender } = renderFlow(props);

    mockHookState = { activeRun: completed('signer_gas', 'fr-signer-seen') };
    rerender(
      <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
    );

    expect(screen.getByText('Transfer Completed!')).toBeInTheDocument();
  });

  it('shows the transfer-completed modal for a run created already complete', () => {
    const props = { mode: 'signer_gas' } as Partial<FundingFlowProps>;
    const { rerender } = renderFlow(props);
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    const created = makeFundingRun({
      id: 'fr-created-complete',
      mode: 'signer_gas',
      status: 'COMPLETED',
      quote: null,
      steps: [],
      to_receive: [],
    });
    mockHookState = { activeRun: created, createdRun: created };
    rerender(
      <FundingFlow {...({ ...ONBOARD_PROPS, ...props } as FundingFlowProps)} />,
    );

    expect(screen.getByText('Transfer Completed!')).toBeInTheDocument();
    expect(screen.queryByText('Getting a quote')).toBeNull();
  });

  it('does not replay a deposit run that completed before the screen opened', () => {
    mockHookState = { activeRun: completed('deposit', 'fr-deposit-unseen') };
    renderFlow({
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>);

    expect(screen.queryByText('Transfer Completed!')).toBeNull();
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it('does not show a completed onboarding run to a deposit host', () => {
    mockHookState = { activeRun: completed('onboard', 'fr-onboard-elsewhere') };
    renderFlow({
      mode: 'deposit',
      depositAmounts: {},
    } as Partial<FundingFlowProps>);

    expect(screen.queryByText('Setup Complete')).toBeNull();
    expect(screen.queryByText('Your agent is ready!')).toBeNull();
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it("shows another mode's live run instead of a new selection", () => {
    mockHookState = { activeRun: processingRun({ mode: 'deposit' }) };
    renderFlow();

    expect(screen.getByText('Transferring your funds')).toBeInTheDocument();
    expect(
      screen.queryByText('Select the preferred chain to send funds from:'),
    ).toBeNull();
  });
});

describe('FundingFlow — source chains', () => {
  it('shows a skeleton while the chains load', () => {
    mockHookState = { activeRun: null, sourcesLoading: true };
    const { container } = renderFlow();

    expect(container.querySelector('.ant-skeleton')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Other chain' })).toBeNull();
  });

  it('offers Retry when the chains could not be loaded', () => {
    mockHookState = { activeRun: null, sourcesError: true };
    renderFlow();

    expect(screen.getByText("Couldn't load the chains.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRefetchSources).toHaveBeenCalled();
  });
});

describe('FundingFlow — Back to Pearl Wallet', () => {
  it('offers the exit only to hosts that pass it', () => {
    const onBackToPearlWallet = jest.fn();
    const { rerender } = renderFlow({ mode: 'signer_gas' });
    expect(
      screen.queryByRole('button', { name: 'Back to Pearl Wallet' }),
    ).toBeNull();

    rerender(
      <FundingFlow
        {...({
          ...ONBOARD_PROPS,
          mode: 'signer_gas',
          onBackToPearlWallet,
        } as FundingFlowProps)}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Back to Pearl Wallet' }),
    );
    expect(onBackToPearlWallet).toHaveBeenCalled();
  });
});

describe('FundingFlow — "Other" requests', () => {
  it('submits only the request fields, acknowledges, and returns to selection', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Other token' }));
    fireEvent.change(screen.getByPlaceholderText('Enter token'), {
      target: { value: ' DAI ' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Request Token' }));
    });

    const payload = mockSubmit.mock.calls[0][0];
    expect(Object.keys(payload).sort()).toEqual([
      'contextChain',
      'kind',
      'requestedName',
      'submissionId',
    ]);
    expect(payload).toMatchObject({
      kind: 'token',
      requestedName: 'DAI',
      contextChain: 'base',
    });
    expect(mockMessageSuccess).toHaveBeenCalledWith('Thank you for your input');
    expect(screen.getByText('Select the token:')).toBeInTheDocument();
  });

  it('keeps the form open and says so when the request fails', async () => {
    mockSubmit.mockResolvedValue({ success: false, error: 'Bad gateway' });
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Other chain' }));
    fireEvent.change(screen.getByPlaceholderText('Enter chain'), {
      target: { value: 'Monad' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Request Chain' }));
    });

    expect(mockMessageError).toHaveBeenCalledWith(
      "Couldn't send your request. Please try again.",
    );
    expect(mockMessageSuccess).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Enter chain')).toBeInTheDocument();
  });

  it('sends a chain request without a context chain', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Other chain' }));
    fireEvent.change(screen.getByPlaceholderText('Enter chain'), {
      target: { value: 'Monad' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Request Chain' }));
    });

    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      kind: 'chain',
      requestedName: 'Monad',
      contextChain: null,
    });
  });
});

describe('FundingFlow — copy guardrails', () => {
  it.each([
    ['awaiting deposit', makeFundingRun()],
    ['processing', processingRun()],
  ])('mentions no gas, paymaster or bundler while %s', (_, run) => {
    mockHookState = { activeRun: run };
    const { container } = renderFlow();

    expect(container.textContent).not.toMatch(/gas|paymaster|bundler/i);
    expect(container.textContent).not.toMatch(/take it into account/);
  });
});

describe('FundingFlow — Back', () => {
  const back = () =>
    fireEvent.click(screen.getByRole('button', { name: /Back$/ }));

  it('walks back from the quote through token and chain, then leaves and cancels the quoted run', async () => {
    const run = makeFundingRun();
    mockHookState = { activeRun: run };
    renderFlow();

    back();
    expect(screen.getByRole('button', { name: /USDC/ })).toBeInTheDocument();
    back();
    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
    expect(ONBOARD_PROPS.onBack).not.toHaveBeenCalled();

    await act(async () => back());
    expect(mockCancelIfOnlyQuoted).toHaveBeenCalledWith(run.id);
    expect(ONBOARD_PROPS.onBack).toHaveBeenCalled();
  });

  it('hides Back while the cancel is checked, and leaves only once it lands', async () => {
    let resolveCancel: (isGone: boolean) => void = () => {};
    mockCancelIfOnlyQuoted.mockReturnValue(
      new Promise((resolve) => (resolveCancel = resolve)),
    );
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();
    back();
    back();
    back();

    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
    expect(ONBOARD_PROPS.onBack).not.toHaveBeenCalled();
    await act(async () => resolveCancel(true));
    expect(ONBOARD_PROPS.onBack).toHaveBeenCalled();
  });

  it('stays when the run got funded meanwhile, so it can finish', async () => {
    mockCancelIfOnlyQuoted.mockResolvedValue(false);
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();
    back();
    back();
    await act(async () => back());

    expect(ONBOARD_PROPS.onBack).not.toHaveBeenCalled();
    expect(mockMessageError).not.toHaveBeenCalled();
  });

  it('stays and says so when the cancel fails', async () => {
    mockCancelIfOnlyQuoted.mockRejectedValue(new Error('conflict'));
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();
    back();
    back();
    await act(async () => back());

    expect(ONBOARD_PROPS.onBack).not.toHaveBeenCalled();
    expect(mockMessageError).toHaveBeenCalledWith(
      expect.stringMatching(/^Couldn't cancel/),
    );
  });

  it('is hidden while a create is in flight', () => {
    mockHookState = { activeRun: null, createPending: true };
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
  });

  it('clears a failed create when going back, so a re-pick starts clean', () => {
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));
    mockHookState = { activeRun: null, createError: CREATE_ERROR };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    expect(screen.getByText("Couldn't get a quote")).toBeInTheDocument();

    back();
    expect(mockCreateReset).toHaveBeenCalled();
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Couldn't get a quote")).toBeNull();
  });

  it('shows a run that got funded while the user was back on token selection, and never recreates it', () => {
    const run = makeFundingRun();
    mockHookState = { activeRun: run };
    const { rerender } = renderFlow();
    back();
    expect(screen.getByRole('button', { name: /USDC/ })).toBeInTheDocument();

    mockHookState = { activeRun: partlyFundedRun({ id: run.id }) };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.queryByRole('button', { name: /USDC/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('leaves from chain selection without cancelling when there is no run', () => {
    renderFlow();
    back();

    expect(mockCancel).not.toHaveBeenCalled();
    expect(ONBOARD_PROPS.onBack).toHaveBeenCalled();
  });

  it('goes back from an "Other chain" request to chain selection', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Other chain' }));
    back();

    expect(
      screen.getByText('Select the preferred chain to send funds from:'),
    ).toBeInTheDocument();
  });

  it('is hidden while the transfer is under way', () => {
    mockHookState = { activeRun: processingRun() };
    renderFlow();

    expect(screen.queryByRole('button', { name: /Back$/ })).toBeNull();
  });

  it('returns on failure, and leaves without cancelling the failed run', () => {
    mockHookState = { activeRun: processingRun({ status: 'FAILED' }) };
    renderFlow();

    back();
    expect(mockCancel).not.toHaveBeenCalled();
    expect(ONBOARD_PROPS.onBack).toHaveBeenCalled();
  });
});

describe('FundingFlow — select source chain and token look', () => {
  const sectionOf = (text: string) => screen.getByText(text).parentElement!;

  it('pads the chain list row 24 px and leaves the footer row as it was (row 196a)', () => {
    renderFlow();
    const section = sectionOf('Select the preferred chain to send funds from:');
    expect(styledRulesOf(section)).toContain('{padding:24px;}');
    expect(styledRulesOf(section.nextElementSibling!)).not.toContain(
      '{padding:24px;}',
    );
  });

  it('pads the token list row 24 px (row 196a)', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    expect(styledRulesOf(sectionOf('Select the token:'))).toContain(
      '{padding:24px;}',
    );
  });

  it('draws the option chips as flat tags in every state (row 196b)', () => {
    renderFlow();
    const rules = styledRulesOf(screen.getByRole('button', { name: /Base/ }));
    [
      'height:40px',
      'padding:8px 16px 8px 12px',
      'gap:6px',
      `border:1px solid ${COLOR.GRAY_3}`,
      'border-radius:10px',
      `background:${COLOR.WHITE}`,
    ].forEach((fragment) => expect(rules).toContain(fragment));
    const hover = rules.match(/:not\(:disabled\):hover[^{]*\{([^}]*)\}/)![1];
    expect(hover).toContain(`border:1px solid ${COLOR.TEXT_NEUTRAL_DISABLED}`);
    expect(hover).toContain(`background:${COLOR.BACKGROUND}!important`);
    expect(hover).toContain('box-shadow:none');
    expect(rules).toMatch(
      /:not\(:disabled\):active[^{]*\{[^}]*box-shadow:none/,
    );
  });

  it('centres the chip icon on the label (row 196b)', () => {
    renderFlow();
    expect(styledRulesOf(screen.getByRole('button', { name: /Base/ }))).toMatch(
      / \.ant-btn-icon\{display:flex;line-height:0;\}/,
    );
  });

  it('shows a still skeleton while the chains load (row 196c)', () => {
    mockHookState = { activeRun: null, sourcesLoading: true };
    const { container } = renderFlow();
    expect(container.querySelector('.ant-skeleton')).not.toHaveClass(
      'ant-skeleton-active',
    );
  });

  it('pads the request section 24 px with 24 px above the input and 12 px below it (rows 196d, 196e, 196g)', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Other chain' }));
    const inputGroup =
      screen.getByPlaceholderText('Enter chain').parentElement!;
    const section = inputGroup.parentElement!;
    expect(styledRulesOf(section)).toContain('{padding:24px;}');
    expect(section).toHaveStyle({ gap: '24px' });
    expect(inputGroup).toHaveStyle({ gap: '12px' });
    expect(
      screen.getByRole('button', { name: 'Cancel' }).parentElement,
    ).toHaveStyle({ gap: '12px' });
  });
});

describe('FundingFlow — quote and deposit look', () => {
  const renderQuote = () => {
    mockHookState = { activeRun: makeFundingRun() };
    return renderFlow();
  };
  const depositSection = () =>
    screen.getByText(makeFundingRun().source.deposit_address).parentElement!
      .parentElement!;

  it('pads the deposit section 24 px (row 197a)', () => {
    renderQuote();
    expect(styledRulesOf(depositSection())).toContain('{padding:24px;}');
  });

  it('spaces instruction, address and QR 24 px apart and keeps 16 px under the amount (row 197b)', () => {
    renderQuote();
    const section = depositSection();
    expect(section).toHaveStyle({ gap: '24px' });
    expect(section.firstElementChild).toHaveStyle({ gap: '16px' });
  });

  it('sets the amount in 32/40 semibold (row 197c)', () => {
    renderQuote();
    expect(styledRulesOf(screen.getByText('15.00'))).toContain(
      '{font-size:32px;line-height:40px;font-weight:600;}',
    );
  });

  it('puts the symbol 4 px after the amount on its baseline, 8 px after the icon (row 197d)', () => {
    renderQuote();
    const amountAndSymbol = screen.getByText('15.00').parentElement!;
    expect(amountAndSymbol).toHaveStyle({ gap: '4px' });
    expect(amountAndSymbol).toHaveClass('ant-flex-align-baseline');
    expect(amountAndSymbol.parentElement).toHaveStyle({ gap: '8px' });
  });

  it('keeps the amount and symbol unbroken and wraps the countdown to the next line (row 197m)', () => {
    renderQuote();
    const amountAndSymbol = screen.getByText('15.00').parentElement!;
    expect(styledRulesOf(amountAndSymbol)).toContain(
      '{white-space:nowrap;flex-shrink:0;}',
    );
    const amountRow = amountAndSymbol.parentElement!.parentElement!;
    expect(amountRow).toHaveClass('ant-flex-wrap-wrap');
    expect(styledRulesOf(amountRow)).toContain('{row-gap:16px;}');
  });

  it('draws the countdown chip with 6 px radius, 2px 6px padding and a 6 px icon gap (row 197e)', () => {
    renderQuote();
    const rules = styledRulesOf(
      screen.getByRole('button', { name: /Refresh quote/ }),
    );
    [
      'height:24px',
      'padding:2px 6px',
      'gap:6px',
      'border-radius:6px',
      `background:${COLOR.GRAY_1}`,
    ].forEach((fragment) => expect(rules).toContain(fragment));
  });

  it('colours the countdown label secondary and sizes its icon 16 (row 197f)', () => {
    renderQuote();
    const chip = screen.getByRole('button', { name: /Refresh quote/ });
    expect(styledRulesOf(chip)).toContain(
      `color:${COLOR.TEXT_NEUTRAL_SECONDARY}`,
    );
    expect(chip.querySelector('svg')).toHaveAttribute('width', '16');
  });

  it('rounds the address box 10 px with 8 px cell padding (row 197g)', () => {
    renderQuote();
    const rules = styledRulesOf(
      screen.getByText(makeFundingRun().source.deposit_address).parentElement!,
    );
    expect(rules).toContain('border-radius:10px');
    expect(rules).toMatch(/>\*\{padding:8px 12px;\}/);
    expect(rules).toMatch(/>:first-child\{padding:8px 12px 8px 8px;\}/);
  });

  it('fills the address cell with the neutral background (row 197h)', () => {
    renderQuote();
    expect(
      styledRulesOf(screen.getByText(makeFundingRun().source.deposit_address)),
    ).toContain(`background:${COLOR.BACKGROUND}`);
  });

  it('sizes the copy icon 16 (row 197i)', () => {
    renderQuote();
    expect(
      screen.getByRole('button', { name: /Copy/ }).querySelector('svg'),
    ).toHaveAttribute('width', '16');
  });

  it('draws the QR box at 132 high with 16 px radius and 4px 24px 4px 4px padding (row 197j)', () => {
    const { container } = renderQuote();
    const qrBox =
      container.querySelector('.ant-qrcode')!.parentElement!.parentElement!;
    const rules = styledRulesOf(qrBox);
    [
      'height:132px',
      'padding:4px 24px 4px 4px',
      'border-radius:16px',
      `background:${COLOR.BACKGROUND}`,
    ].forEach((fragment) => expect(rules).toContain(fragment));
  });

  it('frames a 92 px QR code in a 124 px white bordered tile (row 197k)', () => {
    const { container } = renderQuote();
    const qrCode = container.querySelector<HTMLElement>('.ant-qrcode')!;
    expect(qrCode).toHaveStyle({ width: '92px', height: '92px' });
    const tile = getComputedStyle(qrCode.parentElement!);
    expect(tile.width).toBe('124px');
    expect(tile.height).toBe('124px');
    expect(tile.boxSizing).toBe('border-box');
    expect(tile.borderRadius).toBe('12px');
    expect(tile.border).toBe(`1px solid ${COLOR.GRAY_3.toLowerCase()}`);
    expect(qrCode.parentElement).toHaveStyle({ background: COLOR.WHITE });
  });

  it('shows still solid bars while the quote loads (row 197l)', () => {
    mockHookState = { activeRun: null, createPending: true };
    render(
      <ConfigProvider theme={mainTheme}>
        <FundingFlow {...(ONBOARD_PROPS as FundingFlowProps)} />
      </ConfigProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Base/ }));
    fireEvent.click(screen.getByRole('button', { name: /USDC/ }));

    const section = screen.getByText('Getting a quote').closest('.ant-flex')!
      .parentElement!.nextElementSibling!;
    expect(styledRulesOf(section)).toContain('{padding:24px;}');
    const [firstRow, longBar] = Array.from(section.children);
    const bars = [...Array.from(firstRow.children), longBar];
    expect(
      bars.map((bar) =>
        styledRulesOf(bar).match(
          /(\.[\w-]+){3} \.ant-skeleton-input\{[^}]*\}/g,
        ),
      ),
    ).toEqual(
      [
        [120, 36, 8],
        [150, 16, 4],
        [340, 16, 4],
      ].map(([width, height, radius]) => [
        expect.stringContaining(
          `{width:${width}px;min-width:${width}px;height:${height}px;border-radius:${radius}px;}`,
        ),
      ]),
    );
    expect(firstRow).toHaveStyle({ gap: '16px' });
    bars.forEach((bar) => {
      expect(styledRulesOf(bar)).toMatch(
        /(\.[\w-]+){3}\{display:block;line-height:0;\}/,
      );
      expect(bar).not.toHaveClass('ant-skeleton-active');
      expect(bar.querySelector('.ant-skeleton-input')).toHaveStyle({
        background: COLOR.GRAY_3,
      });
    });
  });
});

describe('FundingFlow — column and notes look', () => {
  const header = () => screen.getByRole('heading').parentElement!;

  it('keeps 32 px between the header and the card, 16 px below it (row 212a)', () => {
    renderFlow();
    expect(header()).toHaveClass('mb-16');
    expect(header().parentElement).toHaveStyle({ gap: '16px' });
  });

  it('sets the column 516 px wide (row 212b)', () => {
    renderFlow();
    expect(header().parentElement).toHaveStyle({ width: '516px' });
  });

  it('gives the selection label 50 px, 12 px before the value and 6 px between icon and name (row 212c)', () => {
    mockHookState = { activeRun: makeFundingRun() };
    renderFlow();
    const label = screen.getByText('Chain:');
    expect(styledRulesOf(label)).toContain('width:50px');
    expect(label.parentElement).toHaveStyle({ gap: '12px' });
    expect(label.nextElementSibling).toHaveStyle({ gap: '6px' });
  });

  it('pads the funding status error block 24 px (row 212d)', () => {
    mockHookState = { activeRun: null, activeRunError: true };
    renderFlow();
    expect(
      styledRulesOf(
        screen.getByText("Couldn't check your funding status.").parentElement!,
      ),
    ).toContain('{padding:24px;}');
  });

  it('sets the other-run note in small tertiary text in a 24 px padded row (rows 212e, 212f)', () => {
    mockHookState = { activeRun: partlyFundedRun({ mode: 'deposit' }) };
    renderFlow();
    const note = screen.getByText(
      'Another transfer is in progress. Finish it before starting a new one.',
    );
    expect(note).toHaveClass('text-sm', 'text-neutral-tertiary');
    expect(styledRulesOf(note.parentElement!)).toContain('{padding:24px;}');
  });
});

describe('FundingFlow — backup wallet refusals', () => {
  const RUN_WALLET: Address = '0x2222222222222222222222222222222222222222';
  beforeEach(() => {
    mockRunReplaceAction = { action: 'pickAnother' };
  });
  const pickBaseUsdc = () => {
    fireEvent.click(screen.getByText('Base'));
    fireEvent.click(screen.getByText('USDC'));
  };
  const refuseCreate = (
    code: 'BACKUP_OWNER_NOT_LINKED' | 'BACKUP_OWNER_INVALID',
  ) =>
    mockCreate.mockImplementation((_request, options) =>
      options.onError(
        new SafeCreationError('Invalid funding run request.', code),
      ),
    );
  const refusedRun = (
    errorCode: BackupOwnerErrorCode,
    backupOwner: Address | null = RUN_WALLET,
  ) =>
    hiddenStepRun(
      {
        status: 'FAILED',
        backup_owner: backupOwner,
        error: {
          step_id: 'safe',
          message: "Couldn't create your Pearl Wallet",
          error_code: errorCode,
        },
      },
      { status: 'FAILED' },
    );

  it.each(['BACKUP_OWNER_NOT_LINKED', 'BACKUP_OWNER_INVALID'] as const)(
    'onboarding refusal (%s) returns to the backup step',
    (code) => {
      refuseCreate(code);
      renderFlow();
      pickBaseUsdc();

      expect(mockMessageError).toHaveBeenCalledWith(
        CONFIRM_BACKUP_WALLET_MESSAGE,
      );
      expect(mockGotoSetup).toHaveBeenCalledWith(
        SETUP_SCREEN.SetupBackupSigner,
      );
      expect(mockGotoPage).not.toHaveBeenCalled();
    },
  );

  it('logs a refused create with its code', () => {
    refuseCreate('BACKUP_OWNER_INVALID');
    renderFlow();
    pickBaseUsdc();

    expect(mockLogEvent).toHaveBeenCalledWith(
      'Funding run create refused mode=onboard: code=BACKUP_OWNER_INVALID error=Invalid funding run request.',
    );
  });

  it('deposit refusal opens settings', () => {
    refuseCreate('BACKUP_OWNER_NOT_LINKED');
    renderFlow({
      mode: 'deposit',
      depositAmounts: { [FUNDING_RUN_POLYGON_OLAS]: '5' },
    } as Partial<FundingFlowProps>);
    pickBaseUsdc();

    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Settings);
    expect(mockGotoSetup).not.toHaveBeenCalled();
  });

  it('shows the changed backup wallet message; Retry calls retry', () => {
    const run = refusedRun('BACKUP_OWNER_CHANGED');
    mockHookState = { activeRun: run };
    renderFlow();

    expect(
      screen.getByText(BACKUP_WALLET_CHANGED_DESCRIPTION[0]),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  });

  it('falls back to the funds safe message when the owner check failed', () => {
    const run = refusedRun('BACKUP_OWNER_CHECK_FAILED');
    mockHookState = { activeRun: run };
    renderFlow();

    expect(
      screen.getByText("Don't worry, your funds remain safe."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  });

  const submitPassword = async () => {
    fireEvent.change(screen.getByLabelText(/^Enter password/), {
      target: { value: 'correct' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    });
  };

  it.each(['BACKUP_OWNER_CHECK_FAILED', 'BACKUP_OWNER_CHANGED'] as const)(
    'a create failing with %s shows its message and stays',
    (code) => {
      mockCreate.mockImplementation((_request, options) =>
        options.onError(new SafeCreationError('Temporary', code)),
      );
      renderFlow();
      pickBaseUsdc();

      expect(mockMessageError).toHaveBeenCalledWith('Temporary');
      expect(mockGotoSetup).not.toHaveBeenCalled();
      expect(mockGotoPage).not.toHaveBeenCalled();
    },
  );

  it('decides about the run wallet', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED') };
    renderFlow();
    expect(mockLinkAddress).toHaveBeenLastCalledWith(RUN_WALLET);
  });

  it('a NOT_LINKED run with nothing to link retries directly', () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED');
    mockHookState = { activeRun: run };
    renderFlow();

    expect(
      screen.getByText(BACKUP_WALLET_REFUSED_DESCRIPTION[0]),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
  });

  it.each(['proceed', 'needsPassword'] as const)(
    'an INVALID run sends the user to pick another wallet (link action %s)',
    (action) => {
      mockHookState = { activeRun: refusedRun('BACKUP_OWNER_INVALID') };
      mockRunLinkAction = { action };
      renderFlow();

      expect(
        screen.getByText(BACKUP_WALLET_REFUSED_DESCRIPTION[0]),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(mockMessageError).toHaveBeenCalledWith(
        CONFIRM_BACKUP_WALLET_MESSAGE,
      );
      expect(mockGotoSetup).toHaveBeenCalledWith(
        SETUP_SCREEN.SetupBackupSigner,
      );
      expect(mockRetry).not.toHaveBeenCalled();
      expect(mockLinkRunWallet).not.toHaveBeenCalled();
      expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
    },
  );

  it('an INVALID run retries once a different wallet is linked', () => {
    const run = refusedRun('BACKUP_OWNER_INVALID');
    mockHookState = { activeRun: run };
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
    expect(mockRetry).not.toHaveBeenCalled();

    mockRunReplaceAction = { action: 'proceed' };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  });

  it.each([
    ['an INVALID run', 'BACKUP_OWNER_INVALID', RUN_WALLET],
    ['a run with no wallet of its own', 'BACKUP_OWNER_NOT_LINKED', null],
  ] as const)(
    '%s waits while the linked wallet is unknown',
    (_case, code, owner) => {
      mockHookState = { activeRun: refusedRun(code, owner) };
      mockRunReplaceAction = { action: 'pending' };
      renderFlow();

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(mockMessageError).toHaveBeenCalledWith(
        'Still checking your backup wallet. Try again in a moment.',
      );
      expect(mockGotoSetup).not.toHaveBeenCalled();
      expect(mockRetry).not.toHaveBeenCalled();
    },
  );

  it('an INVALID run logs and refetches when the linked wallet could not be read', () => {
    const run = refusedRun('BACKUP_OWNER_INVALID');
    mockHookState = { activeRun: run };
    mockRunReplaceAction = {
      action: 'unreadable',
      reason: 'Failed to read the linked backup wallet: HTTP 500',
    };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockLogEvent).toHaveBeenCalledWith(
      `Funding run retry run=${run.id}: Failed to read the linked backup wallet: HTTP 500`,
    );
    expect(mockRefetchBackupOwnerStatus).toHaveBeenCalled();
    expect(mockMessageError).toHaveBeenCalledWith(
      "Couldn't check your backup wallet. Please try again.",
    );
    expect(mockGotoSetup).not.toHaveBeenCalled();
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('a refused run with no wallet of its own returns to the backup step during onboarding', () => {
    mockHookState = {
      activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED', null),
    };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('a refused run with no wallet of its own opens Settings outside onboarding', () => {
    mockHookState = {
      activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED', null),
    };
    renderFlow({
      mode: 'deposit',
      depositAmounts: { [FUNDING_RUN_POLYGON_OLAS]: '5' },
    } as Partial<FundingFlowProps>);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Settings);
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('a refused run with no wallet of its own retries once one is linked', () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED', null);
    mockHookState = { activeRun: run };
    mockRunReplaceAction = { action: 'proceed' };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
    expect(mockGotoSetup).not.toHaveBeenCalled();
  });

  it('an INVALID run outside onboarding opens Settings', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_INVALID') };
    renderFlow({
      mode: 'deposit',
      depositAmounts: { [FUNDING_RUN_POLYGON_OLAS]: '5' },
    } as Partial<FundingFlowProps>);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Settings);
    expect(mockGotoSetup).not.toHaveBeenCalled();
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('links the run wallet before retrying', async () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED');
    mockHookState = { activeRun: run };
    mockRunLinkAction = { action: 'needsPassword' };
    mockCheckPassword.mockResolvedValue('valid');
    mockLinkRunWallet.mockResolvedValue(undefined);
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).not.toHaveBeenCalled();
    await submitPassword();

    expect(mockLinkRunWallet).toHaveBeenCalledWith('correct');
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
  });

  it('a failed link is logged, does not retry, and Retry starts the modal clean', async () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED');
    mockHookState = { activeRun: run };
    mockRunLinkAction = { action: 'needsPassword' };
    mockCheckPassword.mockResolvedValue('valid');
    mockLinkRunWallet.mockRejectedValueOnce(new Error('offline'));
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await submitPassword();

    expect(mockRetry).not.toHaveBeenCalled();
    expect(mockLogEvent).toHaveBeenCalledWith(
      `Funding run retry run=${run.id}: link failed: offline`,
    );
    expect(
      screen.getByText("Couldn't link your backup wallet. Please try again."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByLabelText(/^Enter password/)).toHaveValue('');
    expect(
      screen.queryByText("Couldn't link your backup wallet. Please try again."),
    ).toBeNull();
    mockLinkRunWallet.mockResolvedValueOnce(undefined);
    await submitPassword();
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
  }, 20_000);

  it('dismissing the modal keeps the failed step', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED') };
    mockRunLinkAction = { action: 'needsPassword' };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );

    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Contact Support' }),
    ).toBeInTheDocument();
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('does not reopen the password prompt when the same run comes back', () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED');
    mockHookState = { activeRun: run };
    mockRunLinkAction = { action: 'needsPassword' };
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      screen.getByText('Authorize Backup Wallet Setup'),
    ).toBeInTheDocument();

    mockHookState = { activeRun: null };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    mockHookState = { activeRun: run };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
    expect(mockLinkRunWallet).not.toHaveBeenCalled();
  });

  it('does not reopen the password prompt on a later run', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED') };
    mockRunLinkAction = { action: 'needsPassword' };
    const { rerender } = renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      screen.getByText('Authorize Backup Wallet Setup'),
    ).toBeInTheDocument();

    mockHookState = { activeRun: null };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);
    mockHookState = {
      activeRun: { ...refusedRun('BACKUP_OWNER_NOT_LINKED'), id: 'run-next' },
    };
    rerender(<FundingFlow {...ONBOARD_PROPS} />);

    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
    expect(mockLinkRunWallet).not.toHaveBeenCalled();
  });

  it('does not link when a safe would change, and opens Settings', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED') };
    mockRunLinkAction = { action: 'changesSafe' };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.queryByText('Authorize Backup Wallet Setup')).toBeNull();
    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Settings);
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('logs and refetches when a read the decision needs failed', () => {
    const run = refusedRun('BACKUP_OWNER_NOT_LINKED');
    mockHookState = { activeRun: run };
    mockRunLinkAction = {
      action: 'unreadable',
      reason: 'Failed to read the linked backup wallet: HTTP 500',
    };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockLogEvent).toHaveBeenCalledWith(
      `Funding run retry run=${run.id}: Failed to read the linked backup wallet: HTTP 500`,
    );
    expect(mockRefetchBackupOwnerStatus).toHaveBeenCalled();
    expect(mockMessageError).toHaveBeenCalledWith(
      "Couldn't check your backup wallet. Please try again.",
    );
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('neither links nor retries while the decision is pending', () => {
    mockHookState = { activeRun: refusedRun('BACKUP_OWNER_NOT_LINKED') };
    mockRunLinkAction = { action: 'pending' };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockMessageError).toHaveBeenCalledWith(
      'Still checking your backup wallet. Try again in a moment.',
    );
    expect(mockRetry).not.toHaveBeenCalled();
    expect(mockLogEvent).not.toHaveBeenCalled();
  });

  it('retries a CHANGED run without waiting for the link decision', () => {
    const run = refusedRun('BACKUP_OWNER_CHANGED');
    mockHookState = { activeRun: run };
    mockRunLinkAction = { action: 'pending' };
    renderFlow();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: undefined },
      expect.anything(),
    );
    expect(mockMessageError).not.toHaveBeenCalled();
  });
});

describe('FundingFlow price stop', () => {
  const NOW = 1790592100;
  const PRICE_STOP_TEXT =
    'The price went up, so Pearl stopped before swapping. Your funds are safe.';
  const DEPOSIT_ADDRESS = '0x2222222222222222222222222222222222222222';

  const stoppedRun = (priceStop: Partial<FundingRunPriceStop> = {}) => {
    const base = makeFundingRun();
    return makeFundingRun({
      status: 'FAILED',
      steps: base.steps.map((step) =>
        step.id === 'bridge' ? { ...step, status: 'FAILED' } : step,
      ),
      error: {
        step_id: 'bridge',
        message: 'Price above shown',
        error_code: 'PRICE_ABOVE_SHOWN',
      },
      price_stop: {
        chain: 'base',
        token: FUNDING_RUN_BASE_USDC,
        symbol: 'USDC',
        decimals: 6,
        deposit_address: DEPOSIT_ADDRESS,
        new_amount: '16000000',
        available_amount: '16000000',
        missing_amount: '0',
        next_refresh_at: NOW + 180,
        ...priceStop,
      },
    });
  };

  const renderStopped = (run = stoppedRun()) => {
    mockHookState = { activeRun: run };
    const view = renderFlow();
    const poll = (next: FundingRun, pending: Partial<HookState> = {}) => {
      mockHookState = { activeRun: next, ...pending };
      view.rerender(<FundingFlow {...ONBOARD_PROPS} />);
    };
    return { run, poll };
  };

  const clickRetry = () =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    });
  const getContinue = () => screen.getByRole('button', { name: 'Continue' });

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW * 1000 });
    mockRefreshPrice.mockReset().mockResolvedValue(undefined);
    mockRetry.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    (console.error as jest.Mock).mockRestore();
    jest.useRealTimers();
  });

  it('says why it stopped, and offers Retry', () => {
    renderStopped();

    expect(screen.getAllByText(PRICE_STOP_TEXT).length).toBeGreaterThan(0);
    expect(screen.queryByText('Price above shown')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    expect(screen.queryByText(/New amount/)).not.toBeInTheDocument();
  });

  it('shows the new amount on Retry and sends nothing', async () => {
    const { run } = renderStopped();
    await clickRetry();

    expect(mockRefreshPrice).toHaveBeenCalledWith(run.id);
    expect(
      screen.getByText('New amount: 16.00 USDC. Already there: 16.00 USDC.'),
    ).toBeInTheDocument();
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('sends the accepted amount once on Continue', async () => {
    const { run } = renderStopped();
    await clickRetry();
    fireEvent.click(getContinue());

    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: '16000000' },
      expect.anything(),
    );
  });

  it('asks again when the price on screen runs out', async () => {
    const { run, poll } = renderStopped();
    await clickRetry();
    await act(async () => {
      jest.advanceTimersByTime(179_000);
    });
    expect(mockRefreshPrice).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(mockRefreshPrice).toHaveBeenCalledTimes(2);

    poll(
      stoppedRun({
        new_amount: '15500000',
        next_refresh_at: NOW + 360,
      }),
    );
    fireEvent.click(getContinue());
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: '15500000' },
      expect.anything(),
    );
  });

  it('keeps asking every 5 seconds while a new price cannot be read, also when the screen rerenders', async () => {
    const { run, poll } = renderStopped();
    await clickRetry();
    mockRefreshPrice.mockRejectedValue(new Error('offline'));
    await act(async () => {
      jest.advanceTimersByTime(180_000);
    });
    expect(mockRefreshPrice).toHaveBeenCalledTimes(2);
    expect(getContinue()).toBeDisabled();
    expect(console.error).toHaveBeenCalledWith(
      'Error reading the new price:',
      new Error('offline'),
    );

    mockRefreshPrice.mockResolvedValue(undefined);
    for (let second = 0; second < 5; second++) {
      poll({ ...run });
      await act(async () => {
        jest.advanceTimersByTime(1_000);
      });
    }
    expect(mockRefreshPrice).toHaveBeenCalledTimes(3);
    expect(getContinue()).toBeEnabled();
  });

  it('waits with Continue while a new price is being read', async () => {
    const { run, poll } = renderStopped();
    await clickRetry();
    poll(run, { refreshPending: true });
    expect(getContinue()).toBeDisabled();
  });

  it('sends nothing more, and reads no price, while the accepted amount is sent', async () => {
    const { run, poll } = renderStopped();
    await clickRetry();
    fireEvent.click(getContinue());
    poll(run, { retryPending: true });

    fireEvent.click(screen.getByText('Continue'));
    await act(async () => {
      jest.advanceTimersByTime(200_000);
    });
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockRefreshPrice).toHaveBeenCalledTimes(1);
  });

  it('asks for the rest when there is not enough, and continues once it arrives', async () => {
    const { run, poll } = renderStopped(
      stoppedRun({ available_amount: '15000000', missing_amount: '1000000' }),
    );
    await clickRetry();

    expect(
      screen.getByText('Send 1.00 USDC more on Base to continue.'),
    ).toBeInTheDocument();
    expect(screen.getByText(DEPOSIT_ADDRESS)).toBeInTheDocument();
    expect(getContinue()).toBeDisabled();

    poll(stoppedRun());
    expect(screen.queryByText(DEPOSIT_ADDRESS)).not.toBeInTheDocument();
    fireEvent.click(getContinue());
    expect(mockRetry).toHaveBeenCalledWith(
      { id: run.id, acceptedAmount: '16000000' },
      expect.anything(),
    );
  });

  it('says so when the new price cannot be read, and Retry works again', async () => {
    mockRefreshPrice.mockRejectedValueOnce(new Error('No price right now'));
    renderStopped();
    await clickRetry();

    expect(mockMessageError).toHaveBeenCalledWith('No price right now');
    expect(screen.queryByText(/New amount/)).not.toBeInTheDocument();

    await clickRetry();
    expect(screen.getByText(/New amount/)).toBeInTheDocument();
  });
});
