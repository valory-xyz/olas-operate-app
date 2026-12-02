import { logErrorOnce, resetLoggedErrors } from '../../utils/logOnce';

describe('logErrorOnce', () => {
  const logEvent = jest.fn();
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    resetLoggedErrors();
    logEvent.mockClear();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    Object.assign(window, { electronAPI: { logEvent } });
  });

  afterEach(() => {
    consoleError.mockRestore();
    Reflect.deleteProperty(window, 'electronAPI');
  });

  it('writes a line to electron.log as well as the console, once per key', () => {
    logErrorOnce('k', "Dropped Connect's harness:", 'new_tool', { a: 1 });
    logErrorOnce('k', 'again');

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith(
      `Dropped Connect's harness: new_tool {"a":1}`,
    );
  });

  it('still logs to the console outside Electron', () => {
    Reflect.deleteProperty(window, 'electronAPI');

    logErrorOnce('k', 'no bridge');

    expect(consoleError).toHaveBeenCalledWith('no bridge');
  });
});
