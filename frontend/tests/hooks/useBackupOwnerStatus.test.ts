import { getSettledLinkedBackupOwner } from '../../hooks/useBackupOwnerStatus';
import { BackupOwnerStatus } from '../../types';

const LINKED = '0x4444444444444444444444444444444444444444';

const status = (canonical: string | null) =>
  ({ canonical_backup_owner: canonical }) as BackupOwnerStatus;

jest.mock('../../context/OnlineStatusProvider', () => ({
  OnlineStatusContext: {},
}));

describe('getSettledLinkedBackupOwner', () => {
  it.each([
    ['a linked wallet', status(LINKED), false, LINKED],
    ['no linked wallet', status(null), false, null],
    ['a read in flight over a cached wallet', status(LINKED), true, undefined],
    ['no read yet', undefined, false, undefined],
    ['the first read in flight', undefined, true, undefined],
  ])('gives %s as %p', (_case, read, isFetching, expected) => {
    expect(getSettledLinkedBackupOwner(read, isFetching)).toBe(expected);
  });
});
