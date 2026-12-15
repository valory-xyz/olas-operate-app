import React from 'react';

import type { BackupWalletPasswordModal } from '../../components/ui/BackupWalletPasswordModal';

type BackupWalletPasswordModalProps = React.ComponentProps<
  typeof BackupWalletPasswordModal
>;

export const backupWalletPasswordModalProps = jest.fn();

/** Records each render's props; while `open`, renders `valid password` and `Cancel` buttons. */
export const backupWalletPasswordModalMock = (
  props: BackupWalletPasswordModalProps,
) => {
  backupWalletPasswordModalProps(props);
  return props.open ? (
    <div>
      <button onClick={() => props.onValidPassword('correct')}>
        valid password
      </button>
      <button onClick={props.onClose}>Cancel</button>
    </div>
  ) : null;
};
