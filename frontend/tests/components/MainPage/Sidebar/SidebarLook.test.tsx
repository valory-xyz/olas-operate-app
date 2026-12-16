import { render, screen } from '@testing-library/react';

import { AutoRunControl } from '../../../../components/MainPage/Sidebar/AutoRunControl';
import { Sidebar } from '../../../../components/MainPage/Sidebar/Sidebar';
import { COLOR, PAGES } from '../../../../constants';
import { styledRulesOf } from '../../../helpers/styledRules';

// Unlike Sidebar.test.tsx and AutoRunControl.test.tsx, this suite keeps the real
// styled-components so the rules it writes can be read back.

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

jest.mock(
  'ethers-multicall',
  () =>
    jest.requireActual('../../../mocks/ethersMulticall').ethersMulticallMock,
);
jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../config/providers', () => ({}));

let mockAutoRunEnabled = false;
jest.mock('../../../../context/AutoRunProvider', () => ({
  useAutoRunContext: () => ({
    enabled: mockAutoRunEnabled,
    includedInstances: [],
    excludedInstances: [],
    configExcludedInstances: [],
    eligibilityByInstance: {},
    isToggling: false,
    setEnabled: jest.fn(),
    includeInstance: jest.fn(),
    excludeInstance: jest.fn(),
  }),
}));

jest.mock('../../../../hooks', () => ({
  useServices: () => ({
    services: [],
    isLoading: false,
    selectedService: undefined,
    selectedServiceConfigId: undefined,
    updateSelectedServiceConfigId: jest.fn(),
    getAgentTypeFromService: jest.fn(),
  }),
  useService: () => ({ isServiceTransitioning: false }),
  useAgentRunning: () => ({ runningServiceConfigId: null }),
  useMasterWalletContext: () => ({ isLoading: false }),
  usePageState: () => ({ pageState: PAGES.Main, goto: jest.fn() }),
  useSetup: () => ({ goto: jest.fn() }),
  useBalanceAndRefillRequirementsContext: () => ({
    isPearlWalletRefillRequired: false,
  }),
  useIsInitiallyFunded: () => ({ isInstanceInitiallyFunded: () => true }),
  useAllInstancesRewardStatus: () => new Map(),
  useBackupOwnerStatus: () => ({}),
  useBackupWalletUpdatePrompt: () => ({ isUpdatePromptVisible: false }),
}));

jest.mock('../../../../components/MainPage/BackupSeedPhraseAlert', () => ({
  BackupSeedPhraseAlert: () => null,
}));
jest.mock('../../../../components/OnboardingSurvey/FeedbackAlert', () => ({
  FeedbackAlert: () => null,
}));
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableAlert',
  () => ({ UpdateAvailableAlert: () => null }),
);
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableModal',
  () => ({ UpdateAvailableModal: () => null }),
);
jest.mock('../../../../components/MainPage/Sidebar/AgentTreeMenu', () => ({
  AgentTreeMenu: () => null,
}));
jest.mock('../../../../components/MainPage/Sidebar/ArchiveAgentModal', () => ({
  ArchiveAgentModal: () => null,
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

const autoRunPill = () =>
  screen.getByText(mockAutoRunEnabled ? 'On' : 'Off').closest('.ant-flex')!
    .parentElement!.parentElement!;

describe('Sidebar look with real styled-components', () => {
  it('fills the auto-run pill grey when off (row 185j)', () => {
    mockAutoRunEnabled = false;
    render(<AutoRunControl />);
    expect(styledRulesOf(autoRunPill())).toContain(
      `background-color:${COLOR.GRAY_1};`,
    );
  });

  it('fills the auto-run pill light purple when on (row 185j)', () => {
    mockAutoRunEnabled = true;
    render(<AutoRunControl />);
    expect(styledRulesOf(autoRunPill())).toContain(
      `background-color:${COLOR.PURPLE_LIGHT_3};`,
    );
  });

  it('sets the logo 36 px from the top and 24 px above the agents (rows 185b, 185c)', () => {
    render(<Sidebar />);
    const logoRow = screen.getByAltText('Happy Robot').parentElement!;
    expect(styledRulesOf(logoRow)).toContain('{margin:36px 0 24px;}');
  });
});
