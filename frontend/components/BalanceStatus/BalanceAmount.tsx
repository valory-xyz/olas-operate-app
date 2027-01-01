import { Typography } from 'antd';
import { PropsWithChildren } from 'react';
import styled, { css, keyframes } from 'styled-components';

import { Tooltip } from '@/components/ui';
import { BalanceStatus } from '@/hooks';
import { formatToShortDateTime } from '@/utils/time';

const { Text } = Typography;

const pulse = keyframes`
  0%, 100% {
    opacity: 0.8;
  }
  50% {
    opacity: 0.4;
  }
`;

const Amount = styled.span<{ $isOld: boolean }>`
  transition: opacity 0.2s;

  ${({ $isOld }) =>
    $isOld &&
    css`
      opacity: 0.8;
      animation: ${pulse} 1.6s ease-in-out infinite;

      @media (prefers-reduced-motion: reduce) {
        opacity: 0.65;
        animation: none;
      }
    `}
`;

type BalanceAmountProps = PropsWithChildren<{ balance: BalanceStatus }>;

/** A balance that never passes off an unknown or old amount as current. */
export const BalanceAmount = ({ balance, children }: BalanceAmountProps) => {
  if (balance.status === 'never_read') {
    return <Text className="text-sm text-neutral-tertiary">Updating...</Text>;
  }

  const isOld = balance.status === 'old';
  return (
    <Tooltip
      title={
        isOld ? `As of ${formatToShortDateTime(balance.readAt, 'local')}` : null
      }
      isSingleLine
    >
      <Amount $isOld={isOld} data-old={isOld}>
        {children}
      </Amount>
    </Tooltip>
  );
};
