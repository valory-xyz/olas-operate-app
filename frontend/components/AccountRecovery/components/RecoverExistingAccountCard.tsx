import { Button, Typography } from 'antd';
import { TbFolderOpen } from 'react-icons/tb';

import { CardTitle } from '@/components/ui';
import { COLOR, SETUP_SCREEN } from '@/constants';
import { useSetup } from '@/hooks';

import { RecoveryMethodCard, RecoveryMethodIcon } from '../styles';

const { Paragraph } = Typography;

export const RecoverExistingAccountCard = () => {
  const { goto } = useSetup();

  return (
    <RecoveryMethodCard>
      <RecoveryMethodIcon>
        <TbFolderOpen size={24} color={COLOR.PRIMARY} />
      </RecoveryMethodIcon>
      <div className="recovery-method-card-body">
        <CardTitle className="mt-24 mb-8 text-lg">
          Recover an Existing Pearl Account
        </CardTitle>
        <Paragraph
          className="text-neutral-secondary text-center mt-16 mb-32"
          style={{ minHeight: 72 }}
        >
          Your account data is stored locally. If you have it from another
          machine, you may recover your Pearl account.
        </Paragraph>
        <Button onClick={() => goto(SETUP_SCREEN.MigrateOperateFolder)} block>
          View Instructions
        </Button>
      </div>
    </RecoveryMethodCard>
  );
};
