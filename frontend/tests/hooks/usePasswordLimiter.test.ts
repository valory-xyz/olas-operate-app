import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { act, createElement, PropsWithChildren } from 'react';

import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';
import { usePasswordLimiter } from '../../hooks/usePasswordLimiter';
import { AccountService } from '../../service/Account';
import { PasswordAttemptsError } from '../../utils/error';
import { createTestQueryClient } from '../helpers/queryClient';

jest.mock('../../service/Account', () => ({
  AccountService: { getPasswordLimiterStatus: jest.fn() },
}));

const mockGetStatus = AccountService.getPasswordLimiterStatus as jest.Mock;

const OPEN = { state: 'open', retry_after: null } as const;
const LOCKED = { state: 'locked', retry_after: null } as const;

const makeWrapper = () => {
  const queryClient = createTestQueryClient();
  const Wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return Wrapper;
};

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
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is open when the status is open', async () => {
    mockGetStatus.mockResolvedValue(OPEN);

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);
  });

  it('prompt opened during a wait shows the remaining seconds', async () => {
    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 3 });

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(3)),
    );
    expect(result.current.isBlocked).toBe(true);
  });

  it('counts down from a refusal and re-reads the status when it ends', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(5)),
    );
    expect(result.current.isBlocked).toBe(true);

    await advanceSeconds(2);
    expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(3));

    await advanceSeconds(3);
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));
  });

  it('keeps counting down when the status read at the end of the wait still reports one', async () => {
    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 1 });
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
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
      wrapper: makeWrapper(),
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
    const wrapper = makeWrapper();
    const first = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    act(() => {
      first.result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await advanceSeconds(2);

    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 3 });
    const second = renderHook(() => usePasswordLimiter(), { wrapper });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));

    const remaining = PASSWORD_ATTEMPTS_MESSAGE.slowed(3);
    await waitFor(() => expect(second.result.current.message).toBe(remaining));
    expect(first.result.current.message).toBe(remaining);

    await advanceSeconds(1);
    expect(first.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(2),
    );
    expect(second.result.current.message).toBe(
      PASSWORD_ATTEMPTS_MESSAGE.slowed(2),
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
        wrapper: makeWrapper(),
      });
      await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

      await advanceSeconds(3);

      expect(result.current.message).toBeNull();
      expect(result.current.isBlocked).toBe(false);
      expect(mockGetStatus).toHaveBeenCalledTimes(1);
    },
  );

  it('re-reads the status for a slowed refusal with no wait', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    mockGetStatus.mockResolvedValue({ state: 'slowed', retry_after: 2 });
    await act(async () => {
      await result.current.onRefused(new PasswordAttemptsError('slowed', null));
    });

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(2)),
    );
    expect(mockGetStatus).toHaveBeenCalledTimes(2);
  });

  it('shows the restart message while locked', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.locked),
    );
    expect(result.current.isBlocked).toBe(true);
  });

  it('a locked refusal stays locked with no countdown', async () => {
    mockGetStatus.mockResolvedValue(OPEN);
    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('locked', null));
    });
    await advanceSeconds(10);

    expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.locked);
    expect(mockGetStatus).toHaveBeenCalledTimes(1);
  });

  it('re-reads the status when a prompt opens, so a lifted lock no longer blocks', async () => {
    mockGetStatus.mockResolvedValue(LOCKED);
    const wrapper = makeWrapper();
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

  it('status read failure does not block the prompt', async () => {
    mockGetStatus.mockRejectedValue(new Error('unreachable'));

    const { result } = renderHook(() => usePasswordLimiter(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));
    expect(result.current.message).toBeNull();
    expect(result.current.isBlocked).toBe(false);

    act(() => {
      result.current.onRefused(new PasswordAttemptsError('slowed', 5));
    });
    await waitFor(() =>
      expect(result.current.message).toBe(PASSWORD_ATTEMPTS_MESSAGE.slowed(5)),
    );
  });
});
