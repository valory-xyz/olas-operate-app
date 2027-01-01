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
import { useCreateFirstWallet, useSetup } from '@/hooks';
import { AccountService } from '@/service/Account';
import { getErrorMessage } from '@/utils';

export const SetupPassword = () => {
  const { goto } = useSetup();
  const createFirstWallet = useCreateFirstWallet();
  const [form] = Form.useForm<PasswordSetupFieldsValues>();
  const message = useMessageApi();
  const [isLoading, setIsLoading] = useState(false);
  const { isValid } = usePasswordSetupValidity(form);

  const handleCreateEoa = async ({
    newPassword,
  }: PasswordSetupFieldsValues) => {
    if (!isValid) return;

    setIsLoading(true);
    let isAccountCreated = false;
    try {
      await AccountService.createAccount(newPassword);
      isAccountCreated = true;
      await AccountService.loginAccount(newPassword);
      await createFirstWallet(newPassword);
    } catch (e) {
      message.error(getErrorMessage(e));
      // The account can't be created twice; signing in creates the wallet that is missing.
      if (isAccountCreated) goto(SETUP_SCREEN.Welcome);
    } finally {
      setIsLoading(false);
    }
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
