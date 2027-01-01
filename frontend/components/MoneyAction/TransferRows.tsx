import { Flex, Typography } from 'antd';
import Image from 'next/image';
import styled from 'styled-components';

import { InfoTooltip } from '@/components/ui';
import { TokenSymbolConfigMap } from '@/config/tokens';
import { COLOR, UNICODE_SYMBOLS } from '@/constants';

import { TransferRow } from './utils';

const { Link, Text } = Typography;

const Rows = styled(Flex)`
  padding: 12px 16px;
  border-radius: 10px;
  background-color: ${COLOR.BACKGROUND};
`;

const NotConfirmed = () => (
  <Flex gap={6} align="center">
    <Text className="text-sm text-neutral-tertiary">Not confirmed</Text>
    <InfoTooltip isSingleLine placement="top">
      Pearl couldn’t check whether this transfer went out.
    </InfoTooltip>
  </Flex>
);

export const TransferRows = ({ rows }: { rows: TransferRow[] }) => (
  <Rows vertical gap={12}>
    {rows.map(({ key, symbol, label, transactionUrl }) => (
      <Flex
        key={key}
        gap={8}
        align="center"
        justify="space-between"
        data-testid="transfer-row"
      >
        <Flex gap={8} align="center">
          {symbol && (
            <Image
              src={TokenSymbolConfigMap[symbol].image}
              alt={symbol}
              width={20}
              height={20}
            />
          )}
          <Text className="text-sm text-neutral-secondary">{label}</Text>
        </Flex>
        {transactionUrl ? (
          <Link
            href={transactionUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm"
          >
            Review transaction {UNICODE_SYMBOLS.EXTERNAL_LINK}
          </Link>
        ) : (
          <NotConfirmed />
        )}
      </Flex>
    ))}
  </Rows>
);
