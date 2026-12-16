import { Button, Flex, Form, Input, Typography } from 'antd';
import { getAddress } from 'ethers/lib/utils';

import {
  Alert,
  BackButton,
  cardStyles,
  ElevatedCard,
  FormLabel,
  RequiredMark,
} from '@/components/ui';
import { BACKUP_WALLET_FIELD_RULES } from '@/constants';
import { SettingsScreenMap } from '@/constants/screen';
import { useBackupOwnerStatus, useSettings } from '@/hooks';
import { Address } from '@/types/Address';
import { toLinkedBackupOwner } from '@/utils';

import { useUpdateBackupWallet } from './UpdateBackupWalletContext';

const { Title, Text } = Typography;

type UpdateBackupWalletManualScreenProps = {
  /** Settings shows this screen in place of the method screen: Back leaves the flow. */
  standsInForMethod?: boolean;
};

export const UpdateBackupWalletManualScreen = ({
  standsInForMethod = false,
}: UpdateBackupWalletManualScreenProps) => {
  const { goto } = useSettings();
  const { backupOwnerStatus } = useBackupOwnerStatus();
  const { setNewAddress, sameAddressError, setSameAddressError, resetFlow } =
    useUpdateBackupWallet();
  const [form] = Form.useForm();
  const addressValue = Form.useWatch('backup-signer', form) as
    | string
    | undefined;

  const currentAddress = toLinkedBackupOwner(backupOwnerStatus) ?? null;
  const isAddressEmpty = !addressValue || addressValue.trim().length === 0;

  const handleManualSubmit = (values: { 'backup-signer': string }) => {
    let checksummedAddress: Address;
    try {
      checksummedAddress = getAddress(
        values['backup-signer'].toLowerCase(),
      ) as Address;
    } catch {
      form.setFields([
        { name: 'backup-signer', errors: ['Invalid Ethereum address'] },
      ]);
      return;
    }

    if (
      currentAddress &&
      checksummedAddress.toLowerCase() === currentAddress.toLowerCase()
    ) {
      setSameAddressError(true);
      return;
    }

    setSameAddressError(false);
    setNewAddress(checksummedAddress);
    goto(SettingsScreenMap.UpdateBackupWalletConfirm);
  };

  // Standing in for the method screen, Back leaves the flow, as the method screen's Back does.
  const handleBack = () => {
    if (!standsInForMethod) {
      goto(SettingsScreenMap.UpdateBackupWalletMethod);
      return;
    }
    resetFlow();
    goto(SettingsScreenMap.Main);
  };

  return (
    <Flex style={cardStyles} vertical gap={32}>
      <ElevatedCard styles={{ body: { padding: 24 } }}>
        <Flex vertical gap={16}>
          <BackButton onPrev={handleBack} />
          <Title level={3} className="m-0">
            Provide Existing Backup Wallet
          </Title>
          {sameAddressError && (
            <Alert
              wide
              type="error"
              showIcon
              message={
                <Flex vertical gap={4}>
                  <Text className="text-sm font-weight-500">
                    Wallet Already Linked
                  </Text>
                  <Text className="text-sm">
                    This wallet address matches your current backup wallet.
                    Please enter a different address.
                  </Text>
                </Flex>
              }
            />
          )}
          <Form
            layout="vertical"
            form={form}
            onFinish={handleManualSubmit}
            requiredMark={RequiredMark}
          >
            <Form.Item
              name="backup-signer"
              label={<FormLabel>Enter Backup Wallet Address</FormLabel>}
              rules={BACKUP_WALLET_FIELD_RULES}
              required
            >
              <Input size="large" placeholder="0x..." />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              block
              htmlType="submit"
              disabled={isAddressEmpty}
            >
              Continue
            </Button>
          </Form>
        </Flex>
      </ElevatedCard>
      <Text type="secondary" className="text-sm text-center">
        Keep your backup wallet secure. If you lose both your password and
        backup wallet, you&apos;ll lose access to Pearl — permanently.
      </Text>
    </Flex>
  );
};
