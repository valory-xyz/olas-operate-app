import { Button, Flex, Typography } from 'antd';

import { Alert, MainContentContainer } from '@/components/ui';
import { useSupportModal } from '@/context/SupportModalProvider';
import { UnreadableAgent as UnreadableAgentType } from '@/types';

const { Text } = Typography;

const MESSAGE: Record<UnreadableAgentType['reason'], string> = {
  technicalIssue:
    "It looks like this agent has encountered a technical issue and won't be able to run. Contact support to get help resolving this.",
  newerVersion:
    'This agent was last used by a newer version of Pearl. Install the latest version of Pearl to run it.',
};

export const UnreadableAgent = ({
  reason,
}: Pick<UnreadableAgentType, 'reason'>) => {
  const { toggleSupportModal } = useSupportModal();

  return (
    <MainContentContainer vertical>
      <Alert
        wide
        showIcon
        type="error"
        message={
          <Flex vertical gap={8} align="flex-start">
            <Text className="text-sm">{MESSAGE[reason]}</Text>
            {reason === 'technicalIssue' && (
              <Button size="small" onClick={toggleSupportModal}>
                Contact Support
              </Button>
            )}
          </Flex>
        }
      />
    </MainContentContainer>
  );
};
