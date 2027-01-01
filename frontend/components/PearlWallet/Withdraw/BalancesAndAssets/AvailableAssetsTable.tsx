import { Flex, TableColumnsType, Typography } from 'antd';
import Image from 'next/image';

import { BalanceAmount } from '@/components/BalanceStatus';
import { Table } from '@/components/ui';
import { TokenSymbolConfigMap } from '@/config/tokens';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { AvailableAsset } from '@/types/Wallet';
import { formatNumber } from '@/utils';

const { Text } = Typography;

const AssetAmount = ({ amount }: { amount: number }) => {
  const { balanceStatus } = usePearlWallet();
  return (
    <BalanceAmount balance={balanceStatus}>
      <Text type="secondary">{formatNumber(amount, 4)}</Text>
    </BalanceAmount>
  );
};

const columns: TableColumnsType<AvailableAsset> = [
  {
    title: 'Token',
    key: 'token',
    render: (_: unknown, record: AvailableAsset) => (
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
    width: '50%',
  },
  {
    title: 'Amount',
    key: 'amount',
    render: (_: unknown, record: AvailableAsset) => (
      <AssetAmount amount={record.amount} />
    ),
    width: '50%',
  },
];

export const AvailableAssetsTable = () => {
  const { isLoading, availableAssets } = usePearlWallet();

  return (
    <Table<AvailableAsset>
      loading={isLoading}
      hasPearlSpinner
      dataSource={availableAssets}
      columns={columns}
      rowKey={(record) => record.symbol}
      pagination={false}
      rowHoverable={false}
      locale={{ emptyText: 'No available assets' }}
    />
  );
};
