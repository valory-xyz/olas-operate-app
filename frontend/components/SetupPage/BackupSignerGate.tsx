import { ReactNode, useEffect, useState } from 'react';

import { BackupWalletPasswordModal, CardSkeleton } from '@/components/ui';
import { LatchedBackupSignerContext } from '@/context/LatchedBackupSignerContext';
import {
  BACKUP_OWNER_STATUS_READ_STATE,
  getBackupOwnerStatusErrorReason,
  getBackupOwnerStatusReadState,
  ReadyBackupSigner,
  useBackupOwnerStatus,
  useBackupSignerGuard,
  useLinkBackupWallet,
  useLogBackupSignerError,
  useSendToLinkBackupWallet,
} from '@/hooks';
import { Address } from '@/types/Address';
import { BACKUP_WALLET_LINK_CHECK } from '@/utils/safe';

import { BackupSignerUnavailable } from './BackupSignerUnavailable';

/** Links the setup backup wallet before `children` render, so nothing is funded on a wallet the middleware would refuse. */
const LinkSetupBackupWallet = ({
  address,
  onBack,
  children,
}: {
  address?: Address;
  onBack: () => void;
  children: ReactNode;
}) => {
  const {
    backupOwnerStatus,
    isError: isStatusError,
    error: statusError,
  } = useBackupOwnerStatus();
  const { linkCheck, linkCheckErrorReason, link } =
    useLinkBackupWallet(address);
  const sendToLinkBackupWallet = useSendToLinkBackupWallet();
  const [isLinked, setIsLinked] = useState(false);

  const needsLink =
    !isLinked &&
    !!address &&
    backupOwnerStatus !== undefined &&
    !backupOwnerStatus.canonical_backup_owner;
  const isLinkRefused =
    needsLink && linkCheck === BACKUP_WALLET_LINK_CHECK.ChangesSafe;

  useEffect(() => {
    if (isLinkRefused) sendToLinkBackupWallet(false);
  }, [isLinkRefused, sendToLinkBackupWallet]);

  const isStatusUnreadable =
    getBackupOwnerStatusReadState(backupOwnerStatus, isStatusError) ===
    BACKUP_OWNER_STATUS_READ_STATE.Failed;
  let errorReason: string | null = null;
  if (isStatusUnreadable) {
    errorReason = getBackupOwnerStatusErrorReason(statusError);
  } else if (needsLink && linkCheck === BACKUP_WALLET_LINK_CHECK.Error) {
    errorReason = linkCheckErrorReason;
  }
  useLogBackupSignerError(errorReason, 'while linking during setup');

  if (errorReason !== null) return <BackupSignerUnavailable onBack={onBack} />;
  if (backupOwnerStatus === undefined) return <CardSkeleton />;
  if (!needsLink) return <>{children}</>;
  if (linkCheck !== BACKUP_WALLET_LINK_CHECK.Allowed) return <CardSkeleton />;

  return (
    <>
      <CardSkeleton />
      <BackupWalletPasswordModal
        open
        onValidPassword={async (password) => {
          await link(password);
          setIsLinked(true);
        }}
        onClose={onBack}
      />
    </>
  );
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
