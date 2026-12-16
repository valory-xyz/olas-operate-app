import { Button, Flex } from 'antd';
import { useState } from 'react';

import {
  LoadingOutlined,
  SuccessOutlined,
  WarningOutlined,
} from '@/components/custom-icons';
import { Modal } from '@/components/ui';
import { useSupportModal } from '@/context/SupportModalProvider';

type ResultStatus = 'idle' | 'in_progress' | 'success' | 'failure';

type UpdateBackupWalletResultModalProps = {
  status: ResultStatus;
  onDone: () => void;
  onRetry: () => Promise<void>;
};

export const UpdateBackupWalletResultModal = ({
  status,
  onDone,
  onRetry,
}: UpdateBackupWalletResultModalProps) => {
  const { toggleSupportModal } = useSupportModal();
  const [internalStatus, setInternalStatus] = useState<ResultStatus>('idle');

  const activeStatus = internalStatus !== 'idle' ? internalStatus : status;

  const handleRetry = async () => {
    setInternalStatus('in_progress');
    try {
      await onRetry();
      setInternalStatus('success');
    } catch {
      setInternalStatus('failure');
    }
  };

  const handleDone = () => {
    setInternalStatus('idle');
    onDone();
  };

  if (activeStatus === 'in_progress') {
    return (
      <Modal
        open
        size="medium"
        closable={false}
        header={<LoadingOutlined role="status" aria-label="Loading" />}
        title="Backup Wallet Update in Progress"
        description="Updating backup wallet across all chains. Please keep the app open until the update is done."
      />
    );
  }

  if (activeStatus === 'success') {
    return (
      <Modal
        open
        size="medium"
        closable
        onCancel={handleDone}
        header={<SuccessOutlined />}
        title="Backup Wallet Updated!"
        description="Your backup wallet has been successfully updated."
        action={
          <Button type="primary" block onClick={handleDone} className="mt-32">
            Done
          </Button>
        }
      />
    );
  }

  if (activeStatus === 'failure') {
    return (
      <Modal
        open
        size="medium"
        closable
        onCancel={handleDone}
        header={<WarningOutlined />}
        title="Backup Wallet Update Failed"
        description="Please try again or contact the Valory support."
        action={
          <Flex vertical gap={12} className="mt-32 w-full">
            <Button type="primary" block onClick={handleRetry}>
              Try Again
            </Button>
            <Button block onClick={toggleSupportModal}>
              Contact Support
            </Button>
          </Flex>
        }
      />
    );
  }

  return null;
};
