import { Flex, Typography } from 'antd';
import { Fragment } from 'react';
import styled from 'styled-components';

import { CardFlex } from '@/components/ui';
import { COLOR, MiddlewareChain } from '@/constants';
import { Address } from '@/types/Address';
import { FundingRunTokenAmount } from '@/types/FundingRun';

import { TO_RECEIVE_ON, UNKNOWN_AMOUNT, UNKNOWN_TOKEN } from './constants';
import { TokenIcon } from './styles';
import {
  formatBaseUnits,
  formatDisplayAmount,
  getChainImage,
  getChainName,
  getTokenImage,
  getTokenMeta,
} from './utils';

const { Text } = Typography;

const SummaryCard = styled(CardFlex)`
  && {
    border-radius: 12px;
  }
`;

const TokenSeparator = styled.span`
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: ${COLOR.TEXT_NEUTRAL_TERTIARY};
`;

export type ToReceiveItem = {
  symbol: string;
  amount: number;
  address?: Address;
};

type DisplayItem = { key: string; symbol: string; amount: string };

type ToReceiveSummaryProps = {
  /** The run's net delivery; takes precedence over `fallback` once a run exists. */
  toReceive?: FundingRunTokenAmount[];
  destinationChain: MiddlewareChain;
  /** The entry point's own requirement, shown before a run exists. */
  fallback?: ToReceiveItem[];
};

const runItemsToDisplay = (
  toReceive: FundingRunTokenAmount[],
  chain: MiddlewareChain,
): DisplayItem[] =>
  toReceive.map(({ token, symbol, amount }) => {
    const meta = getTokenMeta(chain, token);
    return {
      key: token,
      symbol: symbol ?? meta?.symbol ?? UNKNOWN_TOKEN,
      amount: meta ? formatBaseUnits(amount, meta.decimals) : UNKNOWN_AMOUNT,
    };
  });

export const ToReceiveSummary = ({
  toReceive,
  destinationChain,
  fallback = [],
}: ToReceiveSummaryProps) => {
  // The run and the fallback order tokens differently; sorting stops a reshuffle between them.
  const items: DisplayItem[] = (
    toReceive
      ? runItemsToDisplay(toReceive, destinationChain)
      : fallback
          .filter(({ amount }) => amount > 0)
          .map(({ symbol, amount }) => ({
            key: symbol,
            symbol,
            amount: formatDisplayAmount(amount),
          }))
  ).sort((a, b) =>
    a.symbol.localeCompare(b.symbol, undefined, { sensitivity: 'base' }),
  );

  return (
    <SummaryCard $noBorder $padding="16px 24px">
      <Flex gap={12} align="center" wrap>
        <Flex gap={8} align="center">
          <Text className="text-neutral-tertiary">{TO_RECEIVE_ON}</Text>
          <Flex gap={6} align="center">
            <TokenIcon
              src={getChainImage(destinationChain)}
              alt={getChainName(destinationChain)}
            />
            <Text>{getChainName(destinationChain)}</Text>
          </Flex>
        </Flex>
        {items.length > 0 && (
          <Flex gap={8} align="center" wrap>
            {items.map(({ key, symbol, amount }, index) => (
              <Fragment key={key}>
                {index > 0 && <TokenSeparator aria-hidden />}
                <Flex gap={6} align="center">
                  <TokenIcon src={getTokenImage(symbol)} alt={symbol} />
                  <Text>{`${amount} ${symbol}`}</Text>
                </Flex>
              </Fragment>
            ))}
          </Flex>
        )}
      </Flex>
    </SummaryCard>
  );
};
