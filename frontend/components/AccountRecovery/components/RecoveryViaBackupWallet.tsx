import { Button, Typography } from 'antd';
import { TbShieldLock } from 'react-icons/tb';

import { CardTitle } from '@/components/ui';
import { COLOR } from '@/constants';
import { useWeb3AuthStatus } from '@/hooks';

import { useAccountRecoveryContext } from '../AccountRecoveryProvider';
import { RecoveryMethodCard, RecoveryMethodIcon } from '../styles';

const { Paragraph } = Typography;

export const ForgotPasswordCard = () => {
  const { onNext } = useAccountRecoveryContext();
  const { isWeb3AuthEnabled } = useWeb3AuthStatus();

  return (
    <RecoveryMethodCard>
      <RecoveryMethodIcon>
        <TbShieldLock size={24} color={COLOR.PRIMARY} />
      </RecoveryMethodIcon>
      <div className="recovery-method-card-body">
        <CardTitle className="mt-24 mb-8 text-lg">Forgot Password</CardTitle>
        <Paragraph
          className="text-neutral-secondary text-center mt-16 mb-32"
          style={{ minHeight: 72 }}
        >
          {isWeb3AuthEnabled
            ? 'Reset your password using the secret recovery phrase or the backup wallet.'
            : 'Reset your password using the secret recovery phrase.'}
        </Paragraph>
        <Button onClick={onNext} type="primary" block>
          Reset Password
        </Button>
      </div>
    </RecoveryMethodCard>
  );
};
