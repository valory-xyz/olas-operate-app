import { Button, Flex, Modal, ModalProps, Typography } from 'antd';
import { useCallback, useState } from 'react';

import {
  LoadingOutlined,
  SuccessOutlined,
  WarningOutlined,
} from '@/components/custom-icons';
import { cardStyles, InsufficientSignerGasModal } from '@/components/ui';
import { AddressZero, PAGES } from '@/constants';
import { useSupportModal } from '@/context/SupportModalProvider';
import { useInsufficientGasModal, usePageState } from '@/hooks';

import { useAgentWallet } from '../AgentWalletProvider';
import { STEPS } from '../types';
import { ChainAndAmountOverview } from './ChainAndAmountOverview';
import { useWithdrawFunds } from './useWithdrawFunds';

const { Title, Text } = Typography;

/** Content padding of the withdrawal result modal for the given state. */
export const getWithdrawalModalStyles = (
  isInProgress: boolean,
): ModalProps['styles'] => ({
  content: { padding: isInProgress ? '48px 32px' : 32 },
});

type WithdrawalInProgressProps = {
  title?: string;
  subtitle?: string;
};

export const WithdrawalInProgress = ({
  title = 'Withdrawal in Progress',
  subtitle = 'It usually takes 1-2 minutes.',
}: WithdrawalInProgressProps) => (
  <Flex gap={32} vertical>
    <Flex align="center" justify="center">
      <LoadingOutlined />
    </Flex>
    <Flex gap={12} vertical align="center" className="text-center">
      <Title level={5} className="m-0">
        {title}
      </Title>
      <Text type="secondary">{subtitle}</Text>
    </Flex>
  </Flex>
);

export const WithdrawalComplete = () => {
  const { goto } = usePageState();
  return (
    <Flex gap={32} vertical>
      <Flex align="center" justify="center">
        <SuccessOutlined />
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Title level={5} className="m-0">
          Withdrawal Complete!
        </Title>
        <Text type="secondary">Funds transferred to the Pearl wallet.</Text>
      </Flex>

      <Button onClick={() => goto(PAGES.PearlWallet)} type="primary" block>
        Go to Pearl Wallet
      </Button>
    </Flex>
  );
};

type WithdrawalFailedProps = { onTryAgain: () => void };
export const WithdrawalFailed = ({ onTryAgain }: WithdrawalFailedProps) => {
  const { toggleSupportModal } = useSupportModal();

  const openSupportModal = () => {
    toggleSupportModal();
  };

  return (
    <Flex gap={32} vertical>
      <Flex align="center" justify="center">
        <WarningOutlined />
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Title level={5} className="m-0">
          Withdrawal Failed
        </Title>
        <Text type="secondary">
          Something went wrong with your withdrawal. Please try again or contact
          Valory support.
        </Text>
      </Flex>

      <Flex gap={12} vertical className="text-center">
        <Button onClick={onTryAgain} type="primary" block>
          Try Again
        </Button>
        <Button onClick={openSupportModal} type="default" block>
          Contact Support
        </Button>
      </Flex>
    </Flex>
  );
};

type EnterWithdrawalAddressProps = { onBack: () => void };

export const Withdraw = ({ onBack }: EnterWithdrawalAddressProps) => {
  const {
    isLoading,
    isError,
    isSuccess,
    error,
    onWithdrawFunds,
    resetMutation,
  } = useWithdrawFunds();
  const { setFundInitialValues, setFundEntrySource, updateStep } =
    useAgentWallet();

  const [isWithdrawModalVisible, setWithdrawModalVisible] = useState(false);

  const handleWithdrawFunds = useCallback(() => {
    setWithdrawModalVisible(true);
    onWithdrawFunds();
  }, [onWithdrawFunds]);

  const closeWithdrawModal = useCallback(
    () => setWithdrawModalVisible(false),
    [],
  );

  const gasModalProps = useInsufficientGasModal({
    isError,
    error,
    caseType: 'agent-withdraw',
    onFund: (gasError) => {
      // `prefill_amount_wei` is always the native gas token (backend contract:
      // it's looked up from DEFAULT_EOA_TOPUPS[chain][ZERO_ADDRESS]), so key
      // it by AddressZero — FundAgent maps AddressZero → the chain's native
      // symbol automatically via TOKEN_CONFIG.
      setFundInitialValues({ [AddressZero]: gasError.prefill_amount_wei });
      // The withdrawal signer is the AgentEOA. Force all native gas to the
      // EOA in the Fund Agent flow rather than letting the EOA-vs-Safe split
      // route it to the Safe based on a stale eoaTokenRequirements poll.
      setFundEntrySource('gas-error');
      updateStep(STEPS.FUND_AGENT);
    },
    onClose: closeWithdrawModal,
    resetMutation,
  });

  return (
    <Flex gap={16} vertical style={cardStyles}>
      <ChainAndAmountOverview
        onBack={onBack}
        onWithdraw={handleWithdrawFunds}
      />

      {isWithdrawModalVisible &&
        (gasModalProps ? (
          <InsufficientSignerGasModal {...gasModalProps} />
        ) : (
          <Modal
            onCancel={
              isLoading ? undefined : () => setWithdrawModalVisible(false)
            }
            closable={!isLoading}
            centered
            open
            width={460}
            title={null}
            footer={null}
            styles={getWithdrawalModalStyles(!isError && !isSuccess)}
          >
            {isError ? (
              <WithdrawalFailed onTryAgain={handleWithdrawFunds} />
            ) : isSuccess ? (
              <WithdrawalComplete />
            ) : (
              <WithdrawalInProgress
                title="Agent Decommission in Progress"
                subtitle="It usually takes 3-4 minutes."
              />
            )}
          </Modal>
        ))}
    </Flex>
  );
};
