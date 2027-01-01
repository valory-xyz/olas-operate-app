import { Flex, Typography } from 'antd';

const { Title, Text } = Typography;

const ASK_SUPPORT =
  'Quit Pearl and open it again. If you see this message again, contact Valory support at support@valory.zendesk.com.';

const MESSAGE = {
  missing: `The file with your account details is missing. ${ASK_SUPPORT}`,
  notChecked: `Pearl couldn't check your account. ${ASK_SUPPORT}`,
};

type AccountUnreadableProps = { reason: keyof typeof MESSAGE };

export const AccountUnreadable = ({ reason }: AccountUnreadableProps) => (
  <Flex vertical align="center" gap={12} className="mt-24 text-center">
    <Title level={3} className="m-0">
      Couldn&apos;t Read Your Pearl Account
    </Title>
    <Text className="text-neutral-secondary">{MESSAGE[reason]}</Text>
  </Flex>
);
