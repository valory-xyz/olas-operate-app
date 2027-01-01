// electron-log only starts inside Electron, and this is about winston.
require.cache[require.resolve('electron-log')] = {
  exports: {
    transports: { file: {}, console: {} },
    initialize: () => {},
  },
};
const { logger } = require('../../../../electron/logger');

const LINES = Number(process.argv[2]);

/** Past winston's buffer, so that one stalled log file would hold back the others. */
const writeLines = async () => {
  for (let line = 1; line <= LINES; line += 1) {
    logger.electron(`electron line ${line}`);
    logger.cli(`cli line ${line}`);
    if (line % 50 === 0) await new Promise((resolve) => setImmediate(resolve));
  }
};

writeLines();
