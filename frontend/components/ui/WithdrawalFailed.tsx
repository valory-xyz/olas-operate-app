import { Button, Flex, Typography } from 'antd';

import { WarningOutlined } from '@/components/custom-icons';
import { useSupportModal } from '@/context/SupportModalProvider';

const { Title, Text } = Typography;

type WithdrawalFailedProps = { onTryAgain: () => void };

/** Content of the withdrawal-failed modal shared by the agent and Pearl wallets. */
export const WithdrawalFailed = ({ onTryAgain }: WithdrawalFailedProps) => {
  const { toggleSupportModal } = useSupportModal();

  const openSupportModal = () => {
    toggleSupportModal();
  };

  return (
    <Flex gap={32} vertical>
      <Flex align="center" justify="center">
        <WarningOutlined />
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Title level={5} className="m-0">
          Withdrawal Failed
        </Title>
        <Text type="secondary">
          Something went wrong with your withdrawal. Please try again or contact
          Valory support.
        </Text>
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Button onClick={onTryAgain} type="primary" block>
          Try Again
        </Button>
        <Button onClick={openSupportModal} type="default" block>
          Contact Support
        </Button>
      </Flex>
    </Flex>
  );
};
