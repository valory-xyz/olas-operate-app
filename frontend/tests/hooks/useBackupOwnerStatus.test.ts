import { renderHook } from '@testing-library/react';

import {
  getLinkedBackupOwnerRead,
  useBackupOwnerStatus,
} from '../../hooks/useBackupOwnerStatus';
import { BackupOwnerStatus } from '../../types';

const LINKED = '0x4444444444444444444444444444444444444444';

const status = (canonical: string | null) =>
  ({ canonical_backup_owner: canonical }) as BackupOwnerStatus;

jest.mock('../../context/OnlineStatusProvider', () => ({
  OnlineStatusContext: jest
    .requireActual('react')
    .createContext({ isOnline: true }),
}));

let capturedQueryConfig: Record<string, unknown> | undefined;
jest.mock('@tanstack/react-query', () => ({
  useQuery: (config: Record<string, unknown>) => {
    capturedQueryConfig = config;
    return {};
  },
}));

jest.mock('../../hooks/usePageState', () => ({
  usePageState: () => ({ isUserLoggedIn: true }),
}));

describe('getLinkedBackupOwnerRead', () => {
  it.each([
    ['a linked wallet', status(LINKED), false, false, LINKED],
    ['no linked wallet', status(null), false, false, null],
    [
      'a read in flight over a cached wallet',
      status(LINKED),
      true,
      false,
      undefined,
    ],
    ['no read yet', undefined, false, false, undefined],
    ['the first read in flight', undefined, true, false, undefined],
    ['a read in flight after a failure', status(LINKED), true, true, undefined],
  ])(
    'gives %s as an unfailed read of %p',
    (_case, read, isFetching, isError, expected) => {
      expect(getLinkedBackupOwnerRead(read, { isFetching, isError })).toEqual({
        linkedBackupOwner: expected,
        linkedBackupOwnerReadFailed: false,
      });
    },
  );

  it.each([
    ['a failed first read', undefined],
    ['a failed refetch over a cached wallet', status(LINKED)],
  ])('reports %s as failed, with no wallet', (_case, read) => {
    expect(
      getLinkedBackupOwnerRead(read, { isFetching: false, isError: true }),
    ).toEqual({ linkedBackupOwnerReadFailed: true });
  });
});

describe('useBackupOwnerStatus', () => {
  it('keeps polling with Pearl in the background, so a failed read recovers', () => {
    renderHook(() => useBackupOwnerStatus());

    expect(capturedQueryConfig?.refetchIntervalInBackground).toBe(true);
  });
});
