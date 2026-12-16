import { Button, Flex, Typography } from 'antd';

import { WarningOutlined } from '@/components/custom-icons';
import { useSupportModal } from '@/context/SupportModalProvider';

const { Title, Text } = Typography;

type TransactionFailedProps = {
  title: string;
  description: string;
  onTryAgain: () => void;
};

export const TransactionFailed = ({
  title,
  description,
  onTryAgain,
}: TransactionFailedProps) => {
  const { toggleSupportModal } = useSupportModal();

  return (
    <Flex gap={32} vertical>
      <Flex align="center" justify="center">
        <WarningOutlined />
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Title level={5} className="m-0">
          {title}
        </Title>
        <Text type="secondary">{description}</Text>
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Button onClick={onTryAgain} type="primary" block>
          Try Again
        </Button>
        <Button onClick={toggleSupportModal} type="default" block>
          Contact Support
        </Button>
      </Flex>
    </Flex>
  );
};

export const WithdrawalFailed = ({
  onTryAgain,
}: {
  onTryAgain: () => void;
}) => (
  <TransactionFailed
    title="Withdrawal Failed"
    description="Something went wrong with your withdrawal. Please try again or contact Valory support."
    onTryAgain={onTryAgain}
  />
);
