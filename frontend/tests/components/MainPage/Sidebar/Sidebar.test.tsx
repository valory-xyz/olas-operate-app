import { fireEvent, render, screen } from '@testing-library/react';

// Import after mocks
import { Sidebar } from '../../../../components/MainPage/Sidebar/Sidebar';
import { SidebarAgentGroup } from '../../../../components/MainPage/Sidebar/types';
import {
  AgentMap,
  AgentType,
  PAGES,
  SETUP_SCREEN,
} from '../../../../constants';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  MOCK_SERVICE_CONFIG_ID_2,
  MOCK_SERVICE_CONFIG_ID_3,
} from '../../../helpers/factories';
import { stubResizeObserver } from '../../../helpers/resizeObserver';

beforeAll(stubResizeObserver);

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../../../mocks/ethersMulticall').ethersMulticallMock,
);
jest.mock(
  'styled-components',
  () => require('../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
// Marks the shared CompactTag, which the mocked styled-components can't style here.
jest.mock('../../../../components/ui/CompactTag', () => {
  const { CompactTag } = jest.requireActual(
    '../../../../components/ui/CompactTag',
  );
  return {
    CompactTag: (props: Record<string, unknown>) => (
      <span data-testid="compact-tag">
        <CompactTag {...props} />
      </span>
    ),
  };
});
jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../config/providers', () => ({}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => (
    <img {...props} alt={props.alt as string} />
  ),
}));

jest.mock('react-icons/tb', () => ({
  TbHelpSquareRounded: () => <span>help-icon</span>,
  TbPlus: () => <span>plus-icon</span>,
  TbSettings: () => <span>settings-icon</span>,
  TbWallet: () => <span>wallet-icon</span>,
  TbShieldHalfFilled: () => <span>shield-icon</span>,
}));

jest.mock('react-icons/fi', () => ({
  FiArrowUpRight: () => <span>arrow-up-right</span>,
}));

const mockGotoPage = jest.fn();
const mockGotoSetup = jest.fn();
const mockUpdateSelectedServiceConfigId = jest.fn();
const mockGetAgentTypeFromService = jest.fn();
const mockIsInstanceInitiallyFunded = jest.fn().mockReturnValue(true);
const mockIsPearlWalletRefillRequired = jest.fn().mockReturnValue(false);

jest.mock('../../../../hooks', () => ({
  useServices: () => mockUseServices(),
  useAgentRunning: () => mockUseAgentRunning(),
  useMasterWalletContext: () => mockUseMasterWalletContext(),
  usePageState: () => ({
    pageState: PAGES.Main,
    goto: mockGotoPage,
  }),
  useSetup: () => ({ goto: mockGotoSetup }),
  useBalanceAndRefillRequirementsContext: () => ({
    isPearlWalletRefillRequired: mockIsPearlWalletRefillRequired(),
  }),
  useIsInitiallyFunded: () => ({
    isInstanceInitiallyFunded: mockIsInstanceInitiallyFunded,
  }),
  useAllInstancesRewardStatus: () => new Map(),
  useBackupOwnerStatus: () => ({}),
  useBackupWalletUpdatePrompt: () => ({ isUpdatePromptVisible: false }),
}));

const mockUseServices = jest.fn();
const mockUseAgentRunning = jest.fn();
const mockUseMasterWalletContext = jest.fn();

jest.mock('../../../../components/MainPage/BackupSeedPhraseAlert', () => ({
  BackupSeedPhraseAlert: () => <div data-testid="backup-alert" />,
}));

jest.mock('../../../../components/OnboardingSurvey/FeedbackAlert', () => ({
  FeedbackAlert: () => <div data-testid="feedback-alert" />,
}));

jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableAlert',
  () => ({
    UpdateAvailableAlert: () => <div data-testid="update-alert" />,
  }),
);

jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableModal',
  () => ({
    UpdateAvailableModal: () => <div data-testid="update-modal" />,
  }),
);

jest.mock('../../../../components/MainPage/Sidebar/AgentTreeMenu', () => ({
  AgentTreeMenu: (props: { groups: SidebarAgentGroup[] }) => (
    <div data-testid="agent-tree-menu">
      {props.groups.map((g) => (
        <div key={g.agentType} data-testid={`group-${g.agentType}`}>
          {g.instances.map((i) => (
            <div
              key={i.serviceConfigId}
              data-chain-id={i.logoChainId}
              data-unreadable={!!i.isUnreadable}
            >
              {i.name}
            </div>
          ))}
        </div>
      ))}
    </div>
  ),
}));

jest.mock('../../../../components/MainPage/Sidebar/ArchiveAgentModal', () => ({
  ArchiveAgentModal: () => <div data-testid="archive-modal" />,
}));

