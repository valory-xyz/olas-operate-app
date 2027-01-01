import { Flex, TableColumnsType, Typography } from 'antd';
import Image from 'next/image';
import { useMemo } from 'react';

import { AgentNft } from '@/components/AgentNft';
import { BalanceAmount } from '@/components/BalanceStatus';
import { Table } from '@/components/ui';
import { TokenSymbolConfigMap } from '@/config/tokens';
import { NA } from '@/constants';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { StakedAsset } from '@/types/Wallet';

type StakedAssetRow = StakedAsset & { isNftRow?: boolean };

const { Text } = Typography;

// Without its divider the cell takes back the pixel the shared table gives it.
const NO_DIVIDER_CELL_STYLE = { borderBottom: 'none', paddingBottom: 12 };

const StakedAmount = ({ amount }: { amount: number }) => {
  const { balanceStatus } = usePearlWallet();
  return (
    <BalanceAmount balance={balanceStatus}>
      <Text type="secondary">{amount}</Text>
    </BalanceAmount>
  );
};

const columns: TableColumnsType<StakedAssetRow> = [
  {
    title: 'Agent',
    key: 'agent',
    render: (_: unknown, record: StakedAssetRow) => {
      if (record.isNftRow) {
        return {
          children: (
            <AgentNft configId={record.configId} chainId={record.chainId} />
          ),
          props: {
            colSpan: 3,
          },
        };
      }

      return {
        children: (
          <Flex align="center" gap={8}>
            {record.agentImgSrc && (
              <Image
                src={record.agentImgSrc}
                alt={record.symbol}
                width={28}
                height={28}
              />
            )}
            <Text type="secondary">{record.agentName || NA}</Text>
          </Flex>
        ),
        props: {
          style: NO_DIVIDER_CELL_STYLE,
        },
      };
    },
  },
  {
    title: 'Token',
    key: 'token',
    render: (_: unknown, record: StakedAssetRow) => {
      if (record.isNftRow) return { props: { colSpan: 0 } };

      return {
        children: (
          <Flex align="center" gap={8}>
            <Image
              src={TokenSymbolConfigMap[record.symbol].image}
              alt={record.symbol}
              width={20}
              height={20}
            />
            <Text>{record.symbol}</Text>
          </Flex>
        ),
        props: {
          style: NO_DIVIDER_CELL_STYLE,
        },
      };
    },
    width: 140,
  },
  {
    title: 'Amount',
    key: 'amount',
    render: (_: unknown, record: StakedAssetRow) => {
      if (record.isNftRow) return { props: { colSpan: 0 } };

      return {
        children: <StakedAmount amount={record.amount} />,
        props: {
          style: NO_DIVIDER_CELL_STYLE,
        },
      };
    },
    width: 200,
    align: 'right',
  },
];

export const StakedAssetsTable = () => {
  const { isLoading, stakedAssets } = usePearlWallet();
  const dataSource = useMemo(() => {
    const rows: StakedAssetRow[] = [];
    stakedAssets.forEach((asset) => {
      rows.push(asset);
      rows.push({ ...asset, isNftRow: true });
    });
    return rows;
  }, [stakedAssets]);

  return (
    <Table<StakedAssetRow>
      loading={isLoading}
      hasPearlSpinner
      dataSource={dataSource}
      columns={columns}
      rowKey={(record) => record.symbol}
      pagination={false}
      rowHoverable={false}
      locale={{ emptyText: 'No available assets' }}
    />
  );
};
