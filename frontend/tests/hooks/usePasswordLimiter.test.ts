import { renderHook, waitFor } from '@testing-library/react';
import { act } from 'react';

import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';
import {
  useOnPasswordLimiterReset,
  usePasswordLimiter,
} from '../../hooks/usePasswordLimiter';
import { AccountService, PasswordLimiterStatus } from '../../service/Account';
import { PasswordAttemptsError } from '../../utils/error';
import { createQueryClientWrapper } from '../helpers/queryClient';

jest.mock('../../service/Account', () => ({
  AccountService: { getPasswordLimiterStatus: jest.fn() },
}));

const mockLogEvent = jest.fn();
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ logEvent: mockLogEvent }),
}));

const mockGetStatus = AccountService.getPasswordLimiterStatus as jest.Mock;

const OPEN = { state: 'open', retry_after: null } as const;
const LOCKED = { state: 'locked', retry_after: null } as const;

const advanceSeconds = async (seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
  }
};

describe('usePasswordLimiter', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockGetStatus.mockReset();
    mockLogEvent.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is open when the status is open', async () => {
    mockGetStatus.mockResolvedValue(OPEN);

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);
    expect(result.current.isLocked).toBe(false);
  });

  it('prompt opened during a wait shows the remaining seconds', async () => {
    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 3 });

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(3)),
    );
    expect(result.current.isBlocked).toBe(true);
    expect(result.current.isLocked).toBe(false);
  });

  it('counts down from a refusal and re-reads the status when it ends', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(5)),
    );
    expect(result.current.isBlocked).toBe(true);
    expect(result.current.isLocked).toBe(false);

    await advanceSeconds(2);
    expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(3));

    await advanceSeconds(3);
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);
    expect(result.current.isLocked).toBe(false);
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));
  });

  it('keeps counting down when the status read at the end of the wait still reports one', async () => {
    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 1 });
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(1)),
    );

    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 2 });
    await advanceSeconds(1);

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(2)),
    );
  });

  it('a refusal during a status read is not overwritten by it', async () => {
    let resolveStatus: (status: typeof OPEN) => void = () => {};
    mockGetStatus.mockReturnValue(
      new Promise((resolve) => {
        resolveStatus = resolve;
      }),
    );
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await act(async () => {
      resolveStatus(OPEN);
      jest.advanceTimersByTime(100);
    });

    expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(5));
  });

  it('two prompts share one countdown', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const wrapper = createQueryClientWrapper();
    const first = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    await act(async () => {
      await first.result.current.onRefused(
        new PasswordAttemptsError('slowed', 5),
      );
    });
    await advanceSeconds(2);
    expect(first.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(3),
    );

    let resolveReRead: (status: PasswordLimiterStatus) => void = () => {};
    mockGetStatus.mockReturnValue(
      new Promise((resolve) => {
        resolveReRead = resolve;
      }),
    );
    const second = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));
    // Before its own read returns, the second prompt counts from the refusal's time, not its mount.
    expect(second.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(3),
    );

    // Only a countdown shared with the second prompt's re-read moves the first prompt to 4.
    await act(async () => {
      resolveReRead({ state: 'slowed', retry_after: 4 });
    });
    const remaining = PASSWORD_ATTEMPTS_MESSAGE.slowed(4);
    await waitFor(() => expect(second.result.current.message).toBe(remaining));
    expect(first.result.current.message).toBe(remaining);

    await advanceSeconds(1);
    expect(first.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(3),
    );
    expect(second.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(3),
    );
  });

  it.each([0, null])(
    'is open when slowed with a retry_after of %s',
    async (retryAfter) => {
      mockGetStatus.mockResolvedValue({
        state: 'slowed',
        retry_after: retryAfter,
      });
      const { result } = renderHook(() => usePasswordLimiter(), {
        wrapper: createQueryClientWrapper(),
      });
      await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

      await advanceSeconds(3);

      expect(result.current.message).toBeNull();
      expect(result.current.isBlocked).toBe(false);
      expect(result.current.isLocked).toBe(false);
      expect(mockGetStatus).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, 0])(
    're-reads the status for a slowed refusal with a wait of %s',
    async (retryAfter) => {
      mockGetStatus.mockResolvedValue(OPEN);
      const { result } = renderHook(() => usePasswordLimiter(), {
        wrapper: createQueryClientWrapper(),
      });
      await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

      mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 2 });
      await act(async () => {
        await result.current.onRefused(
          new PasswordAttemptsError('slowed', retryAfter),
        );
      });

      await waitFor(() =>
        expect(result.current.message).toBe(
          PASSWORD_ATTEMPTS_MESSAGE.slowed(2),
        ),
      );
      expect(mockGetStatus).toHaveBeenCalledTimes(2);
    },
  );

  it('shows a slowed refusal with no wait when the status re-read fails', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    mockGetStatus.mockRejectedValue(new Error('unreachable'));
    await act(async () => {
      await result.current.onRefused(new PasswordAttemptsError('slowed', null));
    });

    expect(mockGetStatus).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(1)),
    );
    expect(result.current.isBlocked).toBe(true);
    expect(result.current.isLocked).toBe(false);
  });

  it('shows the restart message while locked', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.locked),
    );
    expect(result.current.isBlocked).toBe(true);
    expect(result.current.isLocked).toBe(true);
  });

  it('a locked refusal stays locked with no countdown', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('locked', null));
    });
    await advanceSeconds(10);

    expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.locked);
    expect(result.current.isLocked).toBe(true);
    expect(mockGetStatus).toHaveBeenCalledTimes(1);
  });

  it('re-reads the status when a prompt opens, so a lifted lock no longer blocks', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);
    const wrapper = createQueryClientWrapper();
    const first = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() =>
      expect(first.result.current.message).toBe(
        PASSWORD_ATTEMPTS_MESSAGE.locked,
      ),
    );
    first.unmount();

    mockGetStatus.mockResolvedValue(OPEN);
    const second = renderHook(() => usePasswordLimiter(), { wrapper });

    await waitFor(() => expect(second.result.current.message).toBeNull());
  });

  it('status read failure is logged and does not block the prompt', async () => {
    mockGetStatus.mockRejectedValue(new Error('unreachable'));

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() =>
      expect(mockLogEvent).toHaveBeenCalledWith(
        'Password limiter status read failed: unreachable',
      ),
    );
    expect(mockLogEvent).toHaveBeenCalledTimes(1);
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);
    expect(result.current.isLocked).toBe(false);

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(5)),
    );
  });

  it('a failed status read does not block on a locked status read earlier', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);
    const wrapper = createQueryClientWrapper();
    const first = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() =>
      expect(first.result.current.message).toBe(
        PASSWORD_ATTEMPTS_MESSAGE.locked,
      ),
    );
    first.unmount();

    mockGetStatus.mockRejectedValue(new Error('unreachable'));
    const second = renderHook(() => usePasswordLimiter(), { wrapper });

    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.message).toBeNull());
    expect(second.result.current.isBlocked).toBe(false);
    expect(second.result.current.isLocked).toBe(false);
  });

  it('a failed status read keeps a locked refusal recorded earlier', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const wrapper = createQueryClientWrapper();
    const first = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));
    await act(async () => {
      await first.result.current.onRefused(
        new PasswordAttemptsError('locked', null),
      );
    });
    first.unmount();

    mockGetStatus.mockRejectedValue(new Error('unreachable'));
    const second = renderHook(() => usePasswordLimiter(), { wrapper });

    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(mockLogEvent).toHaveBeenCalledWith(
        'Password limiter status read failed: unreachable',
      ),
    );
    expect(second.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.locked,
    );
    expect(second.result.current.isBlocked).toBe(true);
    expect(second.result.current.isLocked).toBe(true);
  });

  it('a recovery-phrase reset opens a locked limiter', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);
    const { result } = renderHook(
      () => ({
        limiter: usePasswordLimiter(),
        onReset: useOnPasswordLimiterReset(),
      }),
      { wrapper: createQueryClientWrapper() },
    );
    await waitFor(() =>
      expect(result.current.limiter.message).toBe(
        PASSWORD_ATTEMPTS_MESSAGE.locked,
      ),
    );

    act(() => {
      result.current.onReset();
    });

    await waitFor(() => expect(result.current.limiter.message).toBeNull());
    expect(result.current.limiter.isBlocked).toBe(false);
    expect(result.current.limiter.isLocked).toBe(false);
  });
});
