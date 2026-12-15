import { renderHook } from '@testing-library/react';

import {
  getLinkedBackupOwnerRead,
  useBackupOwnerStatus,
  useLinkedBackupOwnerRead,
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
let mockQueryResult: Record<string, unknown> = {};
jest.mock('@tanstack/react-query', () => ({
  useQuery: (config: Record<string, unknown>) => {
    capturedQueryConfig = config;
    return mockQueryResult;
  },
}));

jest.mock('../../hooks/usePageState', () => ({
  usePageState: () => ({ isUserLoggedIn: true }),
}));

beforeEach(() => {
  mockQueryResult = {};
  capturedQueryConfig = undefined;
});

describe('getLinkedBackupOwnerRead', () => {
  it.each([
    ['a linked wallet', status(LINKED), false, false, LINKED],
    ['no linked wallet', status(null), false, false, null],
    ['a stored value that is no address', status('0x1234'), false, false, null],
    [
      'a background refetch over a cached wallet',
      status(LINKED),
      true,
      false,
      LINKED,
    ],
    ['no read yet', undefined, false, false, undefined],
    ['the first read in flight', undefined, true, false, undefined],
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
    ['a failed first read', undefined, false],
    ['a failed refetch over a cached wallet', status(LINKED), false],
    ['a retry of a failed read', status(LINKED), true],
  ])('reports %s as failed, with no wallet', (_case, read, isFetching) => {
    expect(
      getLinkedBackupOwnerRead(read, { isFetching, isError: true }),
    ).toEqual({ linkedBackupOwnerReadFailed: true });
  });
});

describe('useBackupOwnerStatus', () => {
  it('keeps polling with Pearl in the background, so a failed read recovers', () => {
    renderHook(() => useBackupOwnerStatus());

    expect(capturedQueryConfig?.refetchIntervalInBackground).toBe(true);
  });
});

describe('useBackupOwnerStatus query', () => {
  type RefetchInterval = (query: { state: { status: string } }) => number;

  it.each([
    ['failing', 'error', 5_000],
    ['settled', 'success', 300_000],
  ])('polls a %s read every %s', (_case, queryStatus, interval) => {
    renderHook(() => useBackupOwnerStatus());

    const refetchInterval =
      capturedQueryConfig?.refetchInterval as RefetchInterval;
    expect(refetchInterval({ state: { status: queryStatus } })).toBe(interval);
  });

  it('passes the read state the linked-wallet rule needs', () => {
    const error = new Error('HTTP 500');
    mockQueryResult = {
      data: status(LINKED),
      isFetching: true,
      isError: true,
      error,
    };

    const { result } = renderHook(() => useBackupOwnerStatus());

    expect(result.current).toMatchObject({
      backupOwnerStatus: status(LINKED),
      isFetching: true,
      isError: true,
      error,
    });
  });

  it.each([
    [
      'a failed refetch',
      { isFetching: false, isError: true },
      { linkedBackupOwnerReadFailed: true },
    ],
    [
      'a background refetch',
      { isFetching: true, isError: false },
      { linkedBackupOwner: LINKED, linkedBackupOwnerReadFailed: false },
    ],
  ])('reads the linked wallet over %s', (_case, flags, expected) => {
    mockQueryResult = { data: status(LINKED), ...flags };

    const { result } = renderHook(() => useLinkedBackupOwnerRead());

    expect(result.current).toEqual(expected);
  });
});
