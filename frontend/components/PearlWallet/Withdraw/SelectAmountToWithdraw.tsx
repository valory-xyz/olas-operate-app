import { Button, Flex, Typography } from 'antd';

import {
  BackButton,
  CardFlex,
  cardStyles,
  TokenAmountInput,
} from '@/components/ui';
import { usePearlWallet } from '@/context/PearlWalletProvider';

import { PearlWalletToExternalWallet } from '../components/PearlWalletToExternalWallet';

const { Title } = Typography;

type SelectAmountToWithdrawProps = {
  onBack: () => void;
  onContinue: () => void;
};

export const SelectAmountToWithdraw = ({
  onBack,
  onContinue,
}: SelectAmountToWithdrawProps) => {
  const { availableAssets, amountsToWithdraw, onAmountChange } =
    usePearlWallet();

  const amounts = availableAssets.map(({ symbol, amount: balance }) => ({
    amount: amountsToWithdraw?.[symbol]?.amount ?? 0,
    balance,
  }));
  const canContinue =
    amounts.some(({ amount }) => amount > 0) &&
    amounts.every(({ amount, balance }) => amount <= balance);

  return (
    <CardFlex $noBorder $padding="32px" style={cardStyles}>
      <Flex gap={32} vertical>
        <Flex gap={12} vertical>
          <BackButton onPrev={onBack} />
          <Flex vertical justify="space-between" gap={12}>
            <Title level={3} className="m-0">
              Select Amount to Withdraw
            </Title>
          </Flex>
        </Flex>

        <PearlWalletToExternalWallet />

        <Flex justify="space-between" align="center" vertical gap={16}>
          {availableAssets.map(({ amount, symbol }) => (
            <TokenAmountInput
              key={symbol}
              tokenSymbol={symbol}
              value={amountsToWithdraw?.[symbol]?.amount ?? 0}
              maxAmount={amount}
              totalAmount={amount}
              onChange={(inputValue, details) =>
                onAmountChange(symbol, { amount: inputValue ?? 0, ...details })
              }
            />
          ))}
        </Flex>

        <Button
          disabled={!canContinue}
          onClick={onContinue}
          type="primary"
          size="large"
          block
        >
          Continue
        </Button>
      </Flex>
    </CardFlex>
  );
};
