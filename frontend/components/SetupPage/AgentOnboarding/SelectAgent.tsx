import { Flex, Typography } from 'antd';
import Image from 'next/image';
import { useMemo } from 'react';
import { LuConstruction } from 'react-icons/lu';
import styled from 'styled-components';

import { BetaTag, LegacyTag } from '@/components/ui';
import { ACTIVE_AGENTS } from '@/config/agents';
import { AgentType, COLOR } from '@/constants';
import { useServices } from '@/hooks';
import { getAgentListRank, isLegacyTagShown } from '@/utils';

import { ArchivedAgentsList } from './ArchivedAgentsList';

const { Text } = Typography;

export const AGENT_TAB = {
  New: 'new',
  Archived: 'archived',
} as const;

type AgentTab = (typeof AGENT_TAB)[keyof typeof AGENT_TAB];

const AgentSelectionContainer = styled(Flex)<{ active?: boolean }>`
  padding: 12px 24px;
  cursor: pointer;
  background-color: ${({ active }) => (active ? COLOR.GRAY_1 : COLOR.WHITE)};
  border-bottom: 1px solid ${COLOR.GRAY_4};
  &:hover {
    background-color: ${({ active }) =>
      active ? COLOR.GRAY_1 : COLOR.BACKGROUND};
  }
`;

const UnderConstructionTag = styled(Flex)`
  && {
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    border: 1px solid ${COLOR.BORDER_COLOR.WARNING.DEFAULT};
    border-radius: 6px;
    color: ${COLOR.TEXT_COLOR.WARNING.DEFAULT};
    background-color: ${COLOR.BG.WARNING.DEFAULT};
  }
`;

const InstanceTag = styled(Flex)`
  padding: 2px 6px;
  border: 1px solid ${COLOR.GRAY_3};
  border-radius: 6px;
`;

const RowInstanceTag = styled(InstanceTag)`
  && {
    box-sizing: border-box;
    height: 24px;
    padding: 0 5px;
    background-color: ${COLOR.WHITE};
  }
`;

type InstanceCountProps = {
  count: number;
  isListRow?: boolean;
};

export const InstanceCount = ({ count, isListRow }: InstanceCountProps) => {
  if (!count) return null;

  const Tag = isListRow ? RowInstanceTag : InstanceTag;

  return (
    <Tag align="center">
      <Text type="secondary" className="text-sm">
        You own {count}
      </Text>
    </Tag>
  );
};

type SelectYourAgentListProps = {
  onSelectYourAgent: (agentType: AgentType) => void;
  selectedAgent?: AgentType;
};

const SelectYourAgentList = ({
  onSelectYourAgent,
  selectedAgent,
}: SelectYourAgentListProps) => {
  const { getInstancesOfAgentType } = useServices();

  const agents = useMemo(
    () =>
      [...ACTIVE_AGENTS]
        // Fully retired agents are hidden from selection entirely.
        .filter(([, config]) => !config.isFullyRetired)
        .sort(
          ([typeA, configA], [typeB, configB]) =>
            getAgentListRank(typeA, configA) - getAgentListRank(typeB, configB),
        ),
    [],
  );

  return (
    <>
      {agents.map(([agentType, agentConfig]) => {
        const instanceCount = getInstancesOfAgentType(agentType).length;

        return (
          <AgentSelectionContainer
            key={agentType}
            active={selectedAgent === agentType}
            onClick={() => onSelectYourAgent(agentType as AgentType)}
            gap={16}
            align="center"
          >
            <Image
              src={`/agent-${agentType}-icon.png`}
              alt={`${agentConfig.displayName} icon`}
              width={40}
              height={40}
              style={{ borderRadius: 8 }}
            />
            <Flex align="center" gap={12} style={{ flex: 1 }}>
              <Text>{agentConfig.displayName}</Text>
              {agentConfig.isBeta && <BetaTag />}
              {isLegacyTagShown(agentConfig) && <LegacyTag />}
              {(agentConfig.isUnderConstruction ||
                agentConfig.isAddingNewBlocked) && (
                <UnderConstructionTag
                  align="center"
                  justify="center"
                  data-testid="under-construction-tag"
                >
                  <LuConstruction size={16} />
                </UnderConstructionTag>
              )}
            </Flex>
            <InstanceCount count={instanceCount} isListRow />
          </AgentSelectionContainer>
        );
      })}
    </>
  );
};

type SelectAgentProps = {
  selectedAgent?: AgentType;
  selectedArchivedInstance?: string;
  activeTab: AgentTab;
  onSelectYourAgent: (agentType: AgentType) => void;
  onSelectArchivedInstance: (serviceConfigId: string) => void;
};

/**
 * Display the onboarding of the selected agent.
 */
export const SelectAgent = ({
  selectedAgent,
  selectedArchivedInstance,
  activeTab,
  onSelectYourAgent,
  onSelectArchivedInstance,
}: SelectAgentProps) => {
  return (
    <>
      {activeTab === AGENT_TAB.New ? (
        <SelectYourAgentList
          onSelectYourAgent={onSelectYourAgent}
          selectedAgent={selectedAgent}
        />
      ) : (
        <ArchivedAgentsList
          selectedInstance={selectedArchivedInstance}
          onSelectInstance={onSelectArchivedInstance}
        />
      )}
    </>
  );
};
