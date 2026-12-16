import { Button, Typography } from 'antd';
import { LuRectangleEllipsis } from 'react-icons/lu';
import { TbWallet } from 'react-icons/tb';

import { CardTitle } from '@/components/ui';
import { COLOR } from '@/constants';
import { useWeb3AuthStatus } from '@/hooks';

import { useAccountRecoveryContext } from '../AccountRecoveryProvider';
import { RESET_METHOD } from '../constants';
import { RecoveryMethodCard, RecoveryMethodIcon } from '../styles';

const { Paragraph } = Typography;

const SrpCard = () => {
  const { selectResetMethodAndProceed } = useAccountRecoveryContext();

  return (
    <RecoveryMethodCard>
      <RecoveryMethodIcon>
        <LuRectangleEllipsis size={24} color={COLOR.PRIMARY} />
      </RecoveryMethodIcon>
      <div className="recovery-method-card-body">
        <CardTitle className="mt-24 mb-8 text-lg">
          Via Secret Recovery Phrase
        </CardTitle>
        <Paragraph
          className="text-neutral-secondary text-center mt-16 mb-32"
          style={{ minHeight: 48 }}
        >
          Enter the secret recovery phrase you&apos;ve received during Pearl
          sign up.
        </Paragraph>
        <Button
          onClick={() => selectResetMethodAndProceed(RESET_METHOD.SRP)}
          type="primary"
          block
        >
          Reset via Recovery Phrase
        </Button>
      </div>
    </RecoveryMethodCard>
  );
};

const BackupWalletCard = () => {
  const { isRecoveryAvailable, selectResetMethodAndProceed } =
    useAccountRecoveryContext();

  return (
    <RecoveryMethodCard>
      <RecoveryMethodIcon>
        <TbWallet size={24} color={COLOR.PRIMARY} />
      </RecoveryMethodIcon>
      <div className="recovery-method-card-body">
        <CardTitle className="mt-24 mb-8 text-lg">Via Backup Wallet</CardTitle>
        <Paragraph
          className="text-neutral-secondary text-center mt-16 mb-32"
          style={{ minHeight: 48 }}
        >
          Reset with the backup wallet you&apos;ve set up during Pearl sign up.
        </Paragraph>
        {isRecoveryAvailable ? (
          <Button
            onClick={() =>
              selectResetMethodAndProceed(RESET_METHOD.BackupWallet)
            }
            block
          >
            Reset via Backup Wallet
          </Button>
        ) : (
          <Paragraph
            className="flex align-center text-neutral-tertiary text-sm mb-0 justify-center"
            style={{ height: 36 }}
          >
            No backup wallet found. Set up a backup wallet first.
          </Paragraph>
        )}
      </div>
    </RecoveryMethodCard>
  );
};

export const SelectPasswordResetOption = () => {
  const { isWeb3AuthEnabled } = useWeb3AuthStatus();

  return (
    <>
      <SrpCard />
      {isWeb3AuthEnabled && <BackupWalletCard />}
    </>
  );
};
