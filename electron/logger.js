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

const REOPEN_DELAY_MS = 60 * 1000;
const MAX_REOPENINGS = 24 * 60;

const LOG_FILES = {
  cli: { filename: paths.cliLogFile, maxFiles: 5 },
  electron: { filename: paths.electronLogFile, maxFiles: 1 },
  next: { filename: paths.nextLogFile, maxFiles: 1 },
};

const errorLabel = (error) => error?.code ?? error;

const logToOtherFile = (failedLevel, message, error) =>
  logger.log(
    failedLevel === 'electron' ? 'cli' : 'electron',
    `${message} (${errorLabel(error)})`,
  );

const reopenLater = (level, error, tries) => {
  if (tries > MAX_REOPENINGS) {
    logToOtherFile(
      level,
      `${level}.log stays closed until Pearl restarts`,
      error,
    );
    return;
  }
  setTimeout(() => {
    try {
      logger.add(createFileTransport(level, tries));
    } catch (openError) {
      console.error(`Could not reopen ${level}.log: ${openError}`);
      reopenLater(level, openError, tries + 1);
      return;
    }
    logger.log(level, `Logging was interrupted (${errorLabel(error)})`);
  }, REOPEN_DELAY_MS);
};

const dropped = new WeakSet();

const dropTransport = (error, transport) => {
  logger.remove(transport);
  // winston adds a removed transport back when it fails again.
  if (!(transport instanceof FileTransport) || dropped.has(transport)) return;
  dropped.add(transport);
  console.error(`Stopped writing ${transport.filename}: ${error}`);
  // A file that stayed open past the delay was working again, so its tries start over.
  const wasWorking = Date.now() - transport.openedAt > REOPEN_DELAY_MS;
  const tries = wasWorking ? 1 : transport.tries + 1;
  if (tries === 1) {
    logToOtherFile(
      transport.level,
      `Stopped writing ${transport.filename}`,
      error,
    );
  }
  reopenLater(transport.level, error, tries);
};

/** winston ignores a failed write to its log file, and then stalls every other log too. */
class FileTransport extends winston.transports.File {
  constructor(options, tries) {
    super(options);
    this.tries = tries;
    this.openedAt = Date.now();
  }

  _createStream(source) {
    return super
      ._createStream(source)
      .on('error', (error) => dropTransport(error, this));
  }
}

const createFileTransport = (level, tries = 0) =>
  new FileTransport(
    {
      ...LOG_FILES[level],
      level,
      format: combine(levelFilter(level), timestamp(), logFormat),
      maxsize: TEN_MEGABYTES,
    },
    tries,
  );

const logger = winston.createLogger({
  levels: customLevels.levels,
  transports: [
    new winston.transports.Console({
      level: 'electron',
      format: combine(winston.format.colorize(), timestamp(), logFormat),
    }),
    ...(hasLogFolder()
      ? Object.keys(LOG_FILES).map((level) => createFileTransport(level))
      : []),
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
