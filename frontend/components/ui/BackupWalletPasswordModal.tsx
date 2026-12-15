import { Button, Flex, Form, Input } from 'antd';
import { useState } from 'react';

import { BACKUP_WALLET_LINK_FAILED_MESSAGE } from '@/constants/backupWallet';
import { useValidatePassword } from '@/hooks/useValidatePassword';

import { Alert } from './Alert';
import { Modal } from './Modal';

const INVALID_PASSWORD = 'Password is not valid. Please try again.';

type BackupWalletPasswordModalProps = {
  open: boolean;
  /** Runs with a valid password; a throw keeps the modal open with the link-failure message. */
  onValidPassword: (password: string) => Promise<void>;
  onClose: () => void;
  title?: string;
};

/** Asks for the account password before the backup wallet changes. */
export const BackupWalletPasswordModal = ({
  open,
  onValidPassword,
  onClose,
  title = 'Authorize Backup Wallet Setup',
}: BackupWalletPasswordModalProps) => {
  const { checkPassword } = useValidatePassword();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm();

  const handleClose = () => {
    // Closing would not stop a link already sent.
    if (isSubmitting) return;
    setError(null);
    form.resetFields();
    onClose();
  };

  const handlePasswordSubmit = async (values: { password: string }) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const check = await checkPassword(values.password);
      if (check !== 'valid') {
        setError(
          check === 'invalid'
            ? INVALID_PASSWORD
            : BACKUP_WALLET_LINK_FAILED_MESSAGE,
        );
        return;
      }
      await onValidPassword(values.password);
      form.resetFields();
    } catch (e) {
      console.error(e);
      setError(BACKUP_WALLET_LINK_FAILED_MESSAGE);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  // The password check runs inside the submit, so this covers it too.
  const isBusy = isSubmitting;
  return (
    <Modal
      open={open}
      size="small"
      closable={!isBusy}
      onCancel={handleClose}
      title={title}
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
              <Button onClick={handleClose} disabled={isBusy}>
                Cancel
              </Button>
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
