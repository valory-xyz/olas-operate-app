import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { act, createElement, PropsWithChildren } from 'react';

import { REACT_QUERY_KEYS } from '../../constants/reactQueryKeys';
import { useValidatePassword } from '../../hooks/useValidatePassword';
import { AccountService, LoginRejectedError } from '../../service/Account';
import { PasswordAttemptsError } from '../../utils/error';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../service/Account', () => ({
  ...jest.requireActual('../../service/Account'),
  AccountService: {
    loginAccount: jest.fn(),
  },
}));

const mockLogEvent = jest.fn();
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ logEvent: mockLogEvent }),
}));

const mockLoginAccount = AccountService.loginAccount as jest.Mock;

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  // eslint-disable-next-line react/display-name
  return ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
};

describe('useValidatePassword', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns true when loginAccount succeeds', async () => {
    mockLoginAccount.mockResolvedValue({ message: 'Login successful' });

    const { result } = renderHook(() => useValidatePassword(), {
      wrapper: createWrapper(),
    });

    let validationResult: boolean | undefined;
    await act(async () => {
      validationResult = await result.current.validatePassword('correctpass');
    });
    expect(validationResult).toBe(true);
    expect(mockLoginAccount).toHaveBeenCalledWith('correctpass');
  });

  it('returns false when loginAccount throws', async () => {
    mockLoginAccount.mockRejectedValue(new Error('Invalid password'));
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { result } = renderHook(() => useValidatePassword(), {
      wrapper: createWrapper(),
    });

    let validationResult: boolean | undefined;
    await act(async () => {
      validationResult = await result.current.validatePassword('wrongpass');
    });

    expect(validationResult).toBe(false);
    expect(mockLoginAccount).toHaveBeenCalledWith('wrongpass');
    consoleErrorSpy.mockRestore();
  });

  it('returns false for non-Error rejections', async () => {
    mockLoginAccount.mockRejectedValue('string error');
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { result } = renderHook(() => useValidatePassword(), {
      wrapper: createWrapper(),
    });

    let validationResult: boolean | undefined;
    await act(async () => {
      validationResult = await result.current.validatePassword('pass');
    });

    expect(validationResult).toBe(false);
    consoleErrorSpy.mockRestore();
  });

  it('calls loginAccount with the exact password provided', async () => {
    mockLoginAccount.mockResolvedValue({ message: 'ok' });

    const { result } = renderHook(() => useValidatePassword(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.validatePassword('p@$$w0rd!Special');
    });

    expect(mockLoginAccount).toHaveBeenCalledWith('p@$$w0rd!Special');
  });

  describe('checkPassword', () => {
    it.each([
      ['a valid password', () => Promise.resolve({}), 'valid'],
      [
        'a refused password',
        () => Promise.reject(new LoginRejectedError('Password is not valid')),
        'invalid',
      ],
      [
        'a failed request',
        () => Promise.reject(new Error('Failed to fetch')),
        'failed',
      ],
    ])('reports %s as %s', async (_case, login, expected) => {
      mockLoginAccount.mockImplementation(login);
      const { result } = renderHook(() => useValidatePassword(), {
        wrapper: createWrapper(),
      });

      let check: string | undefined;
      await act(async () => {
        check = await result.current.checkPassword('pass');
      });

      expect(check).toBe(expected);
      expect(result.current.lastCheck).toBe(expected);
    });

    it('clears the last check while the next one runs', async () => {
      const { result } = renderHook(() => useValidatePassword(), {
        wrapper: createWrapper(),
      });
      mockLoginAccount.mockRejectedValueOnce(new LoginRejectedError('nope'));
      await act(async () => {
        await result.current.checkPassword('wrong');
      });
      expect(result.current.lastCheck).toBe('invalid');

      let finishLogin: () => void = () => undefined;
      mockLoginAccount.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishLogin = resolve;
        }),
      );
      let pendingCheck: Promise<unknown> = Promise.resolve();
      act(() => {
        pendingCheck = result.current.checkPassword('right');
      });
      expect(result.current.lastCheck).toBeNull();

      await act(async () => {
        finishLogin();
        await pendingCheck;
      });
      expect(result.current.lastCheck).toBe('valid');
    });

    it('logs a failed request, and nothing for a refused password', async () => {
      const { result } = renderHook(() => useValidatePassword(), {
        wrapper: createWrapper(),
      });

      mockLoginAccount.mockRejectedValueOnce(new LoginRejectedError('nope'));
      await act(async () => {
        await result.current.checkPassword('pass');
      });
      expect(mockLogEvent).not.toHaveBeenCalled();

      mockLoginAccount.mockRejectedValueOnce(new Error('Failed to fetch'));
      await act(async () => {
        await result.current.checkPassword('pass');
      });
      expect(mockLogEvent).toHaveBeenCalledWith(
        'Password check failed: Failed to fetch',
      );
    });

    it('reports a too-many-attempts refusal as refused and records it for every prompt', async () => {
      mockLoginAccount.mockRejectedValue(
        new PasswordAttemptsError('slowed', 5),
      );
      const queryClient = new QueryClient({
        defaultOptions: { mutations: { retry: false } },
      });
      const { result } = renderHook(() => useValidatePassword(), {
        wrapper: ({ children }: PropsWithChildren) =>
          createElement(QueryClientProvider, { client: queryClient }, children),
      });

      let check: string | undefined;
      await act(async () => {
        check = await result.current.checkPassword('pass');
      });

      expect(check).toBe('refused');
      expect(result.current.lastCheck).toBe('refused');
      expect(mockLogEvent).not.toHaveBeenCalled();
      expect(
        queryClient.getQueryData(REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY),
      ).toEqual({ state: 'slowed', retry_after: 5 });
    });
  });
});
