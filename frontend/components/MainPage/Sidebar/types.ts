import { AgentType, EvmChainId } from '@/constants';

export type SidebarInstance = {
  name: string;
  serviceConfigId: string;
  chainId?: EvmChainId;
  hasEarnedRewards?: boolean;
};

export type SidebarAgentGroup = {
  agentType: AgentType;
  instances: SidebarInstance[];
};
