import { ArrowRightOutlined } from '@ant-design/icons';
import { Flex, Typography } from 'antd';
import { isValidElement, ReactNode } from 'react';
import styled from 'styled-components';

import { Maybe } from '@/types';

import { Divider } from './Divider';

const { Text } = Typography;

/** The row between the transfer strip's dividers, on the library's pattern. */
export const TransferDirectionRow = styled(Flex)`
  background: url('/transfer-direction-pattern.svg');
`;

type WalletTransferDirectionProps = {
  from: string;
  to: string;
  fromExtra?: Maybe<ReactNode>;
  toExtra?: Maybe<ReactNode>;
};

export const WalletTransferDirection = ({
  from,
  to,
  fromExtra = null,
  toExtra = null,
}: WalletTransferDirectionProps) => (
  <Flex vertical style={{ margin: '0 -32px' }}>
    <Divider className="m-0" />
    <TransferDirectionRow
      gap={16}
      style={{ padding: '12px 32px' }}
      align="center"
    >
      <Text>
        <Text type="secondary">From</Text>{' '}
        {isValidElement(fromExtra) ? fromExtra : null}
        <Text className="font-weight-500 text-neutral-secondary">{from}</Text>
      </Text>
      <ArrowRightOutlined style={{ fontSize: 12 }} />
      <Flex gap={8} align="center">
        <Text type="secondary">To</Text>{' '}
        {isValidElement(toExtra) ? toExtra : null}
        <Text className="font-weight-500 text-neutral-secondary">{to}</Text>
      </Flex>
    </TransferDirectionRow>
    <Divider className="m-0" />
  </Flex>
);
