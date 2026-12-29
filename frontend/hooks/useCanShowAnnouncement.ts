import { AgentMap, MiddlewareDeploymentStatusMap, PAGES } from '@/constants';

import { useAchievementPending } from './useAchievementPending';
import { isConnectFirstRunComplete } from './useConnectSession';
import { useOnboardingSurvey } from './useOnboardingSurvey';
import { useOnlineStatusContext } from './useOnlineStatus';
import { usePageState } from './usePageState';
import { useServices } from './useServices';
import { useStore } from './useStore';
import { useUpdateModalPending } from './useUpdateModalPending';

/** True while the main screen is open and no other automatic pop-up is open or due. */
export const useCanShowAnnouncement = (): boolean => {
  const { storeState } = useStore();
  const { pageState } = usePageState();
  const { isOnline } = useOnlineStatusContext();
  const { isModalOpen: isSurveyOpen } = useOnboardingSurvey();
  const {
    isFetched: isServicesFetched,
    selectedService,
    selectedAgentType,
  } = useServices();
  const { isAchievementPending } = useAchievementPending();
  const { isUpdateModalPending } = useUpdateModalPending();

  // Not showFirstRunModal: it also waits for the agent's server.
  const isConnectFirstRunPending =
    selectedAgentType === AgentMap.Connect &&
    selectedService?.deploymentStatus ===
      MiddlewareDeploymentStatusMap.DEPLOYED &&
    !isConnectFirstRunComplete(storeState, selectedService.service_config_id);

  return (
    pageState === PAGES.Main &&
    isOnline &&
    !isSurveyOpen &&
    // until the services load, a pending Connect first run cannot be ruled out
    !!isServicesFetched &&
    !isConnectFirstRunPending &&
    !isAchievementPending &&
    !isUpdateModalPending
  );
};
