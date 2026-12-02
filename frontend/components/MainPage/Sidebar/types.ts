import { AgentType, EvmChainId } from '@/constants';

export type SidebarInstance = {
  name: string;
  serviceConfigId: string;
  /**
   * The chain whose logo shows before the name. Set only for an agent whose
   * instances are told apart by chain (Connect); not "this instance's chain".
   */
  logoChainId?: EvmChainId;
  hasEarnedRewards?: boolean;
};

export type SidebarAgentGroup = {
  agentType: AgentType;
  instances: SidebarInstance[];
};
