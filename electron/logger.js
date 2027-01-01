const fs = require('fs');
const winston = require('winston');
const { format } = require('logform');
const { paths } = require('./constants');
const log = require('electron-log');

const { combine, timestamp, printf } = format;

const logFormat = printf(({ level, message, timestamp }) => {
  return `${timestamp} ${level}: ${message}`;
});

const customLevels = {
  levels: {
    error: 0,
    warn: 1,
    info: 2,
    next: 3,
    cli: 4,
    electron: 5,
  },
  colors: {
    error: 'red',
    warn: 'yellow',
    info: 'blue',
    cli: 'green bold underline',
    electron: 'magenta bold underline',
    next: 'cyan bold underline',
  },
};

// Custom filter for specific levels, otherwise higher levels will include lower levels
const levelFilter = (level) =>
  format((info) => (info.level === level ? info : false))();

winston.addColors(customLevels.colors);

const TEN_MEGABYTES = 10 * 1024 * 1024;

/** The File transports throw without their folder, which a full disk can keep from existing. */
const hasLogFolder = () => {
  try {
    fs.mkdirSync(paths.dotOperateDirectory, { recursive: true });
    return true;
  } catch (error) {
    console.error(`Logging to the console only (${error.code})`);
    return false;
  }
};

const dropTransport = (error, transport) => {
  console.error(`Stopped writing ${transport?.filename ?? 'a log'}: ${error}`);
  logger.remove(transport);
};

/** winston ignores a failed write to its log file, and then stalls every other log too. */
class FileTransport extends winston.transports.File {
  _createStream(source) {
    return super
      ._createStream(source)
      .on('error', (error) => dropTransport(error, this));
  }
}

const createFileTransports = () => [
  new FileTransport({
    filename: 'cli.log',
    dirname: paths.dotOperateDirectory,
    level: 'cli',
    format: combine(levelFilter('cli'), timestamp(), logFormat),
    maxsize: TEN_MEGABYTES,
    maxFiles: 5,
  }),
  new FileTransport({
    filename: 'electron.log',
    dirname: paths.dotOperateDirectory,
    level: 'electron',
    format: combine(levelFilter('electron'), timestamp(), logFormat),
    maxFiles: 1,
    maxsize: TEN_MEGABYTES,
  }),
  new FileTransport({
    filename: 'next.log',
    dirname: paths.dotOperateDirectory,
    level: 'next',
    format: combine(levelFilter('next'), timestamp(), logFormat),
    maxFiles: 1,
    maxsize: TEN_MEGABYTES,
  }),
];

const logger = winston.createLogger({
  levels: customLevels.levels,
  transports: [
    new winston.transports.Console({
      level: 'electron',
      format: combine(winston.format.colorize(), timestamp(), logFormat),
    }),
    ...(hasLogFolder() ? createFileTransports() : []),
  ],
  format: combine(timestamp(), logFormat),
});

// A log file that cannot be read fails here, and would end Pearl without a listener.
logger.on('error', dropTransport);

// Electron logger configuration for frontend logs
log.transports.file.resolvePathFn = () => paths.nextLogFile;
log.transports.console.format = (info) => {
  const { level, data } = info;
  const colors = {
    error: '\x1b[31m',
    warn: '\x1b[33m',
    info: '\x1b[34m',
    reset: '\x1b[0m',
  };

  const time = new Date().toISOString();
  const logPrefix = `${colors[level]}${time} next:${colors.reset}`;
  return [logPrefix, ...data];
};
log.initialize();

module.exports = { logger, nextLogger: log };
