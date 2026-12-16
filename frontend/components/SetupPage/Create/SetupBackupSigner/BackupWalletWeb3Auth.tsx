import { Button, Flex, Typography } from 'antd';
import { RiAppleFill, RiGoogleFill } from 'react-icons/ri';

import { SETUP_SCREEN } from '@/constants';
import { COLOR } from '@/constants/colors';
import { useElectronApi } from '@/hooks/useElectronApi';
import { useSetup } from '@/hooks/useSetup';
import { Address } from '@/types/Address';

import { useWeb3AuthBackupWallet } from './useWeb3AuthBackupWallet';

const { Text } = Typography;

type BackupWalletWeb3AuthProps = {
  onSetUpManuallyClick: () => void;
  onFinish?: (address: Address) => void;
  showSuccessMessage?: boolean;
  /** Off when the screen shows the caption itself, outside its card. */
  hasCaption?: boolean;
};

type Web3AuthCaptionProps = {
  /** Set on the page background under the card rather than inside it. */
  isBelowCard?: boolean;
};

export const Web3AuthCaption = ({
  isBelowCard = false,
}: Web3AuthCaptionProps) => {
  const { termsAndConditionsWindow } = useElectronApi();
  const iconProps = isBelowCard
    ? { fill: COLOR.TEXT_NEUTRAL_TERTIARY, size: 16 }
    : { fill: COLOR.GRAY_2 };

  return (
    <Text
      type={isBelowCard ? undefined : 'secondary'}
      className={
        isBelowCard ? 'text-sm text-neutral-tertiary' : 'text-sm mt-16'
      }
    >
      <span className={isBelowCard ? 'font-weight-500' : undefined}>
        Set Up with
      </span>
      &nbsp;
      <RiGoogleFill {...iconProps} />
      &nbsp;/&nbsp;
      <RiAppleFill {...iconProps} />
      &nbsp; authentication service is provided by Web3Auth. For details on how
      your data is handled during authentication, please refer to the&nbsp;
      <a onClick={() => termsAndConditionsWindow?.show?.('web3auth-terms')}>
        Terms and Conditions
      </a>
      .
    </Text>
  );
};

export const BackupWalletWeb3Auth = ({
  onSetUpManuallyClick,
  onFinish,
  showSuccessMessage = true,
  hasCaption = true,
}: BackupWalletWeb3AuthProps) => {
  const { goto } = useSetup();

  const handleWeb3AuthSetupFinish = (address: Address) => {
    if (onFinish) {
      onFinish(address);
    } else {
      goto(SETUP_SCREEN.AgentOnboarding);
    }
  };

  const { openWeb3AuthModel } = useWeb3AuthBackupWallet({
    onFinish: handleWeb3AuthSetupFinish,
    showSuccessMessage,
  });

  return (
    <>
      <Button type="primary" size="large" onClick={openWeb3AuthModel}>
        <Flex justify="center" align="center">
          Set Up with&nbsp;
          <RiGoogleFill fill={COLOR.WHITE} />
          &nbsp;/&nbsp;
          <RiAppleFill fill={COLOR.WHITE} />
        </Flex>
      </Button>
      <Button size="large" onClick={onSetUpManuallyClick}>
        Provide Existing Backup Wallet
      </Button>

      {hasCaption && <Web3AuthCaption />}
    </>
  );
};
