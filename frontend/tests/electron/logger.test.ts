import fs from 'fs';

const mockFileTransport = jest.fn();
const mockCreateLogger = jest.fn();

jest.mock('../../../electron/constants', () => ({
  paths: { dotOperateDirectory: '/home/user/.operate' },
}));
jest.mock('logform', () => ({ format: mockFormat() }), { virtual: true });
jest.mock(
  'winston',
  () => ({
    addColors: jest.fn(),
    format: mockFormat(),
    transports: { Console: jest.fn(), File: mockFileTransport },
    createLogger: mockCreateLogger,
  }),
  { virtual: true },
);
jest.mock(
  'electron-log',
  () => ({
    transports: { file: {}, console: {} },
    initialize: jest.fn(),
  }),
  { virtual: true },
);

const mockFormat = () =>
  Object.assign(
    jest.fn(() => jest.fn()),
    {
      combine: jest.fn(),
      timestamp: jest.fn(),
      printf: jest.fn(),
      colorize: jest.fn(),
    },
  );

const loadLogger = () => {
  jest.isolateModules(() => {
    jest.requireActual('../../../electron/logger');
  });
};

describe('logger', () => {
  let mkdir: jest.SpyInstance;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    mockFileTransport.mockClear();
    mkdir = jest.spyOn(fs, 'mkdirSync').mockReturnValue(undefined);
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    mkdir.mockRestore();
    consoleError.mockRestore();
  });

  it('writes three log files, in a folder that can already exist', () => {
    loadLogger();
    expect(mockFileTransport).toHaveBeenCalledTimes(3);
    expect(mkdir).toHaveBeenCalledWith('/home/user/.operate', {
      recursive: true,
    });
  });

  it('logs to the console only when the log folder cannot be made', () => {
    mkdir.mockImplementation(() => {
      throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    });
    loadLogger();
    expect(mockFileTransport).not.toHaveBeenCalled();
  });
});
