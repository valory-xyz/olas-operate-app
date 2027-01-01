import { Flex, Typography } from 'antd';
import Image from 'next/image';
import { ReactNode } from 'react';
import styled from 'styled-components';

import { AGENT_CONFIG } from '@/config/agents';
import { AgentType, COLOR, UNKNOWN_AGENT_NAME } from '@/constants';
import { Nullable } from '@/types';

import { BetaTag } from './BetaTag';

const { Text } = Typography;

export const TreeLine = styled.div`
  width: 16px;
  flex-shrink: 0;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 1.5px;
    background: ${COLOR.GRAY_4};
    border-radius: 1px;
  }
`;

export const getAgentTypeName = (agentType: Nullable<AgentType>) =>
  agentType ? AGENT_CONFIG[agentType].displayName : UNKNOWN_AGENT_NAME;

type AgentGroupHeaderProps = {
  agentType: Nullable<AgentType>;
  /** Sidebar navigation row look: rounder thumbnail, wider name-to-tag gap. */
  isNavItem?: boolean;
  /** Rendered after the display name (e.g. running dot). */
  children?: ReactNode;
};

/** Agent icon + display name. Pass children for trailing elements. */
export const AgentGroupHeader = ({
  agentType,
  isNavItem,
  children,
}: AgentGroupHeaderProps) => {
  const config = agentType && AGENT_CONFIG[agentType];
  const name = getAgentTypeName(agentType);
  return (
    <>
      {agentType && (
        <Image
          src={`/agent-${agentType}-icon.png`}
          alt={name}
          width={28}
          height={28}
          style={{ borderRadius: isNavItem ? 6 : 5.25 }}
        />
      )}
      <Flex
        justify="space-between"
        align="center"
        style={{ flex: 1, minWidth: 0 }}
      >
        <Flex align="center" gap={isNavItem ? 10 : 8} style={{ minWidth: 0 }}>
          <Text ellipsis style={{ fontSize: 14, lineHeight: '20px' }}>
            {name}
          </Text>
          {config?.isBeta && <BetaTag />}
        </Flex>
        {children}
      </Flex>
    </>
  );
};

export type AgentTreeInstance = {
  serviceConfigId: string;
  name: string;
};

type InstanceListProps = {
  instances: AgentTreeInstance[];
  /** Render trailing content per instance (action button, running dot, etc.). */
  renderTrailing?: (serviceConfigId: string) => React.ReactNode;
};

/**
 * Tree-indented list of instances with a vertical tree line.
 * Used by both the sidebar tree and the auto-run popover.
 */
export const InstanceList = ({
  instances,
  renderTrailing,
}: InstanceListProps) => (
  <Flex style={{ padding: '4px 0 4px 8px' }} gap={10}>
    <TreeLine />
    <Flex vertical style={{ flex: 1, minWidth: 0 }}>
      {instances.map((instance) => (
        <Flex
          key={instance.serviceConfigId}
          align="center"
          justify="space-between"
          gap={8}
          style={{ padding: '4px 0' }}
        >
          <Text ellipsis style={{ fontSize: 14, lineHeight: '20px' }}>
            {instance.name}
          </Text>
          {renderTrailing?.(instance.serviceConfigId)}
        </Flex>
      ))}
    </Flex>
  </Flex>
);

type AgentGroupProps = {
  agentType: AgentType;
  instances: AgentTreeInstance[];
  /** Rendered after the display name in the group header. */
  headerTrailing?: React.ReactNode;
  /** Render trailing content per instance row. */
  renderInstanceTrailing?: (serviceConfigId: string) => React.ReactNode;
};

/** A complete agent group: header + indented instance list. */
export const AgentGroup = ({
  agentType,
  instances,
  headerTrailing,
  renderInstanceTrailing,
}: AgentGroupProps) => (
  <Flex vertical>
    <Flex align="center" gap={8} style={{ padding: '4px 0' }}>
      <AgentGroupHeader agentType={agentType}>
        {headerTrailing}
      </AgentGroupHeader>
    </Flex>
    <InstanceList
      instances={instances}
      renderTrailing={renderInstanceTrailing}
    />
  </Flex>
);
