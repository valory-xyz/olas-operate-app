import type * as StopBackend from '../../../electron/utils/stopBackend';

const { stopBackend } = jest.requireActual<typeof StopBackend>(
  '../../../electron/utils/stopBackend',
);

const BACKEND = 'https://localhost:8765';
const logger = { electron: jest.fn() };

beforeEach(() => logger.electron.mockClear());

describe('stopBackend', () => {
  const run = (
    fetch: jest.Mock,
    overrides: Record<string, unknown> = {},
  ) =>
    stopBackend({
      backendUrl: BACKEND,
      token: 'launch-token',
      fetch,
      readKillSecret: () => 'killsecret',
      logger,
      stringify: JSON.stringify,
      ...overrides,
    });

  it('sends /shutdown with the token, then the kill route', async () => {
    const fetch = jest.fn().mockResolvedValue({ json: async () => ({}) });

    await run(fetch);

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${BACKEND}/shutdown`,
      `${BACKEND}/api`,
      `${BACKEND}/killsecret`,
    ]);
    expect(fetch.mock.calls[0][1]).toEqual({
      headers: { Authorization: 'Bearer launch-token' },
    });
    expect(fetch.mock.calls[2][1]).toBeUndefined();
  });

  it('still tries the kill route when /shutdown fails', async () => {
    const fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('refused'))
      .mockResolvedValue({ json: async () => ({}) });

    await run(fetch);

    expect(fetch).toHaveBeenLastCalledWith(`${BACKEND}/killsecret`);
  });

  it('skips the kill route when the backend is not running', async () => {
    const fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await run(fetch);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Backend not running'),
    );
  });

  it('logs a kill-route failure as such', async () => {
    const fetch = jest.fn().mockResolvedValue({ json: async () => ({}) });
    await run(fetch, {
      readKillSecret: () => {
        throw new Error('ENOENT operate.kill');
      },
      stringify: (e: unknown) => String(e),
    });
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Failed to kill backend: Error: ENOENT'),
    );
  });

  it('sends /shutdown with no Authorization header when given no token', async () => {
    const fetch = jest.fn().mockResolvedValue({ json: async () => ({}) });
    await run(fetch, { token: undefined });
    expect(fetch.mock.calls[0]).toEqual([`${BACKEND}/shutdown`, undefined]);
  });

  it('never logs the token', async () => {
    const fetch = jest.fn().mockRejectedValue(new Error('refused'));
    await run(fetch);
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain(
      'launch-token',
    );
  });
});
