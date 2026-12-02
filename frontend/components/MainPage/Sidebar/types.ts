import { AgentType, EvmChainId } from '@/constants';

export type SidebarInstance = {
  name: string;
  serviceConfigId: string;
  /** Set only where instances are told apart by chain (Connect). */
  logoChainId?: EvmChainId;
  hasEarnedRewards?: boolean;
};

export type SidebarAgentGroup = {
  agentType: AgentType;
  instances: SidebarInstance[];
};
