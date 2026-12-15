import { CheckCircleOutlined } from '@ant-design/icons';
import { Flex, TableColumnsType, Tag, Typography } from 'antd';
import { type TableLocale } from 'antd/es/table/interface';
import Image from 'next/image';
import { TbClock } from 'react-icons/tb';
import styled from 'styled-components';

import { Table } from '@/components/ui';
import {
  CHAIN_IMAGE_MAP,
  COLOR,
  NA,
  SupportedMiddlewareChain,
} from '@/constants';
import { asEvmChainDetails, asEvmChainId, formatNumber } from '@/utils';

import { LoadingSpinner } from './LoadingSpinner';

const { Text } = Typography;

const EmptyText = styled.span`
  color: ${COLOR.NEUTRAL_4};
`;

const LOCALE = {
  emptyText: <EmptyText>No token requirements</EmptyText>,
};

// A fixed first column, the rest equal: uneven cell paddings keep 24px between
// contents and 16px at the table edges while equal columns hold equal content.
const CELL_PADDING_INLINE: Record<'withChain' | 'withoutChain', string[]> = {
  withoutChain: ['16px 12px', '12px 14px', '10px 16px'],
  withChain: ['16px 10px', '14px 12px', '12px 14px', '10px 16px'],
};
const TOKEN_COLUMN_WIDTH = 168;

const StyledTable = styled(Table<TokenRequirementsRow>)<{
  $showChainColumn: boolean;
}>`
  ${({ $showChainColumn }) =>
    CELL_PADDING_INLINE[$showChainColumn ? 'withChain' : 'withoutChain']
      .map(
        (padding, index) => `
    && .ant-table-thead .ant-table-cell:nth-child(${index + 1}),
    && .ant-table-tbody .ant-table-cell:nth-child(${index + 1}) {
      padding-inline: ${padding};
    }`,
      )
      .join('')}
`;

const CustomTag = styled(Tag)<{ $isWaiting: boolean }>`
  && {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 6px;
    border-radius: 6px;
    border: none;
    line-height: 20px;
    color: ${({ $isWaiting }) =>
      $isWaiting ? COLOR.TEXT_NEUTRAL_SECONDARY : undefined};
  }

  && > .anticon {
    font-size: 16px;
  }

  && > .anticon + span {
    margin-inline-start: 0;
  }
`;

export type TokenRequirementsRow = {
  totalAmount: number;
  pendingAmount: number;
  symbol: string;
  iconSrc: string;
  areFundsReceived: boolean;
  chainName?: SupportedMiddlewareChain;
};

const getColumns = (
  showChainColumn: boolean,
): TableColumnsType<TokenRequirementsRow> => {
  const baseColumns: TableColumnsType<TokenRequirementsRow> = [
    {
      title: 'Token',
      key: 'token',
      width: showChainColumn ? undefined : TOKEN_COLUMN_WIDTH,
      render: (_: unknown, record: TokenRequirementsRow) => (
        <Flex align="center" gap={8}>
          <Image
            src={record.iconSrc}
            alt={record.symbol}
            width={20}
            height={20}
          />
          <Text>{record.symbol}</Text>
        </Flex>
      ),
    },
    {
      title: 'Total Amount Required',
      key: 'totalAmount',
      dataIndex: 'totalAmount',
      render: (totalAmount: number) => <Text>{totalAmount}</Text>,
    },
    {
      title: 'Amount Pending',
      key: 'pendingAmount',
      render: (_: unknown, record: TokenRequirementsRow) => {
        const isWaiting = !record.areFundsReceived;
        return (
          <CustomTag
            $isWaiting={isWaiting}
            color={isWaiting ? undefined : 'success'}
            icon={
              isWaiting ? (
                <TbClock size={16} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
              ) : (
                <CheckCircleOutlined />
              )
            }
          >
            {record.areFundsReceived
              ? 'No pending amount'
              : `Pending ${formatNumber(record.pendingAmount, 4)}`}
          </CustomTag>
        );
      },
    },
  ];

  // Optionally add the Chain column at the start
  if (showChainColumn) {
    baseColumns.unshift({
      title: 'Chain',
      key: 'chain',
      dataIndex: 'chainName',
      render: (chainName: SupportedMiddlewareChain) => {
        const chainId = asEvmChainId(chainName);
        const chainImageSrc = chainId ? CHAIN_IMAGE_MAP[chainId] : undefined;
        if (!chainImageSrc) return NA;

        const chainDisplayName = asEvmChainDetails(chainName).displayName;

        return (
          <Flex align="center" gap={8}>
            <Image
              src={chainImageSrc}
              alt={chainDisplayName || 'Chain'}
              width={20}
              height={20}
            />
            <Text>{chainDisplayName}</Text>
          </Flex>
        );
      },
    });
  }

  return baseColumns;
};

type TokenRequirementsTableProps = {
  isLoading?: boolean;
  tokensDataSource: TokenRequirementsRow[];
  locale?: TableLocale;
  showChainColumn?: boolean;
  className?: string;
};

export const TokenRequirementsTable = ({
  isLoading,
  tokensDataSource,
  locale = LOCALE,
  showChainColumn = false,
  className,
}: TokenRequirementsTableProps) => (
  <StyledTable
    $showChainColumn={showChainColumn}
    tableLayout="fixed"
    dataSource={isLoading ? [] : tokensDataSource}
    columns={getColumns(showChainColumn)}
    loading={{ spinning: !!isLoading, indicator: <LoadingSpinner /> }}
    pagination={false}
    locale={locale}
    className={className}
    rowKey={(record) => record.symbol}
  />
);
