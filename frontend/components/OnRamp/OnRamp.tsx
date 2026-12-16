import { Button, Flex, Modal, Spin, Typography } from 'antd';
import { useCallback, useState } from 'react';

import { Alert, BackButton, CardFlex } from '@/components/ui';
import { useOnRampContext } from '@/hooks';

import { OnRampPaymentSteps } from './OnRampPaymentSteps/OnRampPaymentSteps';
import { PayingReceivingTable } from './PayingReceivingTable/PayingReceivingTable';
import { GetOnRampRequirementsParams, OnRampMode } from './types';

const { Text, Title } = Typography;

const Loader = () => (
  <Flex
    justify="center"
    align="center"
    className="mt-32"
    style={{ height: 120 }}
  >
    <Spin />
  </Flex>
);

const KeepOpenAlert = () => (
  <Alert
    type="warning"
    showIcon
    message="Keep the app open until the process is complete. It may take a few minutes."
  />
);

type OnBackProps = Pick<OnRampProps, 'handleBack'>;

const OnBack = ({ handleBack }: OnBackProps) => {
  const [isDoNotLeavePageModalOpen, setIsDoNotLeavePageModalOpen] =
    useState(false);
  const { resetOnRampState } = useOnRampContext();

  const handleBackClick = useCallback(() => {
    setIsDoNotLeavePageModalOpen(true);
  }, []);

  const handleLeavePage = useCallback(() => {
    resetOnRampState();
    setIsDoNotLeavePageModalOpen(false);
    handleBack();
  }, [handleBack, resetOnRampState]);

  const handleStayOnPage = useCallback(() => {
    setIsDoNotLeavePageModalOpen(false);
  }, []);

  return (
    <>
      <BackButton onPrev={handleBackClick} />

      {isDoNotLeavePageModalOpen && (
        <Modal
          title="Do Not Leave This Page After Payment"
          onCancel={handleStayOnPage}
          footer={
            <Flex gap={12} justify="flex-end">
              <Button onClick={handleLeavePage}>Leave page</Button>
              <Button type="primary" onClick={handleStayOnPage}>
                Stay on this page
              </Button>
            </Flex>
          }
          open
          width={400}
          centered
          closable
          styles={{
            content: { padding: 24 },
            // Wraps the title before the 28 px close button, 12 px clear of it.
            header: { marginBottom: 12, paddingInlineEnd: 40 },
            footer: { marginTop: 32 },
          }}
        >
          If your credit/debit card payment has been successfully initiated, do
          not leave this page until the process is complete. Funds may take up
          to 10 minutes to be available.
        </Modal>
      )}
    </>
  );
};

type OnRampProps = {
  mode: OnRampMode;
  getOnRampRequirementsParams: GetOnRampRequirementsParams;
  handleBack: () => void;
  onOnRampCompleted?: () => void;
};

export const OnRamp = ({
  mode,
  getOnRampRequirementsParams,
  handleBack,
  onOnRampCompleted,
}: OnRampProps) => {
  const { networkId } = useOnRampContext();

  return (
    <Flex justify="center" className="pt-36">
      <CardFlex $noBorder $onboarding className="p-8">
        <OnBack handleBack={handleBack} />
        <Title level={3} className="mt-16">
          Buy Crypto with USD
        </Title>
        <Text type="secondary" className="mb-24">
          Use your credit or debit card to buy crypto effortlessly - powered by
          Transak.
        </Text>

        <KeepOpenAlert />

        {networkId ? (
          <Flex vertical gap={24} className="mt-32">
            <PayingReceivingTable
              onRampChainId={networkId}
              mode={mode}
              getOnRampRequirementsParams={getOnRampRequirementsParams}
            />
            <OnRampPaymentSteps
              mode={mode}
              onRampChainId={networkId}
              getOnRampRequirementsParams={getOnRampRequirementsParams}
              onOnRampCompleted={onOnRampCompleted}
            />
          </Flex>
        ) : (
          <Loader />
        )}
      </CardFlex>
    </Flex>
  );
};
