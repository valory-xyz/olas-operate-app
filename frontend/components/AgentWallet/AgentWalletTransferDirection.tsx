import Image from 'next/image';

import { WalletTransferDirection } from '@/components/ui';

import { useAgentWallet } from './AgentWalletProvider';

const PEARL_WALLET = 'Pearl Wallet';

type AgentWalletTransferDirectionProps = { isToAgent: boolean };

export const AgentWalletTransferDirection = ({
  isToAgent,
}: AgentWalletTransferDirectionProps) => {
  const { agentName, agentImgSrc } = useAgentWallet();
  const agentImage = agentImgSrc ? (
    <Image src={agentImgSrc} alt={agentName} width={28} height={28} />
  ) : null;

  return isToAgent ? (
    <WalletTransferDirection
      from={PEARL_WALLET}
      to={agentName}
      toExtra={agentImage}
    />
  ) : (
    <WalletTransferDirection
      from={agentName}
      fromExtra={agentImage}
      to={PEARL_WALLET}
    />
  );
};
