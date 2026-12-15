import React from 'react';

import type { BackupWalletPasswordModal } from '../../components/ui/BackupWalletPasswordModal';

/**
 * Shared jest mock for `BackupWalletPasswordModal`, for specs of the
 * components that wrap it.
 *
 * The modal's own validation, errors and default title are covered by
 * `BackupWalletPasswordModal.test.tsx`; wrapper specs only check the props
 * they pass and what their callbacks do. The stub records every render's props
 * in `backupWalletPasswordModalProps` and, while `open`, renders a
 * `valid password` button (calls `onValidPassword('correct')`) and `Cancel`
 * (calls `onClose`). The props type comes from the modal, so a props
 * change fails type-checking here instead of drifting from a copy in each spec.
 *
 * Usage:
 *
 *   jest.mock('../../../../../components/ui', () => ({
 *     BackupWalletPasswordModal: require('../../../../helpers/backupWalletPasswordModalMock').backupWalletPasswordModalMock,
 *   }));
 */
type BackupWalletPasswordModalProps = React.ComponentProps<
  typeof BackupWalletPasswordModal
>;

export const backupWalletPasswordModalProps = jest.fn();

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
