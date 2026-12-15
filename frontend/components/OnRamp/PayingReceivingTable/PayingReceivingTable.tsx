import { CloseCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Flex, Skeleton, type TableProps, Typography } from 'antd';
import { cloneDeep } from 'lodash';
import Image from 'next/image';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { TbCreditCardFilled } from 'react-icons/tb';
import styled from 'styled-components';

import { ChainLogo } from '@/components/ui/ChainLogo';
import { ERROR_ICON_STYLE } from '@/components/ui/styles/iconStyles';
import { Table } from '@/components/ui/Table';
import {
  getNativeTokenSymbol,
  TokenSymbol,
  TokenSymbolConfigMap,
} from '@/config/tokens';
import { EvmChainId, EvmChainName } from '@/constants/chains';
import { COLOR } from '@/constants/colors';
import { NA } from '@/constants/symbols';
import { useOnRampContext } from '@/hooks/useOnRampContext';
import { useTotalFiatFromNativeToken } from '@/hooks/useTotalFiatFromNativeToken';
import { useTotalNativeTokenRequired } from '@/hooks/useTotalNativeTokenRequired';
import { ReceivingTokens } from '@/types/Bridge';
import { formatAmountNormalized } from '@/utils';

import { GetOnRampRequirementsParams, OnRampMode } from '../types';

const { Text } = Typography;

const TableWrapper = styled.div`
  .ant-table-thead {
    .ant-table-cell {
      padding: 12px 16px !important;

      &:first-child {
        border-top-left-radius: 8px;
        border-bottom-left-radius: 0;
      }

      &:last-child {
        border-top-right-radius: 8px;
        border-bottom-right-radius: 0;
      }
    }
  }

  && .ant-table-thead > tr > .ant-table-cell {
    border-bottom-color: ${COLOR.GRAY_4};
  }

  .ant-table-cell:first-child {
    border-inline-end: none !important;
  }

  // Two equal halves: the 16px inset sits only at the table's outer edges.
  .ant-table-thead,
  .ant-table-tbody {
    .ant-table-cell:first-child {
      padding-right: 0 !important;
    }

    .ant-table-cell:last-child {
      padding-left: 0 !important;
    }
  }
`;

type PaymentTableDataType = {
  key: string;
  paying: ReactNode;
  receiving: ReactNode;
};

const getColumns = (
  toChainId: EvmChainId,
  toChainDisplayName: string,
): TableProps<PaymentTableDataType>['columns'] => [
  {
    title: (
      <Flex align="center" gap={8}>
        <TbCreditCardFilled size={20} />
        <Text className="text-sm">Credit or Debit Card</Text>
      </Flex>
    ),
    dataIndex: 'paying',
    key: 'paying',
    width: '50%',
    onCell: () => ({ style: { verticalAlign: 'top' } }),
  },
  {
    title: (
      <Flex align="center" gap={8}>
        <ChainLogo chainId={toChainId} alt={toChainDisplayName} />
        <Text className="text-sm">Receiving</Text>
      </Flex>
    ),
    dataIndex: 'receiving',
    key: 'receiving',
    width: '50%',
    onCell: () => ({ style: { verticalAlign: 'top' } }),
  },
];

const TokenLoader = ({ size = 'small' }: { size?: 'small' | 'large' }) => (
  <Skeleton.Input
    size="small"
    active
    style={{ width: size === 'small' ? '80px' : '200px' }}
  />
);

const TryAgain = ({ onRetry }: { onRetry: () => void }) => (
  <Flex vertical gap={8} align="flex-start">
    <CloseCircleOutlined style={ERROR_ICON_STYLE} />
    <Text>Quote request failed</Text>
    <Button onClick={onRetry} icon={<ReloadOutlined />} size="small">
      Try again
    </Button>
  </Flex>
);

type ReceivingTokensProps = {
  receivingTokens: ReceivingTokens;
};
const ViewReceivingTokens = ({ receivingTokens }: ReceivingTokensProps) => (
  <Flex vertical justify="center" gap={16}>
    {receivingTokens.length === 0 ? (
      <Flex vertical gap={6}>
        <TokenLoader />
        <TokenLoader />
      </Flex>
    ) : (
      receivingTokens.map((token, index) => {
        const icon = TokenSymbolConfigMap[token.symbol as TokenSymbol];
        if (!icon?.image || !token.symbol) return null;

        return (
          <Flex key={index} align="center" gap={8}>
            <Image src={icon.image} alt={token.symbol} width={20} height={20} />
            <Text>{`${token?.amount} ${token.symbol}`}</Text>
          </Flex>
        );
      })
    )}
  </Flex>
);

