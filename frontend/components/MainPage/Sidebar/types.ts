import { AgentType, EvmChainId } from '@/constants';
import { Nullable } from '@/types';

export type SidebarInstance = {
  name: string;
  serviceConfigId: string;
  /** Set only where instances are told apart by chain (Connect). */
  logoChainId?: EvmChainId;
  hasEarnedRewards?: boolean;
  isUnreadable?: boolean;
};

export type SidebarAgentGroup = {
  agentType: Nullable<AgentType>;
  instances: SidebarInstance[];
};
