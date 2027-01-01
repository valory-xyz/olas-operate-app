const { DISK_FULL_ERROR_CODES } = require('../constants');

const START_FAILURE_PREFIX = 'PEARL_START_FAILURE ';
const PART_STOPPED = { code: 'PART_STOPPED' };

/**
 * @typedef {{ code: 'DISK_FULL' | 'PORT_IN_USE' | 'TIMEOUT' | 'NEWER_VERSION' | 'PART_STOPPED' }
 *   | { code: 'FILE_UNREADABLE', file: string }} StartFailure
 */

/** An error that already knows which failure the loading window shows. */
class StartError extends Error {
  /**
   * @param {StartFailure} failure
   * @param {string} message
   * @param {ErrorOptions} [options]
   */
  constructor(failure, message, options) {
    super(message, options);
    this.name = 'StartError';
    this.failure = failure;
  }
}

const parseFailure = (json) => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/**
 * @param {string} line one line of the middleware's stderr
 * @returns {StartFailure | null} null when the line reports no failure
 */
const readStartFailure = (line) => {
  if (!line.startsWith(START_FAILURE_PREFIX)) return null;
  const reported = parseFailure(line.slice(START_FAILURE_PREFIX.length));
  switch (reported?.code) {
    case 'DISK_FULL':
    case 'NEWER_VERSION':
      return { code: reported.code };
    case 'FILE_UNREADABLE':
      return typeof reported.file === 'string' && reported.file
        ? { code: 'FILE_UNREADABLE', file: reported.file }
        : PART_STOPPED;
    default:
      return PART_STOPPED;
  }
};

/**
 * @param {unknown} error
 * @returns {StartFailure}
 */
const toStartFailure = (error) => {
  if (error instanceof StartError) return error.failure;
  if (DISK_FULL_ERROR_CODES.includes(error?.code)) return { code: 'DISK_FULL' };
  return PART_STOPPED;
};

module.exports = { StartError, readStartFailure, toStartFailure };
