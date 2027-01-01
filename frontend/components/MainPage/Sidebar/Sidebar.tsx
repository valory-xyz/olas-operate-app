import {
  Button,
  Flex,
  Layout,
  Menu,
  MenuProps,
  Skeleton,
  Typography,
} from 'antd';
import Image from 'next/image';
import { useCallback, useEffect, useMemo } from 'react';
import {
  TbHelpSquareRounded,
  TbPlus,
  TbSettings,
  TbWallet,
} from 'react-icons/tb';
import styled from 'styled-components';

import { FeedbackAlert } from '@/components/OnboardingSurvey/FeedbackAlert';
import { CompactTag } from '@/components/ui';
import { ACTIVE_AGENTS, AGENT_CONFIG } from '@/config/agents';
import {
  AgentMap,
  AgentType,
  ANTD_BREAKPOINTS,
  COLOR,
  PAGES,
  Pages,
  SETUP_SCREEN,
  SIDER_WIDTH,
  UNKNOWN_AGENT_NAME,
} from '@/constants';
import {
  useAgentRunning,
  useAllInstancesRewardStatus,
  useBalanceAndRefillRequirementsContext,
  useMasterWalletContext,
  usePageState,
  useServices,
  useSetup,
} from '@/hooks';
import { Nullable } from '@/types';
import {
  getServiceEvmChainId,
  getServiceInstanceName,
  isServiceOfAgent,
} from '@/utils';
import { sortServicesAsSidebar } from '@/utils/serviceOrder';

import { BackupSeedPhraseAlert } from '../BackupSeedPhraseAlert';
import { useSidebarAgents } from '../hooks/useSidebarAgents';
import { UpdateAvailableAlert } from '../UpdateAvailableAlert/UpdateAvailableAlert';
import { UpdateAvailableModal } from '../UpdateAvailableAlert/UpdateAvailableModal';
import { AgentTreeMenu } from './AgentTreeMenu';
import { ArchiveAgentModal } from './ArchiveAgentModal';
import { AutoRunControl } from './AutoRunControl';
import { BackupWalletAlert } from './BackupWalletAlert';
import { useAutoOpenUpdateModal } from './hooks/useAutoOpenUpdateModal';
import { useListFade } from './hooks/useListFade';
import { useSidebarTabs } from './hooks/useSidebarTabs';
import { SidebarTabs } from './SidebarTabs';
import { SidebarAgentGroup } from './types';

const { Sider } = Layout;
const { Text } = Typography;

const SIDEBAR_BREAKPOINT = 'md';

const SiderContainer = styled.div`
  display: flex;
  border-right: 1px solid ${COLOR.GRAY_4};
  height: 100vh;
  .ant-layout-sider-children {
    @media (min-width: ${ANTD_BREAKPOINTS[SIDEBAR_BREAKPOINT] + 1}px) {
      display: flex;
      width: 100%;
    }
  }
`;

const SidebarHeader = styled.div<{ $areTabsShown: boolean }>`
  padding: 16px 16px ${({ $areTabsShown }) => ($areTabsShown ? 12 : 16)}px;
`;

const AgentListScrollArea = styled.div<{
  $fadeTop: boolean;
  $fadeBottom: boolean;
}>`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  mask-image: linear-gradient(
    to bottom,
    ${({ $fadeTop }) => ($fadeTop ? 'transparent' : 'black')} 0%,
    black 16px,
    black calc(100% - 16px),
    ${({ $fadeBottom }) => ($fadeBottom ? 'transparent' : 'black')} 100%
  );
`;

const ResponsiveButton = styled(Button)`
  @media (max-width: ${ANTD_BREAKPOINTS[SIDEBAR_BREAKPOINT]}px) {
    > span:not(.ant-btn-icon) {
      display: none;
    }
  }
`;

const AgentMenuLoading = () => (
  <Flex vertical gap={8}>
    <Skeleton.Input active block />
    <Skeleton.Input active block />
  </Flex>
);

// The window control dots sit in a separate fixed bar, so the logo's top margin also clears them.
const LogoRow = styled(Flex)`
  && {
    margin: 36px 0 24px;
  }
`;

const MyAgentsHeader = () => (
  <LogoRow justify="center">
    <Image src="/happy-robot.svg" alt="Happy Robot" width={40} height={40} />
  </LogoRow>
);

