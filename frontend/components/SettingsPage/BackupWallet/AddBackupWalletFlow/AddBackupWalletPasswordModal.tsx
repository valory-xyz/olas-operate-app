import { BackupWalletPasswordModal } from '@/components/ui';
import { SettingsScreenMap } from '@/constants/screen';
import { useSettings } from '@/hooks';

import { useAddBackupWallet } from './AddBackupWalletContext';

type AddBackupWalletPasswordModalProps = {
  open: boolean;
  onClose: () => void;
};

export const AddBackupWalletPasswordModal = ({
  open,
  onClose,
}: AddBackupWalletPasswordModalProps) => {
  const { goto } = useSettings();
  const { setPassword } = useAddBackupWallet();

  const handleValidPassword = async (password: string) => {
    setPassword(password);
    onClose();
    goto(SettingsScreenMap.AddBackupWalletMethod);
  };

  return (
    <BackupWalletPasswordModal
      open={open}
      onValidPassword={handleValidPassword}
      onClose={onClose}
    />
  );
};
