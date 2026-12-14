import { Button, Flex, Form, Input } from 'antd';
import { useState } from 'react';

import { useValidatePassword } from '@/hooks/useValidatePassword';

import { Alert } from './Alert';
import { Modal } from './Modal';

const INVALID_PASSWORD = 'Password is not valid. Please try again.';
export const BACKUP_WALLET_LINK_FAILED =
  "Couldn't link your backup wallet. Please try again.";

type BackupWalletPasswordModalProps = {
  open: boolean;
  /** Runs with a valid password; a throw keeps the modal open with the link-failure message. */
  onValidPassword: (password: string) => Promise<void>;
  onClose: () => void;
};

/** "Authorize Backup Wallet Setup": asks for the account password before a backup wallet is linked. */
export const BackupWalletPasswordModal = ({
  open,
  onValidPassword,
  onClose,
}: BackupWalletPasswordModalProps) => {
  const { isLoading: isValidating, validatePassword } = useValidatePassword();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm();

  const handleClose = () => {
    setError(null);
    form.resetFields();
    onClose();
  };

  const handlePasswordSubmit = async (values: { password: string }) => {
    setError(null);
    setIsSubmitting(true);
    try {
      if (!(await validatePassword(values.password))) {
        setError(INVALID_PASSWORD);
        return;
      }
      try {
        await onValidPassword(values.password);
        form.resetFields();
      } catch (e) {
        console.error(e);
        setError(BACKUP_WALLET_LINK_FAILED);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  const isBusy = isValidating || isSubmitting;
  return (
    <Modal
      open={open}
      size="small"
      closable
      onCancel={handleClose}
      title="Authorize Backup Wallet Setup"
      action={
        <Flex vertical gap={12} className="w-full mt-16">
          {error && <Alert type="error" showIcon message={error} />}
          <Form form={form} layout="vertical" onFinish={handlePasswordSubmit}>
            <Form.Item
              label="Enter password"
              name="password"
              rules={[
                { required: true, message: 'Please enter your password' },
              ]}
            >
              <Input.Password size="large" disabled={isBusy} />
            </Form.Item>
            <Flex gap={8} justify="flex-end">
              <Button onClick={handleClose}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={isBusy}>
                Continue
              </Button>
            </Flex>
          </Form>
        </Flex>
      }
    />
  );
};
