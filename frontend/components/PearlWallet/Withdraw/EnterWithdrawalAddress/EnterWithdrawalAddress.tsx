import { Flex, Input, Modal, Typography } from 'antd';
import { useCallback, useState } from 'react';

import { BalanceGuard, BalanceGuardedButton } from '@/components/BalanceStatus';
import { MoneyActionWindow } from '@/components/MoneyAction';
import { AddressRefusalMessage, CardFlex, cardStyles } from '@/components/ui';
import { PAGES } from '@/constants';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { useMasterWalletContext, usePageState } from '@/hooks';
import { Address } from '@/types';
import { AddressRefusal, getAddressRefusal } from '@/utils';

import { ChainAndAmountOverview } from './ChainAndAmountOverview';
import { EnterPasswordBeforeWithdrawal } from './EnterPasswordBeforeWithdrawal';
import { useWithdrawFunds } from './useWithdrawFunds';

const { Text } = Typography;

const WithdrawAddressLabel = () => (
  <Text className="text-sm text-neutral-secondary">
    Withdrawal address{' '}
    <Text type="danger" className="text-sm">
      *
    </Text>
  </Text>
);

type WithdrawalAddressInputProps = {
  withdrawAddress: string;
  refusal: AddressRefusal | null;
  balanceGuard: BalanceGuard;
  onWithAddressChange: (value: string) => void;
  onContinue: () => void;
};
const WithdrawalAddressInput = ({
  withdrawAddress,
  refusal,
  balanceGuard,
  onWithAddressChange,
  onContinue,
}: WithdrawalAddressInputProps) => (
  <CardFlex $noBorder $padding="32px" className="w-full">
    <Flex gap={24} vertical>
      <Flex vertical gap={4}>
        <WithdrawAddressLabel />
        <Input
          value={withdrawAddress}
          onChange={(e) => onWithAddressChange(e.target.value)}
          placeholder="0x..."
          className="text-base"
          status={refusal ? 'error' : undefined}
        />
        {refusal ? (
          <AddressRefusalMessage refusal={refusal} />
        ) : (
          <Text className="text-neutral-secondary text-sm">
            Ensure this is an EVM-compatible address you can access on all
            relevant chains. ENS names aren’t supported.
          </Text>
        )}
      </Flex>

      <BalanceGuardedButton
        guard={balanceGuard}
        onClick={onContinue}
        type="primary"
        block
        size="large"
      >
        Continue
      </BalanceGuardedButton>
    </Flex>
  </CardFlex>
);

type EnterWithdrawalAddressProps = { onBack: () => void };

export const EnterWithdrawalAddress = ({
  onBack,
}: EnterWithdrawalAddressProps) => {
  const { masterSafes } = useMasterWalletContext();
  const { onReset, balanceStatus } = usePearlWallet();
  const balanceGuard: BalanceGuard = {
    balance: balanceStatus,
    action: 'withdraw',
  };
  const { goto } = usePageState();
  const { action, withdraw } = useWithdrawFunds();

  const [withdrawalAddress, setWithdrawalAddress] = useState('');
  const [refusal, setRefusal] = useState<AddressRefusal | null>(null);
  const [password, setPassword] = useState('');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const handleContinue = useCallback(() => {
    const pearlSafes = masterSafes?.map(({ address }) => address) ?? [];
    const newRefusal = getAddressRefusal(withdrawalAddress, pearlSafes);
    setRefusal(newRefusal);
    if (!newRefusal) setIsPasswordModalOpen(true);
  }, [withdrawalAddress, masterSafes]);

  const handleAddressChange = (address: string) => {
    setRefusal(null);
    setWithdrawalAddress(address);
  };

  const closePasswordModal = useCallback(() => {
    setIsPasswordModalOpen(false);
    setPassword('');
  }, []);

  const handleWithdraw = () => withdraw(withdrawalAddress as Address, password);

  const handleClose = () => {
    closePasswordModal();
    onReset(true);
  };

  return (
    <Flex gap={16} vertical style={cardStyles}>
      <ChainAndAmountOverview onBack={onBack} />
      <WithdrawalAddressInput
        withdrawAddress={withdrawalAddress}
        refusal={refusal}
        balanceGuard={balanceGuard}
        onWithAddressChange={handleAddressChange}
        onContinue={handleContinue}
      />

      {isPasswordModalOpen && action.state.step === 'idle' && (
        <Modal
          title="Authorize Withdrawal"
          closable={false}
          keyboard={false}
          maskClosable={false}
          centered
          open
          width={400}
          footer={null}
          styles={{ content: { padding: 24 }, header: { marginBottom: 24 } }}
        >
          <EnterPasswordBeforeWithdrawal
            password={password}
            balanceGuard={balanceGuard}
            onPasswordChange={setPassword}
            onWithdrawalFunds={handleWithdraw}
            onCancel={closePasswordModal}
          />
        </Modal>
      )}

      <MoneyActionWindow
        action={action}
        subject="Withdrawal"
        inProgress={{
          title: 'Withdrawal in Progress',
          description:
            'It usually takes a few minutes. Please keep the app open until the process is complete.',
        }}
        sent={{
          description: 'Funds transferred to your external wallet.',
          hasTransactionLinks: true,
        }}
        unknownButton={{ label: 'View Pearl Wallet' }}
        gasCase="pearl-withdraw"
        onFundGas={({ chain }) => goto(PAGES.FundPearlWallet, { chain })}
        onTryAgain={handleWithdraw}
        balanceGuard={balanceGuard}
        onClose={handleClose}
      />
    </Flex>
  );
};
