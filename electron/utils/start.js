const { StartError, toStartFailure } = require('./startFailure');

/** Ends a launch that is still going after its start has ended. */
class StartOverError extends Error {}

/** An error's stack leaves out its cause. */
const describeError = (error) => {
  const text = `${error?.stack ?? error}`;
  return error?.cause
    ? `${text}\nCaused by: ${describeError(error.cause)}`
    : text;
};

const START_LIMIT_MS = 5 * 60 * 1000;

/**
 * Pearl's one start. It ends once: loaded, failed or cancelled.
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
  /**
   * @type {{ name: 'idle' | 'running' | 'loaded' | 'cancelled' }
   *   | { name: 'failed', failure: import('./startFailure').StartFailure }}
   */
  let state = { name: 'idle' };
  let timer;

  const end = (outcome) => {
    if (state.name !== 'running') return false;
    state = outcome;
    clearTimeout(timer);
    return true;
  };

  const fail = async (error) => {
    const failure = toStartFailure(error);
    if (!end({ name: 'failed', failure })) {
      if (state.name === 'failed' && !(error instanceof StartOverError)) {
        logger.electron(`After the failed start: ${describeError(error)}`);
      }
      return;
    }
    logger.electron(
      `Pearl could not start (${failure.code}): ${describeError(error)}`,
    );
    const steps = [
      ['showFailure', () => showFailure(failure)],
      ...Object.entries(cleanUpSteps),
    ];
    for (const [name, step] of steps) {
      try {
        await step();
      } catch (stepError) {
        logger.electron(
          `After the failed start, ${name} failed: ${describeError(stepError)}`,
        );
      }
    }
  };

  return {
    fail,
    /** @returns {boolean} whether the start was still running */
    markLoaded: () => end({ name: 'loaded' }),
    cancel: () => {
      end({ name: 'cancelled' });
      state = { name: 'cancelled' };
    },
    /** Stops `launch` from going on after the start has ended. */
    assertRunning: () => {
      if (state.name !== 'running') {
        throw new StartOverError(`The start is ${state.name}`);
      }
    },
    /**
     * Called again after a failure, as when its window is reloaded, it shows the failure again.
     * @param {() => Promise<void>} launch
     */
    run: async (launch) => {
      if (state.name === 'failed') showFailure(state.failure);
      if (state.name !== 'idle') return;
      state = { name: 'running' };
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
