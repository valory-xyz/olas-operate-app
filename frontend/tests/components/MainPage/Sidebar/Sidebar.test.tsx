import { fireEvent, render, screen } from '@testing-library/react';

// Import after mocks
import { Sidebar } from '../../../../components/MainPage/Sidebar/Sidebar';
import { PAGES, SETUP_SCREEN } from '../../../../constants';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  MOCK_SERVICE_CONFIG_ID_2,
  MOCK_SERVICE_CONFIG_ID_3,
} from '../../../helpers/factories';

// jsdom does not provide ResizeObserver
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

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
    isPearlWalletRefillRequired: false,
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
  AgentTreeMenu: (props: {
    groups: Array<{
      agentType: string;
      instances: Array<{
        serviceConfigId: string;
        name: string;
        chainId?: number;
      }>;
    }>;
  }) => (
    <div data-testid="agent-tree-menu">
      {props.groups.map((g) => (
        <div key={g.agentType} data-testid={`group-${g.agentType}`}>
          {g.instances.map((i) => (
            <div key={i.serviceConfigId} data-chain-id={i.chainId}>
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

jest.mock('../../../../components/MainPage/hooks/useSidebarAgents', () => ({
  useSidebarAgents: () => ({
    pendingArchiveInstanceId: undefined,
    setPendingArchiveInstanceId: jest.fn(),
    pendingArchiveInstanceName: null,
    handleArchiveConfirm: jest.fn(),
    archivedInstances: [],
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

describe('Sidebar chain logos', () => {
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
        {
          ...mockServiceWithConfig(
            MOCK_SERVICE_CONFIG_ID_2,
            'valory/connect:0.1.0',
          ),
          home_chain: 'celo',
          agent_release: {
            is_aea: false,
            repository: { owner: 'valory-xyz', name: 'connect', version: 'v1' },
          },
        },
      ],
      isLoading: false,
      selectedServiceConfigId: DEFAULT_SERVICE_CONFIG_ID,
      updateSelectedServiceConfigId: mockUpdateSelectedServiceConfigId,
      getAgentTypeFromService: mockGetAgentTypeFromService,
    });

    render(<Sidebar />);

    const connectRow = screen
      .getByTestId('group-connect')
      .querySelector('[data-chain-id]');
    expect(connectRow).toHaveAttribute('data-chain-id', '42220');
    expect(
      screen.getByTestId('group-trader').querySelector('[data-chain-id]'),
    ).toBeNull();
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
        {
          ...mockServiceWithConfig(
            MOCK_SERVICE_CONFIG_ID_2,
            'valory/connect:0.1.0',
          ),
          home_chain: 'polygon',
        },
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
    expect(
      screen.getByTestId('group-connect').querySelector('[data-chain-id]'),
    ).toHaveAttribute('data-chain-id', '137');
  });

  it('gives each instance its own chain', () => {
    const connectOn = (serviceConfigId: string, home_chain: string) => ({
      ...mockServiceWithConfig(serviceConfigId, 'valory/connect:0.1.0'),
      home_chain,
    });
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

  it('navigates to setup on "Add Agent" click', () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByText('Add Agent'));
    expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Setup);
    expect(mockGotoSetup).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding);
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
