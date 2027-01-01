import { Button, Flex, Modal, Typography } from 'antd';
import { useState } from 'react';

import { BalanceStatusAlert } from '@/components/BalanceStatus';
import { CardFlex, WalletsTooltip } from '@/components/ui';
import { PAGES } from '@/constants';
import { usePageState, useService, useServices } from '@/hooks';

import { useAgentWallet } from '../AgentWalletProvider';
import { AgentTransactionHistory } from './AgentTransactionHistory';
import { AgentWalletOperation } from './AgentWalletOperation';
import { AvailableAssetsTable } from './AvailableAssetsTable';

const { Text, Title } = Typography;

const AvailableAssetsTooltip = () => {
  const { selectedAgentConfig, selectedService } = useServices();
  const { serviceEoa, getServiceSafeOf } = useService(
    selectedService?.service_config_id,
  );
  const serviceSafe = getServiceSafeOf?.(
    selectedAgentConfig.evmHomeChainId,
    selectedService?.service_config_id,
  );
  return (
    <WalletsTooltip
      type="agent"
      eoaAddress={serviceEoa?.address}
      safeAddress={serviceSafe?.address}
      middlewareHomeChainId={selectedAgentConfig.middlewareHomeChainId}
    />
  );
};

const AvailableAssets = () => {
  const { balanceStatus } = useAgentWallet();
  return (
    <Flex vertical gap={12}>
      <Flex align="center" gap={8}>
        <Title level={5} className="m-0">
          Available Assets
        </Title>
        <AvailableAssetsTooltip />
      </Flex>
      <CardFlex $noBorder $padding="24px 24px 16px">
        <BalanceStatusAlert
          key={balanceStatus.chainName}
          balance={balanceStatus}
          centered
        />
        <AvailableAssetsTable />
      </CardFlex>
    </Flex>
  );
};

// const TransactionHistory = () => (
//   <Flex vertical gap={24}>
//     <Flex vertical gap={12}>
//       <Title level={5} className="m-0 text-lg">
//         Transaction History
//       </Title>
//       <CardFlex $noBorder>
//         <TransactionHistoryTable />
//       </CardFlex>
//     </Flex>
//   </Flex>
// );

type SomeFundsMaybeLockedModalProps = {
  onNext: () => void;
  onCancel: () => void;
};
const SomeFundsMaybeLockedModal = ({
  onNext,
  onCancel,
}: SomeFundsMaybeLockedModalProps) => {
  const { goto } = usePageState();

  return (
    <Modal
      open
      title="Some Funds May Be Locked"
      onCancel={onCancel}
      footer={null}
      centered
      width={400}
      closable
      styles={{ content: { padding: 24 } }}
    >
      <Flex vertical gap={8} className="mb-32 mt-12">
        <Text>
          Your agent may have funds locked in external smart contracts.
        </Text>
        <Text>
          Pearl can’t access or withdraw these funds for you. To retrieve them,
          go to the Agent Profile page and withdraw from those contracts.
        </Text>
        <Text>
          Before you proceed, confirm your agent has withdrawn all funds from
          external smart contracts.
        </Text>
      </Flex>
      <Flex vertical gap={8}>
        <Button onClick={() => goto(PAGES.Main)} type="primary" block>
          Withdraw Locked Funds
        </Button>
        <Button onClick={onNext} block>
          I’ve Withdrawn Locked Funds
        </Button>
        <Button onClick={onCancel} block>
          Cancel
        </Button>
      </Flex>
    </Modal>
  );
};

type BalancesAndAssetsProps = {
  onPartialWithdraw: () => void;
  onDecommissionConfirmed: () => void;
  onFundAgent: () => void;
};

export const BalancesAndAssets = ({
  onFundAgent,
  onPartialWithdraw,
  onDecommissionConfirmed,
}: BalancesAndAssetsProps) => {
  const [isWithdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const { selectedAgentConfig } = useServices();

  const handleDecommission = () => {
    const hasExternalFunds = selectedAgentConfig?.hasExternalFunds;

    if (hasExternalFunds) {
      setWithdrawModalVisible(true);
      return;
    }

    onDecommissionConfirmed();
  };

  return (
    <Flex vertical gap={32}>
      <AgentWalletOperation
        onWithdraw={onPartialWithdraw}
        onFundAgent={onFundAgent}
        onDecommission={handleDecommission}
      />
      <AvailableAssets />
      <AgentTransactionHistory />

      {isWithdrawModalVisible && (
        <SomeFundsMaybeLockedModal
          onCancel={() => setWithdrawModalVisible(false)}
          onNext={() => {
            setWithdrawModalVisible(false);
            onDecommissionConfirmed();
          }}
        />
      )}
    </Flex>
  );
};
