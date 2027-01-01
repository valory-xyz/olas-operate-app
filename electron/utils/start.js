const { StartError, toStartFailure } = require('./startFailure');

const START_LIMIT_MS = 5 * 60 * 1000;

/**
 * Pearl's one start. It ends once: loaded, failed or cancelled, and ignores whatever comes later.
 * @param {{
 *   showFailure: (failure: import('./startFailure').StartFailure) => void,
 *   cleanUpSteps: Array<() => unknown>,
 *   logger: { electron: (message: string) => void },
 *   limitMs?: number,
 * }} options `cleanUpSteps` run in order after a failure, each even if an earlier one failed
 */
const createStart = ({
  showFailure,
  cleanUpSteps,
  logger,
  limitMs = START_LIMIT_MS,
}) => {
  /** @type {'idle' | 'running' | 'loaded' | 'failed' | 'cancelled'} */
  let state = 'idle';
  let timer;

  const end = (outcome) => {
    if (state !== 'running') return false;
    state = outcome;
    clearTimeout(timer);
    return true;
  };

  const fail = async (error) => {
    if (!end('failed')) return;
    const failure = toStartFailure(error);
    logger.electron(
      `Pearl could not start (${failure.code}): ${error?.stack ?? error}`,
    );
    for (const step of [() => showFailure(failure), ...cleanUpSteps]) {
      try {
        await step();
      } catch (stepError) {
        logger.electron(`Cleaning up the failed start: ${stepError}`);
      }
    }
  };

  return {
    fail,
    /** @returns {boolean} whether the start was still running */
    markLoaded: () => end('loaded'),
    cancel: () => {
      end('cancelled');
      state = 'cancelled';
    },
    /** Stops `launch` from going on after the start has ended. */
    assertRunning: () => {
      if (state !== 'running') throw new Error(`The start is ${state}`);
    },
    /** @param {() => Promise<void>} launch */
    run: async (launch) => {
      if (state !== 'idle') return;
      state = 'running';
      timer = setTimeout(
        () =>
          fail(
            new StartError(
              { code: 'TIMEOUT' },
              `Pearl did not load within ${limitMs} ms`,
            ),
          ),
        limitMs,
      );
      try {
        await launch();
      } catch (error) {
        await fail(error);
      }
    },
  };
};

module.exports = { createStart };