type PaymentTableProps = {
  onRampChainId: EvmChainId;
  mode: OnRampMode;
  getOnRampRequirementsParams: GetOnRampRequirementsParams;
};
export const PayingReceivingTable = ({
  onRampChainId,
  mode,
  getOnRampRequirementsParams,
}: PaymentTableProps) => {
  const { selectedChainId } = useOnRampContext();
  const {
    isOnRampingStepCompleted,
    isTransactionSuccessfulButFundsNotReceived,
    isBuyCryptoBtnLoading,
    usdAmountToPay,
    nativeAmountToPay,
    updateUsdAmountToPay,
  } = useOnRampContext();

  if (!selectedChainId) {
    throw new Error('Selected chain ID is not set in the on-ramp context');
  }

  const {
    isLoading: isNativeTokenLoading,
    hasError: hasNativeTokenError,
    totalNativeToken,
    receivingTokens,
    onRetry,
  } = useTotalNativeTokenRequired(
    onRampChainId,
    selectedChainId,
    getOnRampRequirementsParams,
    mode,
  );
  const { isLoading: isFiatLoading, data: totalFiatDetails } =
    useTotalFiatFromNativeToken({
      nativeTokenAmount: hasNativeTokenError ? undefined : totalNativeToken,
      nativeAmountToPay,
      selectedChainId,
      // Skip price-quote API call if on-ramping step is already completed
      skip:
        isOnRampingStepCompleted ||
        isTransactionSuccessfulButFundsNotReceived ||
        isBuyCryptoBtnLoading,
    });

  // State to hold the tokensRequired to be displayed in the receiving column
  // and update only if the on-ramping step is not completed already.
  const [tokensRequired, setTokensRequired] = useState<ReceivingTokens>();
  useEffect(() => {
    if (!receivingTokens) return;
    if (isTransactionSuccessfulButFundsNotReceived) return;
    if (isOnRampingStepCompleted) return;
    setTokensRequired(cloneDeep(receivingTokens));
  }, [
    isOnRampingStepCompleted,
    isTransactionSuccessfulButFundsNotReceived,
    receivingTokens,
  ]);

  const isReceivingAmountLoading = isFiatLoading || isNativeTokenLoading;
  const fromChainName = EvmChainName[onRampChainId];
  const fromChainSymbol = getNativeTokenSymbol(onRampChainId);

  // Update the USD amount to pay only if the on-ramping step is not completed.
  // Or if the transaction is successful but funds are not received.
  useEffect(() => {
    if (isOnRampingStepCompleted) return;
    if (isTransactionSuccessfulButFundsNotReceived) return;
    if (isBuyCryptoBtnLoading) return;

    if (isReceivingAmountLoading || hasNativeTokenError) {
      updateUsdAmountToPay(null);
    } else if (totalFiatDetails?.fiatAmount) {
      updateUsdAmountToPay(totalFiatDetails.fiatAmount);
    }
  }, [
    isTransactionSuccessfulButFundsNotReceived,
    isOnRampingStepCompleted,
    isBuyCryptoBtnLoading,
    isReceivingAmountLoading,
    hasNativeTokenError,
    totalFiatDetails,
    updateUsdAmountToPay,
  ]);

  const totalEthAmountToDisplay = useMemo(() => {
    const native = totalFiatDetails?.nativeAmountToDisplay;
    if (!native) return `0 ${fromChainSymbol}`;
    return `${formatAmountNormalized(native, 4)} ${fromChainSymbol}`;
  }, [totalFiatDetails?.nativeAmountToDisplay, fromChainSymbol]);

  const payingReceivingDataSource = useMemo<PaymentTableDataType[]>(
    () => [
      {
        key: 'headers',
        paying: <Text className="text-sm text-neutral-tertiary">You Pay</Text>,
        receiving: (
          <Text className="text-sm text-neutral-tertiary">You Receive</Text>
        ),
      },
      {
        key: 'paying-receiving',
        paying: (
          <>
            {hasNativeTokenError && !isNativeTokenLoading ? (
              <TryAgain onRetry={onRetry} />
            ) : (
              <Flex align="center" gap={4}>
                {isReceivingAmountLoading || isNativeTokenLoading ? (
                  <TokenLoader size="large" />
                ) : (
                  <Flex vertical gap={4} align="flex-start">
                    <Text>
                      {usdAmountToPay
                        ? `~$${formatAmountNormalized(usdAmountToPay, 2)} for`
                        : NA}
                    </Text>
                    <Flex align="center" gap={6}>
                      <ChainLogo chainId={onRampChainId} alt={fromChainName} />
                      <Text>{totalEthAmountToDisplay}</Text>
                    </Flex>
                  </Flex>
                )}
              </Flex>
            )}
          </>
        ),
        receiving: tokensRequired ? (
          <ViewReceivingTokens receivingTokens={tokensRequired} />
        ) : null,
      },
    ],
    [
      isNativeTokenLoading,
      hasNativeTokenError,
      usdAmountToPay,
      tokensRequired,
      onRetry,
      isReceivingAmountLoading,
      totalEthAmountToDisplay,
      fromChainName,
      onRampChainId,
    ],
  );

  return (
    <TableWrapper>
      <Table<PaymentTableDataType>
        columns={getColumns(selectedChainId, EvmChainName[selectedChainId])}
        dataSource={payingReceivingDataSource}
        pagination={false}
        bordered
        $noBorder={false}
      />
    </TableWrapper>
  );
};
