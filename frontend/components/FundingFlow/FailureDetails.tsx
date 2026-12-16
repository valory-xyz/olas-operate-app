import { Button, Flex, Typography } from 'antd';
import { TbSquareRoundedXFilled } from 'react-icons/tb';

import { COLOR } from '@/constants';
import { useSupportModal } from '@/context/SupportModalProvider';

const { Text } = Typography;

type FailureDetailsProps = {
  title: string;
  description: string[];
  onRetry: () => void;
  isRetrying: boolean;
  onCancel?: () => void;
  isCancelling?: boolean;
  extra?: string;
};

export const FailureDetails = ({
  title,
  description,
  onRetry,
  isRetrying,
  onCancel,
  isCancelling,
  extra,
}: FailureDetailsProps) => {
  const { toggleSupportModal } = useSupportModal();

  return (
    <Flex gap={8} className="w-full">
      <TbSquareRoundedXFilled size={24} color={COLOR.ICON_COLOR.DANGER} />
      <Flex vertical gap={4} flex={1}>
        <Flex justify="space-between">
          <Text>{title}</Text>
          {extra && (
            <Text className="text-sm text-neutral-tertiary">{extra}</Text>
          )}
        </Flex>
        <Flex vertical>
          {description.map((line) => (
            <Text key={line} className="text-sm text-neutral-tertiary">
              {line}
            </Text>
          ))}
        </Flex>
        <Flex gap={8} className="mt-8">
          <Button
            type="primary"
            size="small"
            onClick={onRetry}
            loading={isRetrying}
          >
            Retry
          </Button>
          <Button size="small" onClick={toggleSupportModal}>
            Contact Support
          </Button>
          {onCancel && (
            <Button size="small" onClick={onCancel} loading={isCancelling}>
              Cancel
            </Button>
          )}
        </Flex>
      </Flex>
    </Flex>
  );
};