jest.mock('../../../../components/MainPage/Sidebar/AutoRunControl', () => ({
  AutoRunControl: () => <div data-testid="auto-run-control" />,
}));

let mockArchivedInstances: string[] = [];
beforeEach(() => {
  mockArchivedInstances = [];
  mockIsPearlWalletRefillRequired.mockReturnValue(false);
});
jest.mock('../../../../components/MainPage/hooks/useSidebarAgents', () => ({
  useSidebarAgents: () => ({
    pendingArchiveInstanceId: undefined,
    setPendingArchiveInstanceId: jest.fn(),
    pendingArchiveInstanceName: null,
    handleArchiveConfirm: jest.fn(),
    archivedInstances: mockArchivedInstances,
  }),
}));

jest.mock(
  '../../../../components/MainPage/Sidebar/hooks/useAutoOpenUpdateModal',
  () => ({
    useAutoOpenUpdateModal: () => ({
      isOpen: false,
      open: jest.fn(),
      close: jest.fn(),
    }),
  }),
);

const mockServiceWithConfig = (
  serviceConfigId: string,
  servicePublicId: string,
) => ({
  service_config_id: serviceConfigId,
  service_public_id: servicePublicId,
  name: 'Test Agent',
  description: 'Test',
  hash: 'bafybeib5hmzpf7cmxyfevq65tk22fjvlothjskw7nacgh4ervgs5mos7ra',
  hash_history: {},
  agent_release: {
    is_aea: true,
    repository: { owner: 'valory-xyz', name: 'trader', version: 'v0.31.7-rc2' },
  },
  home_chain: 'gnosis',
  keys: [],
  chain_configs: {},
  env_variables: {},
});

const openTab = (name: 'Current' | 'Legacy') =>
  fireEvent.click(screen.getByText(name));

