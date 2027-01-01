import { Button, Flex, Typography } from 'antd';

import { Alert } from '@/components/ui';
import {
  useAgentFundingRequests,
  useAgentWalletBalanceStatus,
  useServices,
} from '@/hooks';
import { isInStakingMode } from '@/utils/stakingProgram';

const { Text } = Typography;

type AgentLowBalanceAlertProps = {
  onFund: () => void;
};

export const AgentLowBalanceAlert = ({ onFund }: AgentLowBalanceAlertProps) => {
  const { isAgentBalanceLow, agentTokenRequirementsFormatted } =
    useAgentFundingRequests();
  const { status: balanceStatus } = useAgentWalletBalanceStatus();
  const { selectedAgentConfig, selectedService } = useServices();
  // Staking requirements apply only to a staked instance: an unstaked Connect
  // has none.
  const hasStakingRequirements =
    isInStakingMode(
      selectedAgentConfig,
      selectedAgentConfig.evmHomeChainId,
      selectedService,
    ) === true;

  if (!isAgentBalanceLow || balanceStatus === 'never_read') return null;

  return (
    <Alert
      wide
      showIcon
      className="mt-16"
      type="error"
      message={
        <>
          <Flex vertical gap={4}>
            <Text className="text-sm font-weight-500">
              Low Agent Wallet Balance
            </Text>
            <Text className="text-sm">
              Fund your agent with at least{' '}
              <span className="font-weight-500">
                {agentTokenRequirementsFormatted}
              </span>{' '}
              to keep running your agent. It&apos;s needed for the agent to
              perform on-chain activity
              {hasStakingRequirements ? ' and meet staking requirements' : ''}.
            </Text>
          </Flex>
          <Button onClick={onFund} size="small" className="mt-8">
            Fund Agent
          </Button>
        </>
      }
    />
  );
};
