import { Button, Flex, Form } from 'antd';
import React, { useState } from 'react';

import { BackButton, CardFlex, RequiredMark } from '@/components/ui';
import {
  PasswordSetupFields,
  PasswordSetupFieldsValues,
  SetupPasswordTitle,
  usePasswordSetupValidity,
} from '@/components/ui/forms';
import { COLOR, SETUP_SCREEN } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { useMnemonicExists, usePageState, useSetup } from '@/hooks';
import { AccountService } from '@/service/Account';
import { WalletService } from '@/service/Wallet';
import { getErrorMessage } from '@/utils';

export const SetupPassword = () => {
  const { goto, setPassword } = useSetup();
  const { setUserLoggedIn } = usePageState();
  const { setMnemonicExists } = useMnemonicExists();
  const [form] = Form.useForm<PasswordSetupFieldsValues>();
  const message = useMessageApi();
  const [isLoading, setIsLoading] = useState(false);
  const { isValid } = usePasswordSetupValidity(form);

  const handleCreateEoa = async ({
    newPassword,
  }: PasswordSetupFieldsValues) => {
    if (!isValid) return;

    setIsLoading(true);
    AccountService.createAccount(newPassword)
      .then(() => AccountService.loginAccount(newPassword))
      .then(() => WalletService.createEoa())
      .then(() => {
        // Mnemonic is always created for new accounts
        setMnemonicExists(true);
        setUserLoggedIn();
        // Hold the password in setup context so the backup-wallet step can
        // eager-write canonical_backup_owner right after the user picks an
        // address. Cleared by useApplyBackupDuringSetup once applied.
        setPassword(newPassword);
        goto(SETUP_SCREEN.SetupBackupSigner);
      })
      .catch((e: unknown) => {
        message.error(getErrorMessage(e));
      })
      .finally(() => setIsLoading(false));
  };

  return (
    <CardFlex $gap={32} $padding="32px" $noBorder>
      <Flex vertical gap={16}>
        <BackButton onPrev={() => goto(SETUP_SCREEN.Welcome)} />
        <SetupPasswordTitle title="Set Password" />
      </Flex>

      <Form
        name="createPassword"
        form={form}
        onFinish={handleCreateEoa}
        layout="vertical"
        requiredMark={RequiredMark}
      >
        <Flex vertical gap={24}>
          <PasswordSetupFields
            firstFieldLabel="Enter password"
            secondFieldLabel="Confirm password"
            strengthCaptionColor={COLOR.TEXT_NEUTRAL_SECONDARY}
          />

          <Form.Item className="mb-0">
            <Button
              size="large"
              type="primary"
              htmlType="submit"
              disabled={!isValid}
              loading={isLoading}
              className="w-full"
            >
              Continue
            </Button>
          </Form.Item>
        </Flex>
      </Form>
    </CardFlex>
  );
};
