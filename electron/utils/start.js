const { StartError, toStartFailure } = require('./startFailure');

/** Ends a launch that is still going after its start has ended. */
class StartOverError extends Error {}

const START_LIMIT_MS = 5 * 60 * 1000;

/**
 * Pearl's one start. It ends once: loaded, failed or cancelled, and ignores whatever comes later.
 * @param {{
 *   showFailure: (failure: import('./startFailure').StartFailure) => void,
 *   cleanUpSteps: Record<string, () => unknown>,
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
  /** @type {import('./startFailure').StartFailure | undefined} */
  let failure;

  const end = (outcome) => {
    if (state !== 'running') return false;
    state = outcome;
    clearTimeout(timer);
    return true;
  };

  const fail = async (error) => {
    if (!end('failed')) {
      if (state === 'failed' && !(error instanceof StartOverError)) {
        logger.electron(`After the failed start: ${error?.stack ?? error}`);
      }
      return;
    }
    failure = toStartFailure(error);
    logger.electron(
      `Pearl could not start (${failure.code}): ${error?.stack ?? error}`,
    );
    const steps = { showFailure: () => showFailure(failure), ...cleanUpSteps };
    for (const [name, step] of Object.entries(steps)) {
      try {
        await step();
      } catch (stepError) {
        logger.electron(
          `After the failed start, ${name} failed: ${stepError?.stack ?? stepError}`,
        );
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
      if (state !== 'running') {
        throw new StartOverError(`The start is ${state}`);
      }
    },
    /**
     * Called again after a failure, as when its window is reloaded, it shows the failure again.
     * @param {() => Promise<void>} launch
     */
    run: async (launch) => {
      if (state === 'failed') showFailure(failure);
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
