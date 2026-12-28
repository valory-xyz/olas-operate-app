import { Button, Flex, Typography } from 'antd';
import { TbWallet } from 'react-icons/tb';
import { useBoolean } from 'usehooks-ts';

import { Alert, CardSection } from '@/components/ui';
import { COLOR } from '@/constants';
import { useBackupOwnerStatus, useBackupWalletUpdatePrompt } from '@/hooks';
import { toLinkedBackupOwner } from '@/utils';

import { SettingsIconContainer } from '../styles';
import { AddBackupWalletPasswordModal } from './AddBackupWalletFlow';
import { AddressBox } from './AddressBox';
import { SyncBackupWalletModal } from './SyncBackupWalletModal';
import { UpdateBackupWalletPasswordModal } from './UpdateBackupWalletFlow';

const { Text } = Typography;

export const BackupWalletSection = () => {
  const { backupOwnerStatus, isError, refetch } = useBackupOwnerStatus();
  const { isUpdatePromptVisible } = useBackupWalletUpdatePrompt();
  const {
    value: isAddPasswordOpen,
    setTrue: openAddPassword,
    setFalse: closeAddPassword,
  } = useBoolean(false);
  const {
    value: isUpdatePasswordOpen,
    setTrue: openUpdatePassword,
    setFalse: closeUpdatePassword,
  } = useBoolean(false);
  const {
    value: isSyncOpen,
    setTrue: openSync,
    setFalse: closeSync,
  } = useBoolean(false);

  const canonicalAddress = toLinkedBackupOwner(backupOwnerStatus) ?? null;
  const allChainsSynced = backupOwnerStatus?.all_chains_synced ?? true;

  // Show placeholder only when no data exists yet (first mount).
  // On subsequent refetches, cached data stays visible — no flicker.
  if (!backupOwnerStatus) {
    return (
      <CardSection $padding="24px" $borderBottom vertical gap={12}>
        <Flex gap={16}>
          <SettingsIconContainer>
            <TbWallet size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
          </SettingsIconContainer>
          <Flex vertical gap={6}>
            <div className="my-6">
              <Text strong>Backup Wallet</Text>
            </div>
            {isError ? (
              <Button
                size="small"
                className="w-fit text-sm"
                onClick={() => refetch()}
              >
                Failed to load. Retry
              </Button>
            ) : (
              <Text type="secondary">&mdash;</Text>
            )}
          </Flex>
        </Flex>
      </CardSection>
    );
  }

  // State A: no backup wallet
  if (canonicalAddress === null) {
    return (
      <>
        <CardSection $padding="24px" $borderBottom vertical gap={12}>
          <Flex gap={16}>
            <SettingsIconContainer>
              <TbWallet size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
            </SettingsIconContainer>
            <Flex vertical gap={6}>
              <div className="my-6">
                <Text strong>Backup Wallet</Text>
              </div>
              <Text className="text-sm text-neutral-secondary">
                No backup wallet added.
              </Text>
            </Flex>
          </Flex>
          <Alert
            wide
            type="warning"
            className="mt-4"
            showIcon
            message={
              <Flex vertical gap={4}>
                <Text className="text-sm font-weight-500">
                  Your funds are at risk!
                </Text>
                <Text className="text-sm">
                  Add a backup wallet to allow you to retrieve funds if you lose
                  your password and seed phrase.
                </Text>
                <Button
                  size="small"
                  className="w-fit text-sm mt-6"
                  onClick={openAddPassword}
                >
                  Add Backup Wallet
                </Button>
              </Flex>
            }
          />
        </CardSection>

        <AddBackupWalletPasswordModal
          open={isAddPasswordOpen}
          onClose={closeAddPassword}
        />
      </>
    );
  }

  // State C: backup set but out of sync, or (taking precedence) a Google/Apple
  // backup to replace. Updating applies the new address to every chain.
  if (isUpdatePromptVisible || !allChainsSynced) {
    const warning = isUpdatePromptVisible
      ? {
          title: 'Backup Wallet Update Recommended',
          body: 'We recommend a hardware wallet or a wallet with its own seed phrase as your backup, so you keep full control of recovery.',
          action: 'Update Backup Wallet',
          onAction: openUpdatePassword,
        }
      : {
          title: 'Backup Wallet Out of Sync',
          body: "Your backup wallet isn't applied across all chains. Sync now to apply it everywhere.",
          action: 'Sync Now',
          onAction: openSync,
        };

    return (
      <>
        <CardSection $padding="24px" $borderBottom vertical gap={12}>
          <Flex gap={16}>
            <SettingsIconContainer>
              <TbWallet size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
            </SettingsIconContainer>
            <Flex vertical flex={1} gap={6}>
              <div className="my-6">
                <Text strong>Backup Wallet</Text>
              </div>
              <AddressBox address={canonicalAddress} isCompact />
            </Flex>
          </Flex>
          <Alert
            wide
            type="warning"
            className="mt-4"
            showIcon
            message={
              <Flex vertical gap={4}>
                <Text className="text-sm font-weight-500">{warning.title}</Text>
                <Text className="text-sm">{warning.body}</Text>
                <Button
                  size="small"
                  className="w-fit text-sm mt-6"
                  onClick={warning.onAction}
                >
                  {warning.action}
                </Button>
              </Flex>
            }
          />
          {!isUpdatePromptVisible && (
            <Button
              size="small"
              className="w-fit text-sm"
              onClick={openUpdatePassword}
            >
              Update Backup Wallet
            </Button>
          )}
        </CardSection>

        {!isUpdatePromptVisible && (
          <SyncBackupWalletModal open={isSyncOpen} onClose={closeSync} />
        )}
        <UpdateBackupWalletPasswordModal
          open={isUpdatePasswordOpen}
          onClose={closeUpdatePassword}
        />
      </>
    );
  }

  // State B: backup set and in sync (also the loading/default state)
  return (
    <>
      <CardSection $padding="24px" $borderBottom vertical gap={12}>
        <Flex gap={16}>
          <SettingsIconContainer>
            <TbWallet size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
          </SettingsIconContainer>
          <Flex vertical flex={1} gap={6}>
            <div className="my-6">
              <Text strong>Backup Wallet</Text>
            </div>
            <AddressBox address={canonicalAddress} isCompact />
            <Button
              size="small"
              className="w-fit text-sm mt-6"
              onClick={openUpdatePassword}
            >
              Update Backup Wallet
            </Button>
          </Flex>
        </Flex>
      </CardSection>

      <UpdateBackupWalletPasswordModal
        open={isUpdatePasswordOpen}
        onClose={closeUpdatePassword}
      />
    </>
  );
};
