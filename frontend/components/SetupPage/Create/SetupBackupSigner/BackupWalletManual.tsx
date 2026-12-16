import { Button, Flex, Form, FormItemProps, Input, Typography } from 'antd';
import { getAddress } from 'ethers/lib/utils';
import { useState } from 'react';
import { RiAppleFill, RiGoogleFill } from 'react-icons/ri';

import { FormFlex, FormLabel, RequiredMark } from '@/components/ui';
import { COLOR } from '@/constants';
import { useSetup } from '@/hooks/useSetup';
import { Address } from '@/types/Address';

import { useWeb3AuthBackupWallet } from './useWeb3AuthBackupWallet';

const { Text } = Typography;

const invalidAddressMessage = 'Please input a valid backup wallet address!';
const walletFieldRules: FormItemProps['rules'] = [
  {
    required: true,
    len: 42,
    pattern: /^0x[a-fA-F0-9]{40}$/,
    type: 'string',
    message: invalidAddressMessage,
  },
];

export const BackupWalletManualCaption = () => (
  <Text className="text-sm text-neutral-tertiary">
    Keep your backup wallet secure. If you lose both your password and backup
    wallet, you&apos;ll lose access to Pearl — permanently.
  </Text>
);

type BackupWalletManualProps = {
  onFinish: (address: Address) => void | Promise<void>;
  onWeb3AuthFinish?: (address: Address) => void | Promise<void>;
  /** The parent's latched decision, so the link can't appear or vanish mid-flow. */
  isWeb3AuthEnabled: boolean;
};

export const BackupWalletManual = ({
  onFinish,
  onWeb3AuthFinish,
  isWeb3AuthEnabled,
}: BackupWalletManualProps) => {
  const { setBackupSigner, isReplacingBackup } = useSetup();
  const [form] = Form.useForm();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFinish = async (values: { 'backup-signer': string }) => {
    let checksummedAddress: Address;
    try {
      checksummedAddress = getAddress(
        values['backup-signer'].toLowerCase(),
      ) as Address;
    } catch {
      form.setFields([
        { name: 'backup-signer', errors: [invalidAddressMessage] },
      ]);
      return;
    }

    if (!isReplacingBackup) {
      setBackupSigner({ address: checksummedAddress, type: 'manual' });
    }
    setIsSubmitting(true);
    try {
      await onFinish(checksummedAddress);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Suppress the hook's automatic success toast: onFinish runs an async apply
  // and shows its own error toast on failure. Firing a generic success toast
  // first would contradict the error toast if apply fails.
  const { openWeb3AuthModel } = useWeb3AuthBackupWallet({
    onFinish: onWeb3AuthFinish ?? onFinish,
    showSuccessMessage: false,
  });

  return (
    <>
      <FormFlex
        layout="vertical"
        form={form}
        onFinish={handleFinish}
        requiredMark={RequiredMark}
      >
        <Form.Item
          name="backup-signer"
          label={<FormLabel>Enter Backup Wallet Address</FormLabel>}
          rules={walletFieldRules}
        >
          <Input
            size="large"
            placeholder="e.g. 0x12345...54321"
            disabled={isSubmitting}
          />
        </Form.Item>
        <Button
          type="primary"
          size="large"
          htmlType="submit"
          loading={isSubmitting}
        >
          Continue
        </Button>
      </FormFlex>

      {isWeb3AuthEnabled && (
        <Button
          type="link"
          size="large"
          onClick={openWeb3AuthModel}
          disabled={isSubmitting}
          className="mt-8"
        >
          <Flex justify="center" align="center">
            Set Up Wallet with&nbsp;
            <RiGoogleFill fill={COLOR.PRIMARY} />
            &nbsp;/&nbsp;
            <RiAppleFill fill={COLOR.PRIMARY} />
          </Flex>
        </Button>
      )}
    </>
  );
};
