import { Button, Flex, Input, Modal, Typography } from 'antd';
import { isAddress } from 'ethers/lib/utils';
import { useCallback, useState } from 'react';

import { MoneyActionWindow } from '@/components/MoneyAction';
import { CardFlex, cardStyles } from '@/components/ui';
import { PAGES } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { usePageState } from '@/hooks';
import { Address } from '@/types';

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
  onWithAddressChange: (value: string) => void;
  onContinue: () => void;
};
const WithdrawalAddressInput = ({
  withdrawAddress,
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
        />
        <Text className="text-neutral-secondary text-sm">
          Ensure this is an EVM-compatible address you can access on all
          relevant chains. ENS names aren’t supported.
        </Text>
      </Flex>

      <Button onClick={onContinue} type="primary" block size="large">
        Continue
      </Button>
    </Flex>
  </CardFlex>
);

type EnterWithdrawalAddressProps = { onBack: () => void };

export const EnterWithdrawalAddress = ({
  onBack,
}: EnterWithdrawalAddressProps) => {
  const message = useMessageApi();
  const { onReset } = usePearlWallet();
  const { goto } = usePageState();
  const { action, withdraw } = useWithdrawFunds();

  const [withdrawalAddress, setWithdrawalAddress] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const handleContinue = useCallback(() => {
    if (!isAddress(withdrawalAddress)) {
      message.error('Please enter a valid address');
      return;
    }

    setIsPasswordModalOpen(true);
  }, [withdrawalAddress, message]);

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
        onWithAddressChange={setWithdrawalAddress}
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
        onClose={handleClose}
      />
    </Flex>
  );
};
