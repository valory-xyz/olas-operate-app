import { Button, Flex, Switch, Typography } from 'antd';
import { useMemo } from 'react';
import {
  TbFileText,
  TbShieldHalfFilled,
  TbShieldLock,
  TbSunHigh,
} from 'react-icons/tb';
import { useBoolean } from 'usehooks-ts';

import {
  Alert,
  CardSection,
  CardSkeleton,
  cardStyles,
  ElevatedCard,
} from '@/components/ui';
import { COLOR } from '@/constants';
import { SettingsScreenMap } from '@/constants/screen';
import {
  useElectronApi,
  useLatchedWeb3AuthEnabled,
  useMnemonicExists,
  useRecoveryPhraseBackup,
  useSettings,
  useStore,
} from '@/hooks';

import { BackupWalletSection } from './BackupWallet';
import {
  AddBackupWalletManualScreen,
  AddBackupWalletMethodScreen,
  AddBackupWalletProvider,
} from './BackupWallet/AddBackupWalletFlow';
import {
  UpdateBackupWalletConfirmScreen,
  UpdateBackupWalletManualScreen,
  UpdateBackupWalletMethodScreen,
  UpdateBackupWalletProvider,
} from './BackupWallet/UpdateBackupWalletFlow';
import { RecoveryModal } from './RecoveryModal';
import { SettingsDrawer } from './SettingsDrawer';
import { SettingsIconContainer } from './styles';
import { UpdatePasswordScreen } from './UpdatePassword';

const { Text, Paragraph, Title } = Typography;

const DefaultSettingsSection = ({ openDrawer }: { openDrawer: () => void }) => (
  <CardSection $padding="24px" $borderTop>
    <Flex gap={16}>
      <SettingsIconContainer>
        <TbFileText size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
      </SettingsIconContainer>
      <Flex vertical>
        <Text strong className="my-6">
          Default Settings
        </Text>
        <Text type="secondary" className="text-sm mt-6 mb-16">
          Predefined system values, for reference only.
        </Text>
        <Button className="w-max text-sm" onClick={openDrawer}>
          View Default Settings
        </Button>
      </Flex>
    </Flex>
  </CardSection>
);

const SecretRecoveryPhraseSetting = () => {
  const { isBackedUp } = useRecoveryPhraseBackup();
  const { mnemonicExists } = useMnemonicExists();
  const {
    value: isRecoveryModalOpen,
    setTrue: showRecoveryModal,
    setFalse: handleClose,
  } = useBoolean(false);

  // Don't show Secret Recovery Phrase section if mnemonic doesn't exist
  if (!mnemonicExists) return null;

  return (
    <>
      <CardSection $padding="24px" $borderTop vertical gap={8}>
        <Flex gap={16}>
          <SettingsIconContainer>
            <TbShieldHalfFilled
              size={20}
              fontSize={30}
              color={COLOR.TEXT_NEUTRAL_TERTIARY}
            />
          </SettingsIconContainer>
          <Flex vertical gap={12}>
            <div className="my-6">
              <Text strong>Secret Recovery Phrase</Text>
            </div>
            <Flex vertical gap={16}>
              <Text className="text-sm text-neutral-secondary">
                Back up your Secret Recovery Phrase so you never lose access to
                your Pearl account.
              </Text>
              <Alert
                showIcon
                type={isBackedUp ? 'success' : 'warning'}
                message={
                  isBackedUp
                    ? 'Secret Recovery Phrase backed up.'
                    : 'Secret Recovery Phrase not backed up.'
                }
                className="text-sm"
              />
              <Button
                className="w-fit text-sm"
                onClick={() => showRecoveryModal()}
              >
                Reveal Recovery Phrase
              </Button>
            </Flex>
          </Flex>
        </Flex>
      </CardSection>

      {isRecoveryModalOpen && <RecoveryModal open onClose={handleClose} />}
    </>
  );
};

