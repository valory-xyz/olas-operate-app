import { act, renderHook } from '@testing-library/react';

import {
  AutoRunHoldProvider,
  useAutoRunHold,
} from '../../context/AutoRunHoldProvider';

const renderHold = () =>
  renderHook(() => useAutoRunHold(), { wrapper: AutoRunHoldProvider });

describe('AutoRunHoldProvider', () => {
  it('holds at once and lets go on release', async () => {
    const { result } = renderHold();
    const held = result.current.hold();
    expect(result.current.isHeld()).toBe(true);
    (await held)();
    expect(result.current.isHeld()).toBe(false);
  });

  it('stays held until every hold is released, each counted once', async () => {
    const { result } = renderHold();
    const releaseFirst = await result.current.hold();
    const releaseSecond = await result.current.hold();
    releaseFirst();
    releaseFirst();
    expect(result.current.isHeld()).toBe(true);
    releaseSecond();
    expect(result.current.isHeld()).toBe(false);
  });

  it.each(['resolves', 'rejects'])(
    'waits for a running attempt that %s',
    async (ending) => {
      const { result } = renderHold();
      let end: () => void = () => {};
      const attempt = result.current.trackAttempt(
        () =>
          new Promise<void>((resolve, reject) => {
            end = ending === 'resolves' ? resolve : () => reject(new Error());
          }),
      );
      attempt.catch(() => {});
      const onHeld = jest.fn();
      result.current.hold().then(onHeld);
      await act(async () => {});
      expect(onHeld).not.toHaveBeenCalled();

      await act(async () => end());
      expect(onHeld).toHaveBeenCalledTimes(1);
    },
  );

  it('is not held after a reload', async () => {
    const { result, unmount } = renderHold();
    await result.current.hold();
    unmount();
    expect(renderHold().result.current.isHeld()).toBe(false);
  });
});
