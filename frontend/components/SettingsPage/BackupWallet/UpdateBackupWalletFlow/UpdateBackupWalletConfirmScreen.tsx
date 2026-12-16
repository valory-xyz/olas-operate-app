import { Button, Flex, Input, message, Typography } from 'antd';
import { useCallback, useRef, useState } from 'react';
import { TbCopy } from 'react-icons/tb';
import styled from 'styled-components';

import { Alert, BackButton, cardStyles, ElevatedCard } from '@/components/ui';
import { SettingsScreenMap } from '@/constants/screen';
import {
  useApplyBackupOwner,
  useBackupOwnerStatus,
  useSettings,
  useSyncBackupOwner,
} from '@/hooks';
import { BackupWalletError } from '@/service/BackupWalletService';
import { copyToClipboard, toLinkedBackupOwner } from '@/utils';

import { useUpdateBackupWallet } from './UpdateBackupWalletContext';
import { UpdateBackupWalletResultModal } from './UpdateBackupWalletResultModal';

const { Title, Text } = Typography;

// Keeps the suffix button inside a default-height input.
const CopyButton = styled(Button)`
  &&&& {
    width: 24px;
    min-width: 24px;
    height: 24px;
  }
`;

const AddressBox = ({ address }: { address: string }) => {
  const handleCopy = useCallback(() => {
    copyToClipboard(address).then(() => message.success('Address copied!'));
  }, [address]);

  return (
    <Input
      readOnly
      value={address}
      suffix={
        <CopyButton
          type="text"
          size="small"
          icon={<TbCopy />}
          onClick={handleCopy}
        />
      }
    />
  );
};

type ResultStatus = 'idle' | 'in_progress' | 'success' | 'failure';

export const UpdateBackupWalletConfirmScreen = () => {
  const { goto } = useSettings();
  const { backupOwnerStatus } = useBackupOwnerStatus();
  const { newAddress, password, setPassword, resetFlow } =
    useUpdateBackupWallet();
  const { mutateAsync: applyBackupOwner } = useApplyBackupOwner();
  const { mutateAsync: syncBackupOwner } = useSyncBackupOwner();
  const [resultStatus, setResultStatus] = useState<ResultStatus>('idle');
  // Tracks the last apply/sync failure so retry can branch:
  //   PARTIAL_FAILURE / ALREADY_LINKED → canonical is stored server-side,
  //   retry must call sync to propagate to failed chains. Re-applying would
  //   hit the backend "Wallet Already Linked" 400 and loop forever.
  //   NETWORK_ERROR / other → canonical not stored, retry apply.
  const [lastErrorCode, setLastErrorCode] = useState<
    BackupWalletError['code'] | null
  >(null);
  const savedPasswordRef = useRef(password);

  const currentAddress = toLinkedBackupOwner(backupOwnerStatus) ?? null;

  const handleConfirm = async () => {
    if (!newAddress) return;
    setResultStatus('in_progress');
    setLastErrorCode(null);
    setPassword(null);
    try {
      await applyBackupOwner({
        backup_owner: newAddress,
        password: savedPasswordRef.current ?? undefined,
      });
      setResultStatus('success');
    } catch (error) {
      if (error instanceof BackupWalletError) setLastErrorCode(error.code);
      setResultStatus('failure');
    }
  };

  const handleRetry = async () => {
    if (
      lastErrorCode === 'PARTIAL_FAILURE' ||
      lastErrorCode === 'ALREADY_LINKED'
    ) {
      try {
        await syncBackupOwner();
        setLastErrorCode(null);
      } catch (error) {
        if (error instanceof BackupWalletError) setLastErrorCode(error.code);
        throw error;
      }
      return;
    }

    if (!newAddress) throw new Error('Missing new address');
    try {
      await applyBackupOwner({
        backup_owner: newAddress,
        password: savedPasswordRef.current ?? undefined,
      });
      setLastErrorCode(null);
    } catch (error) {
      if (error instanceof BackupWalletError) setLastErrorCode(error.code);
      throw error;
    }
  };

  const handleDone = () => {
    resetFlow();
    goto(SettingsScreenMap.Main);
  };

  const handleCancelOrBack = () => {
    resetFlow();
    goto(SettingsScreenMap.UpdateBackupWalletMethod);
  };

  return (
    <>
      <Flex style={cardStyles} vertical gap={32}>
        <ElevatedCard styles={{ body: { padding: 24 } }}>
          <Flex vertical gap={16}>
            <BackButton onPrev={handleCancelOrBack} />
            <Title level={3} className="m-0">
              Confirm Backup Wallet Update
            </Title>
            <Flex vertical gap={16}>
              <Flex vertical gap={4}>
                <Text type="secondary" className="text-sm">
                  Current backup wallet:
                </Text>
                {currentAddress ? (
                  <AddressBox address={currentAddress} />
                ) : (
                  <Text>—</Text>
                )}
              </Flex>
              <Flex vertical gap={4}>
                <Text type="secondary" className="text-sm">
                  New backup wallet:
                </Text>
                {newAddress && <AddressBox address={newAddress} />}
              </Flex>
            </Flex>
            <Alert
              type="warning"
              showIcon
              message={
                <Text>
                  This action will replace your current backup wallet. Make sure
                  you have access to the new address.
                </Text>
              }
            />
            <Flex gap={8} justify="flex-end">
              <Button
                disabled={resultStatus === 'in_progress'}
                onClick={handleCancelOrBack}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                loading={resultStatus === 'in_progress'}
                onClick={handleConfirm}
              >
                Update Backup Wallet
              </Button>
            </Flex>
          </Flex>
        </ElevatedCard>
      </Flex>

      {resultStatus !== 'idle' && (
        <UpdateBackupWalletResultModal
          status={resultStatus}
          onDone={handleDone}
          onRetry={handleRetry}
        />
      )}
    </>
  );
};
