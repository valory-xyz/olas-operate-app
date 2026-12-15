import { ReactNode, useEffect, useState } from 'react';

import { BackupWalletPasswordModal, CardSkeleton } from '@/components/ui';
import { LatchedBackupSignerContext } from '@/context/LatchedBackupSignerContext';
import {
  BackupWalletLinkAction,
  ReadyBackupSigner,
  useBackupSignerGuard,
  useBackupWalletLinkAction,
  useElectronApi,
  useLogBackupSignerError,
  useSendToLinkBackupWallet,
} from '@/hooks';
import { Address } from '@/types';
import { getErrorMessage } from '@/utils';

import { BackupSignerUnavailable } from './BackupSignerUnavailable';

/** Links the setup backup wallet before `children` render, so the screen only runs with a backup wallet the middleware accepts. */
const LinkSetupBackupWallet = ({
  address,
  onBack,
  children,
}: {
  address?: Address;
  onBack: () => void;
  children: ReactNode;
}) => {
  const { linkAction, link } = useBackupWalletLinkAction(address);
  const sendToLinkBackupWallet = useSendToLinkBackupWallet();
  const { logEvent } = useElectronApi();
  const [isLinked, setIsLinked] = useState(false);

  const gateAction: BackupWalletLinkAction = isLinked
    ? { action: 'proceed' }
    : linkAction;
  const { action } = gateAction;
  useEffect(() => {
    if (action === 'changesSafe') sendToLinkBackupWallet(false);
  }, [action, sendToLinkBackupWallet]);
  useLogBackupSignerError(
    gateAction.action === 'unreadable' ? gateAction.reason : null,
    'while linking during setup',
  );

  switch (action) {
    case 'proceed':
      return <>{children}</>;
    case 'unreadable':
      return <BackupSignerUnavailable onBack={onBack} />;
    case 'needsPassword':
      return (
        <>
          <CardSkeleton />
          <BackupWalletPasswordModal
            open
            onValidPassword={async (password) => {
              try {
                await link(password);
              } catch (e) {
                logEvent?.(
                  `Backup wallet link failed during setup for ${address}: ${getErrorMessage(e)}`,
                );
                throw e;
              }
              setIsLinked(true);
            }}
            onClose={onBack}
          />
        </>
      );
    default:
      return <CardSkeleton />;
  }
};

/** Settles and links the backup signer before an onboarding screen that creates the Pearl Safe; `onBack` is that screen's Back. */
export const BackupSignerGate = ({
  children,
  onBack,
}: {
  children: (signer: ReadyBackupSigner) => ReactNode;
  onBack: () => void;
}) => {
  const { latchedSigner, isBackupSignerError } = useBackupSignerGuard();

  if (isBackupSignerError) return <BackupSignerUnavailable onBack={onBack} />;
  if (!latchedSigner) return <CardSkeleton />;

  return (
    <LatchedBackupSignerContext.Provider value={latchedSigner}>
      <LinkSetupBackupWallet
        address={latchedSigner.backupSignerAddress}
        onBack={onBack}
      >
        {children(latchedSigner)}
      </LinkSetupBackupWallet>
    </LatchedBackupSignerContext.Provider>
  );
};
