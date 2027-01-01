import type * as StartFailureModule from '../../../electron/utils/startFailure';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const { StartError, readStartFailure, toStartFailure } = jest.requireActual<
  typeof StartFailureModule
>('../../../electron/utils/startFailure');

describe('readStartFailure', () => {
  it.each([
    ['{"code": "DISK_FULL"}', { code: 'DISK_FULL' }],
    ['{"code": "NEWER_VERSION"}', { code: 'NEWER_VERSION' }],
    [
      '{"code": "FILE_UNREADABLE", "file": "wallets/ethereum.json"}',
      { code: 'FILE_UNREADABLE', file: 'wallets/ethereum.json' },
    ],
    ['{"code": "FILE_UNREADABLE"}', { code: 'PART_STOPPED' }],
    ['{"code": "SOMETHING_NEW"}', { code: 'PART_STOPPED' }],
    ['{"code": "DISK_F', { code: 'PART_STOPPED' }],
    ['null', { code: 'PART_STOPPED' }],
  ])('reads %s', (json, failure) => {
    expect(readStartFailure(`PEARL_START_FAILURE ${json}`)).toEqual(failure);
  });

  it('finds no failure in any other line', () => {
    expect(readStartFailure('INFO: {"code": "DISK_FULL"}')).toBeNull();
  });
});

describe('toStartFailure', () => {
  it('keeps the failure an error carries', () => {
    const error = new StartError({ code: 'PORT_IN_USE' }, 'port taken');
    expect(toStartFailure(error)).toEqual({ code: 'PORT_IN_USE' });
  });

  it.each(['ENOSPC', 'EDQUOT'])('reads %s as a full disk', (code) => {
    const error = Object.assign(new Error('write failed'), { code });
    expect(toStartFailure(error)).toEqual({ code: 'DISK_FULL' });
  });

  it.each([
    Object.assign(new Error('denied'), { code: 'EACCES' }),
    Object.assign(new Error('listen'), { code: 'EADDRINUSE' }),
    new Error('anything else'),
    undefined,
  ])('reads %s as a part that stopped', (error) => {
    expect(toStartFailure(error)).toEqual({ code: 'PART_STOPPED' });
  });
});
