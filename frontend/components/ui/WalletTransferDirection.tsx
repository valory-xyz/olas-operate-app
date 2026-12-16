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

type DirectionSideProps = {
  label: string;
  name: string;
  extra: Maybe<ReactNode>;
};

/** A side with an image lays out as a row, so the image centres on the name. */
const DirectionSide = ({ label, name, extra }: DirectionSideProps) => {
  const nameText = (
    <Text className="font-weight-500 text-neutral-secondary">{name}</Text>
  );
  if (!isValidElement(extra)) {
    return (
      <Text>
        <Text type="secondary">{label}</Text> {nameText}
      </Text>
    );
  }
  return (
    <Flex gap={8} align="center">
      <Text type="secondary">{label}</Text>
      {extra}
      {nameText}
    </Flex>
  );
};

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
    <Divider />
    <TransferDirectionRow
      gap={16}
      style={{ padding: '12px 32px' }}
      align="center"
    >
      <DirectionSide label="From" name={from} extra={fromExtra} />
      <ArrowRightOutlined style={{ fontSize: 12 }} />
      <DirectionSide label="To" name={to} extra={toExtra} />
    </TransferDirectionRow>
    <Divider />
  </Flex>
);
