// electron-log only starts inside Electron, and this is about winston.
require.cache[require.resolve('electron-log')] = {
  exports: {
    transports: { file: {}, console: {} },
    initialize: () => {},
  },
};
// The wait before a log file is opened again, made short enough for a test.
const { setTimeout: wait } = global;
global.setTimeout = (run, ms, ...args) => wait(run, Math.min(ms, 200), ...args);

const fs = require('fs');
const { paths } = require('../../../../electron/constants');
const { logger } = require('../../../../electron/logger');

const LINES = Number(process.argv[2]);
const MISSING_FOLDER = process.argv[3];

/** Past winston's buffer, so that one stalled log file would hold back the others. */
const writeLines = async () => {
  for (let line = 1; line <= LINES; line += 1) {
    logger.electron(`electron line ${line}`);
    logger.cli(`cli line ${line}`);
    if (line % 50 === 0) await new Promise((resolve) => setImmediate(resolve));
  }
};

writeLines().then(async () => {
  if (MISSING_FOLDER) fs.mkdirSync(MISSING_FOLDER);
  else fs.unlinkSync(paths.electronLogFile);
  for (
    let tries = 0;
    tries < 50 && !fs.existsSync(paths.electronLogFile);
    tries += 1
  ) {
    await new Promise((resolve) => wait(resolve, 100));
  }
  logger.electron('electron line after the repair');
});