const KeepDeviceAwakeSetting = () => {
  const { store } = useElectronApi();
  const { storeState } = useStore();
  const keepDeviceAwake = !!storeState?.keepDeviceAwake;

  return (
    <CardSection $padding="24px" vertical gap={8}>
      <Flex gap={16}>
        <SettingsIconContainer>
          <TbSunHigh size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
        </SettingsIconContainer>
        <Flex vertical gap={12}>
          <div className="my-6">
            <Text strong>Keep Device Awake</Text>
          </div>
          <Text className="text-sm text-neutral-secondary">
            Your device stays awake while auto-run is active. On laptops,
            closing the lid may still trigger sleep, and battery use may be
            higher.
          </Text>
          <Flex align="center" gap={12} className="mt-4">
            <Switch
              checked={keepDeviceAwake}
              onChange={(checked) => store?.set?.('keepDeviceAwake', checked)}
              size="small"
            />
            <Text className="text-sm">{keepDeviceAwake ? 'On' : 'Off'}</Text>
          </Flex>
        </Flex>
      </Flex>
    </CardSection>
  );
};

const SettingsMain = () => {
  const { goto } = useSettings();
  const {
    value: isDrawerOpen,
    setTrue: openDrawer,
    setFalse: closeDrawer,
  } = useBoolean(false);

  return (
    <Flex style={cardStyles} vertical gap={32}>
      <Title level={3} className="m-0">
        Settings
      </Title>
      <ElevatedCard styles={{ body: { paddingTop: 0, paddingBottom: 0 } }}>
        <CardSection $padding="24px" $borderBottom align="flex-start" gap={16}>
          <SettingsIconContainer>
            <TbShieldLock size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
          </SettingsIconContainer>
          <Flex vertical gap={6} flex={1}>
            <div className="my-6">
              <Paragraph strong className="mb-0">
                Password
              </Paragraph>
            </div>
            <Text className="text-sm">••••••••••••••••••••</Text>
            <Button
              size="small"
              className="text-sm w-fit mt-10"
              onClick={() => goto(SettingsScreenMap.UpdatePassword)}
            >
              Update Password
            </Button>
          </Flex>
        </CardSection>

        <BackupWalletSection />

        <KeepDeviceAwakeSetting />
        <DefaultSettingsSection openDrawer={openDrawer} />
        <SecretRecoveryPhraseSetting />
      </ElevatedCard>
      <SettingsDrawer isDrawerOpen={isDrawerOpen} onClose={closeDrawer} />
    </Flex>
  );
};

export const Settings = () => {
  const { screen } = useSettings();
  const isMethodScreen =
    screen === SettingsScreenMap.AddBackupWalletMethod ||
    screen === SettingsScreenMap.UpdateBackupWalletMethod;
  // Decided once per entry: switching the method screen later would drop a
  // typed address, or the Google/Apple listener and its result modal.
  const isWeb3AuthEnabled = useLatchedWeb3AuthEnabled(
    isMethodScreen ? screen : null,
  );
  const settingsScreen = useMemo(() => {
    if (isMethodScreen && isWeb3AuthEnabled === undefined) {
      return <CardSkeleton />;
    }

    switch (screen) {
      case SettingsScreenMap.Main:
        return <SettingsMain />;
      // The method screens only add the Google/Apple choice; while it is
      // off, address entry is shown directly.
      case SettingsScreenMap.AddBackupWalletMethod:
        return isWeb3AuthEnabled ? (
          <AddBackupWalletMethodScreen />
        ) : (
          <AddBackupWalletManualScreen standsInForMethod />
        );
      case SettingsScreenMap.AddBackupWalletManual:
        return <AddBackupWalletManualScreen />;
      case SettingsScreenMap.UpdateBackupWalletMethod:
        return isWeb3AuthEnabled ? (
          <UpdateBackupWalletMethodScreen />
        ) : (
          <UpdateBackupWalletManualScreen standsInForMethod />
        );
      case SettingsScreenMap.UpdateBackupWalletManual:
        return <UpdateBackupWalletManualScreen />;
      case SettingsScreenMap.UpdateBackupWalletConfirm:
        return <UpdateBackupWalletConfirmScreen />;
      case SettingsScreenMap.UpdatePassword:
        return <UpdatePasswordScreen />;
      default:
        return null;
    }
  }, [screen, isMethodScreen, isWeb3AuthEnabled]);

  return (
    <AddBackupWalletProvider>
      <UpdateBackupWalletProvider>{settingsScreen}</UpdateBackupWalletProvider>
    </AddBackupWalletProvider>
  );
};
