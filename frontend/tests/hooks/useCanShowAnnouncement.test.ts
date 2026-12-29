import { renderHook } from '@testing-library/react';

import { AgentMap } from '../../constants/agent';
import { MiddlewareDeploymentStatusMap } from '../../constants/deployment';
import { PAGES } from '../../constants/pages';
import { useAchievementPending } from '../../hooks/useAchievementPending';
import { useCanShowAnnouncement } from '../../hooks/useCanShowAnnouncement';
import { useOnboardingSurvey } from '../../hooks/useOnboardingSurvey';
import { useOnlineStatusContext } from '../../hooks/useOnlineStatus';
import { usePageState } from '../../hooks/usePageState';
import { useServices } from '../../hooks/useServices';
import { useStore } from '../../hooks/useStore';
import { useUpdateModalPending } from '../../hooks/useUpdateModalPending';
import { DEFAULT_SERVICE_CONFIG_ID } from '../helpers/factories';

// Breaks the config/chains ↔ constants/providers cycle; see tests/TEST_PLAN.md.
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../hooks/useAchievementPending', () => ({
  useAchievementPending: jest.fn(),
}));
jest.mock('../../hooks/useOnboardingSurvey', () => ({
  useOnboardingSurvey: jest.fn(),
}));
jest.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatusContext: jest.fn(),
}));
jest.mock('../../hooks/usePageState', () => ({ usePageState: jest.fn() }));
jest.mock('../../hooks/useServices', () => ({ useServices: jest.fn() }));
jest.mock('../../hooks/useStore', () => ({ useStore: jest.fn() }));
jest.mock('../../hooks/useUpdateModalPending', () => ({
  useUpdateModalPending: jest.fn(),
}));

type Setup = {
  pageState?: string;
  isOnline?: boolean;
  isSurveyOpen?: boolean;
  isFetched?: boolean;
  selectedAgentType?: string;
  deploymentStatus?: number;
  firstRunCompleted?: Record<string, boolean>;
  isAchievementPending?: boolean;
  isUpdateModalPending?: boolean;
};

const setup = ({
  pageState = PAGES.Main,
  isOnline = true,
  isSurveyOpen = false,
  isFetched = true,
  selectedAgentType = AgentMap.PredictTrader,
  deploymentStatus = MiddlewareDeploymentStatusMap.DEPLOYED,
  firstRunCompleted = {},
  isAchievementPending = false,
  isUpdateModalPending = false,
}: Setup = {}) => {
  (usePageState as jest.Mock).mockReturnValue({ pageState });
  (useOnlineStatusContext as jest.Mock).mockReturnValue({ isOnline });
  (useOnboardingSurvey as jest.Mock).mockReturnValue({
    isModalOpen: isSurveyOpen,
  });
  (useServices as jest.Mock).mockReturnValue({
    isFetched,
    selectedAgentType,
    selectedService: {
      service_config_id: DEFAULT_SERVICE_CONFIG_ID,
      deploymentStatus,
    },
  });
  (useStore as jest.Mock).mockReturnValue({
    storeState: { connect: { firstRunCompleted } },
  });
  (useAchievementPending as jest.Mock).mockReturnValue({
    isAchievementPending,
  });
  (useUpdateModalPending as jest.Mock).mockReturnValue({
    isUpdateModalPending,
  });
  return renderHook(() => useCanShowAnnouncement()).result.current;
};

describe('useCanShowAnnouncement', () => {
  it('allows an announcement on the main screen with nothing else open', () => {
    expect(setup()).toBe(true);
  });

  it.each<[string, Setup]>([
    ['the user is in setup', { pageState: PAGES.Setup }],
    ['another page is open', { pageState: PAGES.Settings }],
    ['"No Internet Connection" is open', { isOnline: false }],
    ['the onboarding survey is open', { isSurveyOpen: true }],
    ['an achievement is pending', { isAchievementPending: true }],
    ['"Update Available" is open or due', { isUpdateModalPending: true }],
    ['the services have not loaded', { isFetched: false }],
    [
      "a running Connect's first run is pending",
      { selectedAgentType: AgentMap.Connect },
    ],
  ])('holds announcements back while %s', (_, overrides) => {
    expect(setup(overrides)).toBe(false);
  });

  it.each<[string, Setup]>([
    [
      'a stopped Connect before its first run',
      {
        selectedAgentType: AgentMap.Connect,
        deploymentStatus: MiddlewareDeploymentStatusMap.STOPPED,
      },
    ],
    [
      'a running Connect after its first run',
      {
        selectedAgentType: AgentMap.Connect,
        firstRunCompleted: { [DEFAULT_SERVICE_CONFIG_ID]: true },
      },
    ],
  ])('allows an announcement for %s', (_, overrides) => {
    expect(setup(overrides)).toBe(true);
  });
});
