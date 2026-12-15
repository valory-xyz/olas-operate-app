import React from 'react';

/**
 * Shared jest mock for `BackupWalletPasswordModal`, for specs of the
 * components that wrap it.
 *
 * The modal's own validation, errors and default title are covered by
 * `BackupWalletPasswordModal.test.tsx`; wrapper specs only check the props
 * they pass and what their callbacks do. The stub records every render's props
 * in `backupWalletPasswordModalProps` and, while `open`, renders a
 * `valid password` button (calls `onValidPassword('correct')`) and `Cancel`
 * (calls `onClose`). If the modal's props change, update this one helper
 * instead of a copy in each spec.
 *
 * Usage:
 *
 *   jest.mock('../../../../../components/ui', () => ({
 *     BackupWalletPasswordModal: require('../../../../helpers/backupWalletPasswordModalMock').backupWalletPasswordModalMock,
 *   }));
 */
type BackupWalletPasswordModalProps = {
  open: boolean;
  title?: string;
  onValidPassword: (password: string) => Promise<void>;
  onClose: () => void;
};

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
