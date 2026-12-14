import { ReactNode, useEffect, useState } from 'react';

import { BackupWalletPasswordModal, CardSkeleton } from '@/components/ui';
import { LatchedBackupSignerContext } from '@/context/LatchedBackupSignerContext';
import { ReadyBackupSigner, useBackupSignerGuard } from '@/hooks';
import { useBackupOwnerStatus } from '@/hooks/useBackupOwnerStatus';
import { useLinkBackupWallet } from '@/hooks/useLinkBackupWallet';
import { useSendToLinkBackupWallet } from '@/hooks/useSendToLinkBackupWallet';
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
  const { backupOwnerStatus, isError: isStatusError } = useBackupOwnerStatus();
  const { linkCheck, link } = useLinkBackupWallet(address);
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

  if (backupOwnerStatus === undefined) {
    return isStatusError ? (
      <BackupSignerUnavailable onBack={onBack} />
    ) : (
      <CardSkeleton />
    );
  }
  if (!needsLink) return <>{children}</>;
  if (linkCheck === BACKUP_WALLET_LINK_CHECK.Error) {
    return <BackupSignerUnavailable onBack={onBack} />;
  }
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

/**
 * Wraps an onboarding screen that creates the Pearl Safe: waits for a settled backup
 * signer (loader, or a retrying error), sends a user who needs a new one back to the
 * backup step, links it when no backup wallet is linked yet, then renders `children` with
 * the latched signer and shares it with Safe creation below through
 * `LatchedBackupSignerContext`. `onBack` is the screen's own Back, offered on the error
 * view, which replaces the screen, and run when the password modal is dismissed.
 */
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
