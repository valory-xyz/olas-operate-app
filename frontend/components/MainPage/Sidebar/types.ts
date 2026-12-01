import { AgentType, EvmChainId } from '@/constants';

export type SidebarInstance = {
  name: string;
  serviceConfigId: string;
  /** Shown as a logo before the name; set for Connect instances only. */
  chainId?: EvmChainId;
  hasEarnedRewards?: boolean;
};

export type SidebarAgentGroup = {
  agentType: AgentType;
  instances: SidebarInstance[];
};
