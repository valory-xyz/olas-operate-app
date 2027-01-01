import { Button, Flex, Typography } from 'antd';
import { floor, isNil } from 'lodash';
import Image from 'next/image';
import { ReactNode, useCallback, useState } from 'react';
import { TbInfoCircle, TbWallet } from 'react-icons/tb';
import styled from 'styled-components';

import { TokenSymbol, TokenSymbolConfigMap } from '@/config/tokens';
import { COLOR } from '@/constants';
import { formatNumber } from '@/utils';
import { TOKEN_AMOUNT_DECIMALS } from '@/utils/numberFormatters';

import { NumberInput } from './NumberInput';
import { Tooltip } from './tooltips';

const { Text } = Typography;

const AMBIGUOUS_AMOUNT =
  'This amount can be read in two ways. Type it with a point for decimals, like 1234.56.';

const Container = styled.div<{ $hasError?: boolean }>`
  width: 100%;
  border-radius: 16px;
  border: 1px solid
    ${({ $hasError }) => ($hasError ? COLOR.ICON_COLOR.DANGER : COLOR.GRAY_4)};
  background-color: ${COLOR.BACKGROUND};
  .input-wrapper {
    padding: 24px 20px;
    border-radius: 16px;
    background-color: ${COLOR.WHITE};
  }

  // antd fixes the large input at 38px high; the amount sits on its own 28px line.
  .input-wrapper .ant-input-number-lg input.ant-input-number-input {
    height: 28px;
    padding: 0;
    line-height: 28px;
  }
`;

const TokenImage = ({ tokenSymbol }: { tokenSymbol: TokenSymbol }) => (
  <Flex gap={8} align="center">
    <Image
      src={TokenSymbolConfigMap[tokenSymbol].image}
      alt={tokenSymbol}
      width={24}
      height={24}
    />
    <Text className="text-lg">{tokenSymbol}</Text>
  </Flex>
);

type TokenAmountInputProps = {
  value: number;
  /** Maximum amount that can be entered */
  maxAmount?: number;
  /** Total amount available (for display only) */
  totalAmount: number;
  onChange: (value: number | null, options: { withdrawAll?: boolean }) => void;
  tokenSymbol: TokenSymbol;
  /** Whether to show quick select buttons (10%, 25%, 50%, 100%) */
  showQuickSelects?: boolean;
  /** Whether the input has an error */
  hasError?: boolean;
  /** Wraps the balance under the field, e.g. to mark an old one */
  renderBalance?: (balance: ReactNode) => ReactNode;
  /** Tooltip info */
  tooltipInfo?: ReactNode;
};

export const TokenAmountInput = ({
  value,
  maxAmount,
  totalAmount,
  onChange,
  tokenSymbol,
  showQuickSelects = true,
  hasError = false,
  renderBalance = (balance) => balance,
  tooltipInfo,
}: TokenAmountInputProps) => {
  const [isPasteAmbiguous, setIsPasteAmbiguous] = useState(false);

  const handleChange = useCallback(
    (newValue: number | null) => {
      setIsPasteAmbiguous(false);
      if (isNil(newValue)) {
        onChange(null, { withdrawAll: false });
        return;
      }

      // Prevent more than allowed decimal places, in this case 6 decimal places
      const decimalPart = String(newValue).split('.')[1];
      if (decimalPart && decimalPart.length > TOKEN_AMOUNT_DECIMALS) {
        return;
      }

      // Limit decimal places
      const limited = floor(newValue, TOKEN_AMOUNT_DECIMALS);
      onChange(limited, { withdrawAll: false });
    },
    [onChange],
  );

  const input = (
    <Container $hasError={hasError || isPasteAmbiguous}>
      <Flex
        className="input-wrapper"
        gap={12}
        align="center"
        justify="space-between"
      >
        <NumberInput
          onChange={handleChange}
          value={value}
          min={0}
          max={maxAmount}
          maxDecimals={TOKEN_AMOUNT_DECIMALS}
          onInput={() => setIsPasteAmbiguous(false)}
          onAmbiguousPaste={() => setIsPasteAmbiguous(true)}
          variant="borderless"
          size="large"
          controls={false}
          style={{ flex: 1 }}
        />
        <TokenImage tokenSymbol={tokenSymbol} />
      </Flex>

      <Flex
        className="token-value-and-helper w-full border-box"
        justify="space-between"
        align="center"
        style={{ padding: '10px 20px' }}
      >
        <Flex gap={6} align="center">
          <TbWallet size={16} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
          {renderBalance(
            <Text className="text-sm text-neutral-tertiary">
              {formatNumber(totalAmount, TOKEN_AMOUNT_DECIMALS, 'floor')}
            </Text>,
          )}
          {tooltipInfo && (
            <Tooltip title={tooltipInfo} styles={{ body: { width: 340 } }}>
              <TbInfoCircle size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
            </Tooltip>
          )}
        </Flex>

        {showQuickSelects && (
          <Flex gap={12} align="center">
            {[10, 25, 50, 100].map((percentage) => (
              <Button
                key={percentage}
                onClick={() => {
                  setIsPasteAmbiguous(false);
                  // Calculate the amount based on the percentage
                  // and ceil to the allowed decimal places.
                  const ceiledAmount = floor(
                    Number((totalAmount * percentage) / 100),
                    TOKEN_AMOUNT_DECIMALS,
                  );
                  onChange(ceiledAmount, { withdrawAll: percentage === 100 });
                }}
                type="text"
                size="small"
                className="btn-text-link text-neutral-tertiary"
              >
                {percentage}%
              </Button>
            ))}
          </Flex>
        )}
      </Flex>
    </Container>
  );

  return (
    <Flex vertical gap={8} className="w-full">
      {input}
      {isPasteAmbiguous && (
        <Text type="danger" className="text-sm" role="alert">
          {AMBIGUOUS_AMOUNT}
        </Text>
      )}
    </Flex>
  );
};
