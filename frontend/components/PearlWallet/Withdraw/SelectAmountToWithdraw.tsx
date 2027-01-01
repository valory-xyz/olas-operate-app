import { Flex, Typography } from 'antd';

import {
  BalanceAmount,
  BalanceGuardedButton,
  BalanceStatusAlert,
} from '@/components/BalanceStatus';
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
  const { availableAssets, amountsToWithdraw, onAmountChange, balanceStatus } =
    usePearlWallet();
  const isBalanceUnknown = balanceStatus.status === 'never_read';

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

        <div>
          <BalanceStatusAlert balance={balanceStatus} />
          <Flex justify="space-between" align="center" vertical gap={16}>
            {availableAssets.map(({ amount, symbol }) => (
              <TokenAmountInput
                key={symbol}
                tokenSymbol={symbol}
                value={amountsToWithdraw?.[symbol]?.amount ?? 0}
                maxAmount={isBalanceUnknown ? undefined : amount}
                totalAmount={amount}
                renderBalance={(balance) => (
                  <BalanceAmount balance={balanceStatus}>
                    {balance}
                  </BalanceAmount>
                )}
                onChange={(inputValue, details) =>
                  onAmountChange(symbol, {
                    amount: inputValue ?? 0,
                    ...details,
                  })
                }
              />
            ))}
          </Flex>
        </div>

        <BalanceGuardedButton
          guard={{ balance: balanceStatus, action: 'withdraw' }}
          disabled={!canContinue && !isBalanceUnknown}
          onClick={onContinue}
          type="primary"
          size="large"
          block
        >
          Continue
        </BalanceGuardedButton>
      </Flex>
    </CardFlex>
  );
};
