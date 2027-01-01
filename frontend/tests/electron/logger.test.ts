import { EventEmitter } from 'events';
import fs from 'fs';

const mockFileTransport = jest.fn();
class MockFile {
  filename: string;
  constructor(options: { filename: string }) {
    mockFileTransport(options);
    this.filename = options.filename;
  }
  _createStream(source: EventEmitter) {
    return source;
  }
}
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
    transports: { Console: jest.fn(), File: MockFile },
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
  const logger = Object.assign(new EventEmitter(), { remove: jest.fn() });
  mockCreateLogger.mockReturnValue(logger);
  jest.isolateModules(() => {
    jest.requireActual('../../../electron/logger');
  });
  const { transports } = mockCreateLogger.mock.lastCall[0] as {
    transports: MockFile[];
  };
  return {
    logger,
    electronLog: transports.find(
      ({ filename }) => filename === 'electron.log',
    )!,
  };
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

  it.each([
    [
      'a write fails',
      (_: EventEmitter, file: MockFile, error: Error) =>
        file._createStream(new EventEmitter()).emit('error', error),
    ],
    [
      'the file cannot be read',
      (logger: EventEmitter, file: MockFile, error: Error) =>
        logger.emit('error', error, file),
    ],
  ])('drops a log file when %s, and says so', (_, fail) => {
    const { logger, electronLog } = loadLogger();
    fail(logger, electronLog, new Error('disk full'));
    expect(logger.remove.mock.calls).toEqual([[electronLog]]);
    expect(consoleError).toHaveBeenCalledWith(
      'Stopped writing electron.log: Error: disk full',
    );
  });

  it('logs to the console only when the log folder cannot be made', () => {
    mkdir.mockImplementation(() => {
      throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    });
    loadLogger();
    expect(mockFileTransport).not.toHaveBeenCalled();
  });
});
