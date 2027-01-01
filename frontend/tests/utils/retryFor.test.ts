import { retryFor } from '../../utils/retryFor';

describe('retryFor', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = (attempt: jest.Mock) => {
    const controller = new AbortController();
    const settled = jest.fn();
    const onFailedTry = jest.fn();
    retryFor(attempt, { signal: controller.signal, onFailedTry }).then(
      (value) => settled('resolved', value),
      (error: Error) => settled('rejected', error.message),
    );
    return { controller, settled, onFailedTry };
  };

  it('resolves with the first try that works, and stops', async () => {
    const attempt = jest
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue('up');
    const { settled, onFailedTry } = setup(attempt);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(settled.mock.calls).toEqual([['resolved', 'up']]);
    expect(onFailedTry).toHaveBeenCalledTimes(1);
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('down'))],
    ['hangs', () => new Promise(() => {})],
  ])('gives up after 30 seconds when every try %s', async (_, attempt) => {
    const { settled } = setup(jest.fn(attempt));
    await jest.advanceTimersByTimeAsync(29_999);
    expect(settled).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(settled.mock.calls).toEqual([
      ['rejected', 'No success within 30000 ms'],
    ]);
  });

  it('does not start again when a try that hung fails after the limit', async () => {
    let failLate = () => {};
    const attempt = jest.fn(
      () =>
        new Promise((_, reject) => {
          failLate = () => reject(new Error('late'));
        }),
    );
    const { settled, onFailedTry } = setup(attempt);
    await jest.advanceTimersByTimeAsync(30_000);
    failLate();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(onFailedTry).not.toHaveBeenCalled();
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('stops trying and never settles once aborted', async () => {
    const attempt = jest.fn().mockRejectedValue(new Error('down'));
    const { controller, settled } = setup(attempt);
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(settled).not.toHaveBeenCalled();
  });
});