const PearlWalletLabel = () => {
  const { isPearlWalletRefillRequired } =
    useBalanceAndRefillRequirementsContext();

  return (
    <Flex>
      <Text className="text-sm">Pearl Wallet</Text>
      {isPearlWalletRefillRequired && (
        <CompactTag color="error" className="ml-12" bordered={false}>
          Low
        </CompactTag>
      )}
    </Flex>
  );
};

const bottomMenuItems: MenuProps['items'] = [
  {
    key: PAGES.PearlWallet,
    icon: <TbWallet size={20} />,
    label: <PearlWalletLabel />,
  },
  {
    key: PAGES.HelpAndSupport,
    icon: <TbHelpSquareRounded size={20} />,
    label: 'Help Center',
  },
  { key: PAGES.Settings, icon: <TbSettings size={20} />, label: 'Settings' },
];

export const Sidebar = () => {
  const { goto: gotoSetup } = useSetup();
  const { pageState, goto: gotoPage } = usePageState();
  const {
    services,
    unreadableAgents,
    isLoading,
    selectedServiceConfigId,
    updateSelectedServiceConfigId,
  } = useServices();
  const { isLoading: isMasterWalletLoading } = useMasterWalletContext();

  const {
    isOpen: isUpdateModalOpen,
    open: openUpdateModal,
    close: closeUpdateModal,
  } = useAutoOpenUpdateModal();

  const {
    pendingArchiveInstanceId,
    setPendingArchiveInstanceId,
    pendingArchiveInstanceName,
    handleArchiveConfirm,
    archivedInstances,
  } = useSidebarAgents();

  const rewardStatusByConfigId = useAllInstancesRewardStatus();

  const agentGroups = useMemo<SidebarAgentGroup[]>(() => {
    if (!services) return [];

    const groupMap = new Map<Nullable<AgentType>, SidebarAgentGroup>();

    for (const service of sortServicesAsSidebar(services, archivedInstances)) {
      if (archivedInstances.includes(service.service_config_id)) continue;

      const agentEntry = ACTIVE_AGENTS.find(([, config]) =>
        isServiceOfAgent(service, config),
      );
      if (!agentEntry) continue;

      const [agentType, config] = agentEntry;

      if (!groupMap.has(agentType)) {
        groupMap.set(agentType, { agentType, instances: [] });
      }

      const chainId = getServiceEvmChainId(service, config);
      groupMap.get(agentType)!.instances.push({
        serviceConfigId: service.service_config_id,
        name: getServiceInstanceName(service, config.displayName, chainId),
        logoChainId: agentType === AgentMap.Connect ? chainId : undefined,
        hasEarnedRewards: rewardStatusByConfigId.get(service.service_config_id),
      });
    }

    for (const { serviceConfigId, agentType } of unreadableAgents ?? []) {
      if (archivedInstances.includes(serviceConfigId)) continue;
      const group = groupMap.get(agentType) ?? { agentType, instances: [] };
      group.instances.push({
        serviceConfigId,
        name: agentType
          ? AGENT_CONFIG[agentType].displayName
          : UNKNOWN_AGENT_NAME,
        isUnreadable: true,
      });
      groupMap.set(agentType, group);
    }

    return Array.from(groupMap.values());
  }, [services, unreadableAgents, archivedInstances, rewardStatusByConfigId]);

  const { runningServiceConfigId } = useAgentRunning();

  const runningServiceConfigIds = useMemo(() => {
    const set = new Set<string>();
    if (runningServiceConfigId) {
      set.add(runningServiceConfigId);
    }
    return set;
  }, [runningServiceConfigId]);

  const {
    hasTabs,
    openTab,
    setOpenTab,
    openGroups,
    listKey,
    isRunningInClosedTab,
  } = useSidebarTabs({
    agentGroups,
    selectedServiceConfigId,
    runningServiceConfigId,
  });
  const { fade, ref: scrollAreaRef } = useListFade(openTab);
  const isAgentListLoading = isLoading || isMasterWalletLoading;
  const areTabsShown = hasTabs && !isAgentListLoading;

  // If selected instance is not in any group, select the first available
  useEffect(() => {
    if (!services) return;
    if (!selectedServiceConfigId) return;
    // Until then, an agent missing from `services` may be one that can't be read.
    if (
      !unreadableAgents &&
      !services.some((s) => s.service_config_id === selectedServiceConfigId)
    ) {
      return;
    }

    const isSelectedAvailable = agentGroups.some((group) =>
      group.instances.some(
        (instance) => instance.serviceConfigId === selectedServiceConfigId,
      ),
    );
    if (isSelectedAvailable) return;

    const firstInstance = agentGroups[0]?.instances[0];
    if (firstInstance) {
      updateSelectedServiceConfigId(firstInstance.serviceConfigId);
    }
  }, [
    agentGroups,
    selectedServiceConfigId,
    services,
    unreadableAgents,
    updateSelectedServiceConfigId,
  ]);

  const handleInstanceSelect = useCallback(
    (serviceConfigId: string) => {
      updateSelectedServiceConfigId(serviceConfigId);
      gotoPage(PAGES.Main);
    },
    [updateSelectedServiceConfigId, gotoPage],
  );

  const handleBottomMenuClick = useCallback<NonNullable<MenuProps['onClick']>>(
    ({ key }) => gotoPage(key as Pages),
    [gotoPage],
  );

  const selectedBottomMenuKey = useMemo(() => {
    if (bottomMenuItems.find((item) => item?.key === pageState)) {
      return [pageState];
    }
    return selectedServiceConfigId ? [selectedServiceConfigId] : [];
  }, [pageState, selectedServiceConfigId]);

  return (
    <SiderContainer>
      <Sider breakpoint={SIDEBAR_BREAKPOINT} theme="light" width={SIDER_WIDTH}>
        <Flex
          vertical
          flex={1}
          justify="space-between"
          style={{ height: '100%' }}
        >
          <Flex vertical style={{ overflow: 'hidden' }}>
            <SidebarHeader $areTabsShown={areTabsShown}>
              <MyAgentsHeader />
              <Flex justify="space-between" align="center">
                <Text
                  className="font-weight-500"
                  style={{ fontSize: 16, lineHeight: '24px' }}
                >
                  My agents
                </Text>
                <AutoRunControl />
              </Flex>
              {areTabsShown && (
                <div className="mt-12">
                  <SidebarTabs
                    openTab={openTab}
                    isRunningInClosedTab={isRunningInClosedTab}
                    onChange={setOpenTab}
                  />
                </div>
              )}
            </SidebarHeader>

            <AgentListScrollArea
              ref={scrollAreaRef}
              $fadeTop={fade.top}
              $fadeBottom={fade.bottom}
              className="px-16"
            >
              {isAgentListLoading ? (
                <AgentMenuLoading />
              ) : openGroups.length > 0 ? (
                <AgentTreeMenu
                  key={listKey}
                  groups={openGroups}
                  selectedServiceConfigId={selectedServiceConfigId}
                  runningServiceConfigIds={runningServiceConfigIds}
                  totalInstanceCount={agentGroups.reduce(
                    (sum, g) => sum + g.instances.length,
                    0,
                  )}
                  onGroupSelect={handleInstanceSelect}
                  onInstanceSelect={handleInstanceSelect}
                  onArchiveRequest={setPendingArchiveInstanceId}
                />
              ) : hasTabs ? (
                <Text className="text-sm text-neutral-tertiary">
                  No Connect agents yet
                </Text>
              ) : null}
            </AgentListScrollArea>

            <div className="px-16 mt-16">
              <ResponsiveButton
                size="middle"
                className="flex mx-auto w-full"
                onClick={() => {
                  gotoPage(PAGES.Setup);
                  gotoSetup(SETUP_SCREEN.AgentOnboarding);
                }}
                icon={<TbPlus size={20} />}
              >
                Add Agent
              </ResponsiveButton>
            </div>
          </Flex>

          <div className="p-16">
            <BackupSeedPhraseAlert />
            <BackupWalletAlert />
            <UpdateAvailableAlert onOpen={openUpdateModal} />
            <FeedbackAlert />
            <UpdateAvailableModal
              isOpen={isUpdateModalOpen}
              onClose={closeUpdateModal}
            />

            <Menu
              selectedKeys={selectedBottomMenuKey}
              mode="inline"
              inlineIndent={12}
              onClick={handleBottomMenuClick}
              items={bottomMenuItems}
            />
          </div>
        </Flex>
      </Sider>

      <ArchiveAgentModal
        agentName={pendingArchiveInstanceName}
        open={!!pendingArchiveInstanceId}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setPendingArchiveInstanceId(undefined)}
      />
    </SiderContainer>
  );
};