describe('Sidebar chain logos', () => {
  const connectOn = (serviceConfigId: string, home_chain: string) => ({
    ...mockServiceWithConfig(serviceConfigId, 'valory/connect:0.1.0'),
    home_chain,
  });

  beforeEach(() => {
    mockUseAgentRunning.mockReturnValue({ runningServiceConfigId: null });
    mockUseMasterWalletContext.mockReturnValue({ isLoading: false });
  });

  it("passes a Connect instance's chain and no chain for other agents", () => {
    mockUseServices.mockReturnValue({
      services: [
        mockServiceWithConfig(
          DEFAULT_SERVICE_CONFIG_ID,
          'valory/trader_pearl:0.1.0',
        ),
        connectOn(MOCK_SERVICE_CONFIG_ID_2, 'celo'),
      ],
      isLoading: false,
      selectedServiceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    expect(
      screen.getByTestId('group-trader').querySelector('[data-chain-id]'),
    ).toBeNull();
    openTab('Current');
    const connectRow = screen
      .getByTestId('group-connect')
      .querySelector('[data-chain-id]');
    expect(connectRow).toHaveAttribute('data-chain-id', '42220');
  });

  it('shows no chain for Polystrat on Polygon beside Connect on Polygon', () => {
    mockUseServices.mockReturnValue({
      services: [
        {
          ...mockServiceWithConfig(
            DEFAULT_SERVICE_CONFIG_ID,
            'valory/polymarket_trader:0.1.0',
          ),
          home_chain: 'polygon',
        },
        connectOn(MOCK_SERVICE_CONFIG_ID_2, 'polygon'),
      ],
      isLoading: false,
      selectedServiceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    expect(
      screen
        .getByTestId('group-polymarket_trader')
        .querySelector('[data-chain-id]'),
    ).toBeNull();
    openTab('Current');
    expect(
      screen.getByTestId('group-connect').querySelector('[data-chain-id]'),
    ).toHaveAttribute('data-chain-id', '137');
  });

  it('gives each instance its own chain', () => {
    mockUseServices.mockReturnValue({
      services: [
        connectOn(MOCK_SERVICE_CONFIG_ID_2, 'celo'),
        connectOn(MOCK_SERVICE_CONFIG_ID_3, 'arbitrum_one'),
      ],
      isLoading: false,
      selectedServiceConfigId: MOCK_SERVICE_CONFIG_ID_2,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    const chainIds = Array.from(
      screen.getByTestId('group-connect').querySelectorAll('[data-chain-id]'),
    ).map((row) => row.getAttribute('data-chain-id'));
    expect(chainIds.sort()).toEqual(['42161', '42220']);
  });
});

describe('Sidebar order', () => {
  const renderedGroups = () =>
    Array.from(screen.getByTestId('agent-tree-menu').children).map((group) =>
      group.getAttribute('data-testid'),
    );

  beforeEach(() => {
    mockUseAgentRunning.mockReturnValue({ runningServiceConfigId: null });
    mockUseMasterWalletContext.mockReturnValue({ isLoading: false });
  });

  it('orders agents by config with under-construction last, instances by creation time', () => {
    const service = (
      serviceConfigId: string,
      servicePublicId: string,
      homeChain: string,
      createdAtBlock: number,
    ) => ({
      ...mockServiceWithConfig(serviceConfigId, servicePublicId),
      home_chain: homeChain,
      hash_history: { [createdAtBlock]: 'hash' },
    });
    mockUseServices.mockReturnValue({
      services: [
        service('sc-modius', 'valory/optimus:0.1.0', 'mode', 1),
        service('sc-connect-late', 'valory/connect:0.1.0', 'celo', 9),
        service('sc-trader', 'valory/trader_pearl:0.1.0', 'gnosis', 5),
        service('sc-connect-early', 'valory/connect:0.1.0', 'base', 2),
      ],
      isLoading: false,
      selectedServiceConfigId: 'sc-trader',
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    expect(renderedGroups()).toEqual(['group-trader', 'group-modius']);
    openTab('Current');
    expect(renderedGroups()).toEqual(['group-connect']);
    const connectChains = Array.from(
      screen.getByTestId('group-connect').querySelectorAll('[data-chain-id]'),
    ).map((row) => row.getAttribute('data-chain-id'));
    expect(connectChains).toEqual(['8453', '42220']);
  });

  it('hides archived instances and keeps the order of the rest', () => {
    mockArchivedInstances = ['sc-trader'];
    mockUseServices.mockReturnValue({
      services: [
        {
          ...mockServiceWithConfig('sc-modius', 'valory/optimus:0.1.0'),
          home_chain: 'mode',
        },
        mockServiceWithConfig('sc-trader', 'valory/trader_pearl:0.1.0'),
        {
          ...mockServiceWithConfig('sc-connect', 'valory/connect:0.1.0'),
          home_chain: 'celo',
        },
      ],
      isLoading: false,
      selectedServiceConfigId: 'sc-connect',
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    expect(renderedGroups()).toEqual(['group-connect']);
    openTab('Legacy');
    expect(renderedGroups()).toEqual(['group-modius']);
  });
});

describe('Sidebar with unreadable agents', () => {
  const trader = mockServiceWithConfig(
    'sc-trader',
    'valory/trader_pearl:0.1.0',
  );
  const unreadable = (
    serviceConfigId: string,
    agentType: AgentType | null,
  ) => ({ serviceConfigId, agentType, reason: 'technicalIssue' });

  const setup = (overrides: object) => {
    jest.clearAllMocks();
    mockUseAgentRunning.mockReturnValue({ runningServiceConfigId: null });
    mockUseMasterWalletContext.mockReturnValue({ isLoading: false });
    mockUseServices.mockReturnValue({
      services: [trader],
      isLoading: false,
      selectedServiceConfigId: 'sc-trader',
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
      ...overrides,
    });
    render(<Sidebar />);
  };

  it('lists them with their type, or as unknown, and leaves out archived ones', () => {
    mockArchivedInstances = ['sc-archived'];
    setup({
      unreadableAgents: [
        unreadable('sc-trader-2', AgentMap.PredictTrader),
        unreadable('sc-unknown', null),
        unreadable('sc-archived', null),
      ],
    });

    const traders = [...screen.getByTestId('group-trader').children];
    expect(
      traders.map((trader) => trader.getAttribute('data-unreadable')),
    ).toEqual(['false', 'true']);
    expect(screen.getByTestId('group-trader')).toHaveTextContent('Omenstrat');
    openTab('Current');
    expect(screen.getAllByText('Unknown agent')).toHaveLength(1);
  });

  it.each([
    ['cannot be read', { unreadableAgents: [unreadable('sc-2', null)] }],
    ['may turn out to be unreadable', { isSelectedAgentCheckPending: true }],
  ])('keeps a selected agent that %s', (_, known) => {
    setup({ selectedServiceConfigId: 'sc-2', ...known });
    expect(mockUpdateSelectedServiceConfigId).not.toHaveBeenCalled();
  });

  it('leaves an archived agent when the only others cannot be read', () => {
    mockArchivedInstances = ['sc-archived'];
    setup({
      services: [],
      selectedServiceConfigId: 'sc-archived',
      unreadableAgents: [
        unreadable('sc-archived', null),
        unreadable('sc-2', null),
      ],
    });
    expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith('sc-2');
  });

  it('selects another agent when the selected one no longer exists', () => {
    setup({ selectedServiceConfigId: 'sc-2', unreadableAgents: [] });
    expect(mockUpdateSelectedServiceConfigId).toHaveBeenCalledWith('sc-trader');
  });
});

describe('Sidebar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseServices.mockReturnValue({
      services: [
        mockServiceWithConfig(
          DEFAULT_SERVICE_CONFIG_ID,
          'valory/trader_pearl:0.1.0',
        ),
      ],
      isLoading: false,
      selectedServiceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });
    mockUseAgentRunning.mockReturnValue({
      runningServiceConfigId: null,
    });
    mockUseMasterWalletContext.mockReturnValue({
      isLoading: false,
    });
  });

  it('renders "My agents" header', () => {
    render(<Sidebar />);
    expect(screen.getByText('My agents')).toBeInTheDocument();
  });

  it('renders the "Add Agent" button', () => {
    render(<Sidebar />);
    expect(screen.getByText('Add Agent')).toBeInTheDocument();
  });

  it('sets the My agents title in the medium weight (row 185d)', () => {
    render(<Sidebar />);
    const title = screen.getByText('My agents');
    expect(title).toHaveClass('font-weight-500');
    expect(title).not.toHaveClass('font-weight-600');
  });

  it('leaves only the wrapper padding under the My agents row (row 185e)', () => {
    render(<Sidebar />);
    expect(screen.getByText('My agents').parentElement).not.toHaveClass(
      'mb-16',
    );
  });

  it('renders the Add Agent button at the medium size (row 185i)', () => {
    render(<Sidebar />);
    expect(screen.getByText('Add Agent').closest('button')).not.toHaveClass(
      'ant-btn-lg',
    );
  });

  it('navigates to setup on "Add Agent" click', () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByText('Add Agent'));
    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Setup);
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding);
  });

  it('shows the Low tag in the error colours when the Pearl Wallet needs a refill (row 30e)', () => {
    mockIsPearlWalletRefillRequired.mockReturnValue(true);
    render(<Sidebar />);
    expect(screen.getByText('Low').closest('.ant-tag')).toHaveClass(
      'ant-tag-error',
    );
  });

  it('uses the compact tag for Low, inset 6 px from its edge (row 67b)', () => {
    mockIsPearlWalletRefillRequired.mockReturnValue(true);
    render(<Sidebar />);
    expect(
      screen.getByText('Low').closest('[data-testid="compact-tag"]'),
    ).not.toBeNull();
  });

  it('shows the Pearl Wallet label at 14 / 20 with the Low tag 12 px after it (rows 94b, 94e)', () => {
    mockIsPearlWalletRefillRequired.mockReturnValue(true);
    render(<Sidebar />);
    expect(screen.getByText('Pearl Wallet')).toHaveClass('text-sm');
    expect(screen.getByText('Low').closest('.ant-tag')).toHaveClass('ml-12');
  });

  it('renders bottom menu items', () => {
    render(<Sidebar />);
    expect(screen.getByText('Help Center')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('renders loading skeleton when services are loading', () => {
    mockUseServices.mockReturnValue({
      services: [],
      isLoading: true,
      selectedServiceConfigId: null,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    const { container } = render(<Sidebar />);
    // Skeleton.Input renders ant-skeleton elements
    const skeletons = container.querySelectorAll('.ant-skeleton');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('renders loading skeleton when master wallet is loading', () => {
    mockUseMasterWalletContext.mockReturnValue({ isLoading: true });

    const { container } = render(<Sidebar />);
    const skeletons = container.querySelectorAll('.ant-skeleton');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('renders agent tree when services are loaded', () => {
    render(<Sidebar />);
    expect(screen.getByTestId('agent-tree-menu')).toBeInTheDocument();
  });

  it('renders support components', () => {
    render(<Sidebar />);
    expect(screen.getByTestId('backup-alert')).toBeInTheDocument();
    expect(screen.getByTestId('update-alert')).toBeInTheDocument();
    expect(screen.getByTestId('update-modal')).toBeInTheDocument();
  });

  it('renders auto-run control', () => {
    render(<Sidebar />);
    expect(screen.getByTestId('auto-run-control')).toBeInTheDocument();
  });

  it('renders no tree when there are no services', () => {
    mockUseServices.mockReturnValue({
      services: [],
      isLoading: false,
      selectedServiceConfigId: null,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);
    expect(screen.queryByTestId('agent-tree-menu')).not.toBeInTheDocument();
  });

  it('renders archive modal component', () => {
    render(<Sidebar />);
    expect(screen.getByTestId('archive-modal')).toBeInTheDocument();
  });
});
