import { BackupWalletPasswordModal } from '@/components/ui';
import { SettingsScreenMap } from '@/constants/screen';
import { useSettings } from '@/hooks';

import { useUpdateBackupWallet } from './UpdateBackupWalletContext';

type UpdateBackupWalletPasswordModalProps = {
  open: boolean;
  onClose: () => void;
};

export const UpdateBackupWalletPasswordModal = ({
  open,
  onClose,
}: UpdateBackupWalletPasswordModalProps) => {
  const { goto } = useSettings();
  const { setPassword } = useUpdateBackupWallet();

  const handleValidPassword = async (password: string) => {
    setPassword(password);
    onClose();
    goto(SettingsScreenMap.UpdateBackupWalletMethod);
  };

  return (
    <BackupWalletPasswordModal
      open={open}
      title="Authorize Wallet Update"
      onValidPassword={handleValidPassword}
      onClose={onClose}
    />
  );
};
