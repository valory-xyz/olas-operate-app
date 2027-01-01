import { Flex, Typography } from 'antd';
import { LuTriangleAlert } from 'react-icons/lu';

import { COLOR } from '@/constants';
import { AddressRefusal } from '@/utils';

const { Text } = Typography;

const REFUSAL_TEXT: Record<AddressRefusal, string> = {
  zero: 'Funds sent to the zero address are lost. Enter another address.',
  no_prefix: 'The address must start with 0x. Check that you copied all of it.',
  pearl_safe:
    'This is your Pearl Wallet address. Enter an external wallet address.',
  invalid: 'Enter a valid address. Check that you copied all of it.',
};

export const AddressRefusalMessage = ({
  refusal,
}: {
  refusal: AddressRefusal;
}) => (
  <Flex gap={6} align="center" role="alert">
    <LuTriangleAlert
      size={16}
      color={COLOR.ICON_COLOR.DANGER}
      className="flex-none"
    />
    <Text type="danger" className="text-sm">
      {REFUSAL_TEXT[refusal]}
    </Text>
  </Flex>
);
