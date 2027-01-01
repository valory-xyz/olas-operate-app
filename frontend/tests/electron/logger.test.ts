import { EventEmitter } from 'events';
import path from 'path';

import { ONE_DAY_IN_MS, ONE_MINUTE_IN_MS } from '../../utils/time';

const TEN_MEGABYTES = 10 * 1024 * 1024;
const LEVELS = ['cli', 'electron', 'next'];

const mockFileTransport = jest.fn();
let mockFileStream: EventEmitter;
class MockFile {
  filename: string;
  level: string;
  constructor(options: { filename: string; level: string }) {
    mockFileTransport(options);
    this.filename = path.basename(options.filename);
    this.level = options.level;
  }
  _createStream(_source: EventEmitter) {
    return mockFileStream;
  }
}
const mockCreateLogger = jest.fn();

jest.mock('../../../electron/constants', () => ({
  paths: {
    cliLogFile: '/home/user/.operate/cli.log',
    electronLogFile: '/home/user/.operate/electron.log',
    nextLogFile: '/home/user/.operate/next.log',
  },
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
  const logger = Object.assign(new EventEmitter(), {
    add: jest.fn(),
    log: jest.fn(),
    remove: jest.fn(),
  });
  mockCreateLogger.mockReturnValue(logger);
  jest.isolateModules(() => {
    jest.requireActual('../../../electron/logger');
  });
  const { transports } = mockCreateLogger.mock.lastCall[0] as {
    transports: MockFile[];
  };
  return {
    logger,
    getFile: (name: string) =>
      transports.find(({ filename }) => filename === name)!,
  };
};

describe('logger', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    mockFileTransport.mockClear();
    mockFileStream = new EventEmitter();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
    jest.useRealTimers();
  });

  it('writes three log files', () => {
    loadLogger();
    expect(
      mockFileTransport.mock.calls.map(([{ filename, maxFiles, maxsize }]) => [
        filename,
        maxFiles,
        maxsize,
      ]),
    ).toEqual([
      ['/home/user/.operate/cli.log', 5, TEN_MEGABYTES],
      ['/home/user/.operate/electron.log', 1, TEN_MEGABYTES],
      ['/home/user/.operate/next.log', 1, TEN_MEGABYTES],
    ]);
  });

  it('gives winston the stream of the file, which it ends at the size limit', () => {
    const file = loadLogger().getFile('cli.log');
    expect(file._createStream(new EventEmitter())).toBe(mockFileStream);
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
    const { logger, getFile } = loadLogger();
    const electronLog = getFile('electron.log');
    fail(logger, electronLog, new Error('disk full'));
    expect(logger.remove.mock.calls).toEqual([[electronLog]]);
    expect(consoleError).toHaveBeenCalledWith(
      'Stopped writing electron.log: Error: disk full',
    );
    expect(logger.log.mock.calls).toEqual([
      ['cli', 'Stopped writing electron.log (Error)'],
    ]);
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.log).toHaveBeenLastCalledWith(
      'electron',
      'Logging was interrupted (Error)',
    );
  });

  const diskFull = () =>
    Object.assign(new Error('disk full'), { code: 'ENOSPC' });
  const failWrite = (file: MockFile) =>
    file._createStream(new EventEmitter()).emit('error', diskFull());

  it.each([
    ['cli', 'electron'],
    ['electron', 'cli'],
    ['next', 'electron'],
  ])(
    'drops %s.log when its write fails, says so in %s.log, and opens it again a minute later',
    (level, otherLevel) => {
      const { logger, getFile } = loadLogger();
      const file = getFile(`${level}.log`);
      failWrite(file);
      expect(logger.remove.mock.calls).toEqual([[file]]);

      jest.advanceTimersByTime(ONE_MINUTE_IN_MS - 1);
      expect(logger.add).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(logger.add.mock.calls).toEqual([
        [expect.objectContaining({ filename: `${level}.log`, level })],
      ]);
      expect(logger.log.mock.calls).toEqual([
        [otherLevel, `Stopped writing ${level}.log (ENOSPC)`],
        [level, 'Logging was interrupted (ENOSPC)'],
      ]);
    },
  );

  it('opens one new file when the same one fails twice', () => {
    const { logger, getFile } = loadLogger();
    const file = getFile('electron.log');
    failWrite(file);
    failWrite(file);
    expect(logger.remove).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.add).toHaveBeenCalledTimes(1);
  });

  it('tries again when the file cannot be opened', () => {
    const { logger, getFile } = loadLogger();
    failWrite(getFile('electron.log'));
    mockFileTransport.mockImplementationOnce(() => {
      throw diskFull();
    });
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.add).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenLastCalledWith(
      'Could not reopen electron.log: Error: disk full',
    );
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['at once', 'ENOSPC', failWrite],
    [
      '5 ms after they open',
      'ENOSPC',
      (file: MockFile) => setTimeout(() => failWrite(file), 5),
    ],
    [
      'while they open',
      'EACCES',
      () => {
        throw Object.assign(new Error('denied'), { code: 'EACCES' });
      },
    ],
  ])(
    'opens all files again when they failed %s for over a day',
    (_, code, failAgain) => {
      const { logger, getFile } = loadLogger();
      logger.add.mockImplementation(failAgain);
      LEVELS.forEach((level) => failWrite(getFile(`${level}.log`)));
      jest.advanceTimersByTime(ONE_DAY_IN_MS + 10 * ONE_MINUTE_IN_MS);
      expect(
        logger.log.mock.calls.filter(([, line]) => line.startsWith('Stopped')),
      ).toEqual([
        ['electron', 'Stopped writing cli.log (ENOSPC)'],
        ['cli', 'Stopped writing electron.log (ENOSPC)'],
        ['electron', 'Stopped writing next.log (ENOSPC)'],
      ]);

      logger.add.mockReset();
      logger.log.mockClear();
      jest.advanceTimersByTime(2 * ONE_MINUTE_IN_MS);
      expect(logger.add.mock.calls.map(([{ level }]) => level)).toEqual(LEVELS);
      expect(logger.log.mock.calls).toEqual(
        LEVELS.map((level) => [level, `Logging was interrupted (${code})`]),
      );
    },
  );

  it.each([
    ['says nothing more', 'within a minute', ONE_MINUTE_IN_MS, []],
    [
      'says so again',
      'after more than a minute',
      ONE_MINUTE_IN_MS + 1,
      [['electron', 'Stopped writing cli.log (ENOSPC)']],
    ],
  ])(
    '%s in another log when a file opened again fails %s',
    (_, __, workedForMs, expectedLines) => {
      const { logger, getFile } = loadLogger();
      failWrite(getFile('cli.log'));
      jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
      logger.log.mockClear();
      consoleError.mockClear();
      jest.advanceTimersByTime(workedForMs);
      failWrite(logger.add.mock.lastCall[0]);
      expect(logger.log.mock.calls).toEqual(expectedLines);
      expect(consoleError.mock.calls).toEqual([
        ['Stopped writing cli.log: Error: disk full'],
      ]);
    },
  );

  it.each([
    ['the console', {}],
    ['no transport', undefined],
  ])('only removes %s when it fails', (_, transport) => {
    const { logger } = loadLogger();
    logger.emit('error', diskFull(), transport);
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.remove.mock.calls).toEqual([[transport]]);
    expect(logger.add).not.toHaveBeenCalled();
    expect(logger.log).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('opens all files a minute later when the log folder could not be made at the start', () => {
    LEVELS.forEach(() =>
      mockFileTransport.mockImplementationOnce(() => {
        throw diskFull();
      }),
    );
    const { logger } = loadLogger();
    const { transports } = mockCreateLogger.mock.lastCall[0];
    expect(transports).toHaveLength(1);
    expect(consoleError.mock.calls).toEqual(
      LEVELS.map((level) => [`Could not open ${level}.log: Error: disk full`]),
    );

    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.add.mock.calls.map(([{ level }]) => level)).toEqual(LEVELS);
    expect(logger.log.mock.calls).toEqual(
      LEVELS.map((level) => [level, 'Logging was interrupted (ENOSPC)']),
    );
  });

  it('keeps the files that open at the start when another one does not', () => {
    mockFileTransport.mockImplementationOnce(() => {
      throw diskFull();
    });
    const { logger, getFile } = loadLogger();
    expect(getFile('electron.log')).toBeDefined();
    expect(getFile('next.log')).toBeDefined();
    jest.advanceTimersByTime(ONE_MINUTE_IN_MS);
    expect(logger.add.mock.calls.map(([{ level }]) => level)).toEqual(['cli']);
  });
});
