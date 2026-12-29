import { AgentMap, AgentType } from '@/constants/agent';
import { AgentConfig } from '@/types/Agent';

/** Agent rank, lower first: orders "Select your agent" and splits the sidebar tabs. */
export const AGENT_LIST_RANK = {
  Connect: 0,
  Current: 1,
  Legacy: 2,
  Blocked: 3,
} as const;

export type AgentListRank =
  (typeof AGENT_LIST_RANK)[keyof typeof AGENT_LIST_RANK];

const isBlockedOrRetired = (config: AgentConfig) =>
  !!config.isUnderConstruction ||
  !!config.isAddingNewBlocked ||
  !!config.isPhasedOut ||
  !!config.isFullyRetired;

export const isLegacyTagShown = (config: AgentConfig) =>
  !!config.isLegacy && !isBlockedOrRetired(config);

export const getAgentListRank = (
  agentType: AgentType,
  config: AgentConfig,
): AgentListRank => {
  if (isBlockedOrRetired(config)) return AGENT_LIST_RANK.Blocked;
  if (agentType === AgentMap.Connect) return AGENT_LIST_RANK.Connect;
  if (config.isLegacy) return AGENT_LIST_RANK.Legacy;
  return AGENT_LIST_RANK.Current;
};

export type SidebarTab = 'current' | 'legacy';

export const getSidebarTab = (
  agentType: AgentType,
  config: AgentConfig,
): SidebarTab =>
  getAgentListRank(agentType, config) >= AGENT_LIST_RANK.Legacy
    ? 'legacy'
    : 'current';
