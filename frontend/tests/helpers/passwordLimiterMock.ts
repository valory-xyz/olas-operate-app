import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';
import type { usePasswordLimiter } from '../../hooks/usePasswordLimiter';

type PasswordLimiterResult = ReturnType<typeof usePasswordLimiter>;

/** `usePasswordLimiter` results for prompt tests; route the hook to `mockUsePasswordLimiter`. */
export const mockUsePasswordLimiter = jest.fn();
export const mockOnPasswordRefused = jest.fn();

export const passwordLimiterOpen = () =>
  ({
    message: null,
    isBlocked: false,
    onRefused: mockOnPasswordRefused,
  }) satisfies PasswordLimiterResult;

export const passwordLimiterSlowed = (seconds: number) =>
  ({
    message: PASSWORD_ATTEMPTS_MESSAGE.slowed(seconds),
    isBlocked: true,
    onRefused: mockOnPasswordRefused,
  }) satisfies PasswordLimiterResult;

export const passwordLimiterLocked = () =>
  ({
    message: PASSWORD_ATTEMPTS_MESSAGE.locked,
    isBlocked: true,
    onRefused: mockOnPasswordRefused,
  }) satisfies PasswordLimiterResult;

/** `[case, limiter result, message shown]` for each state that blocks a prompt. */
export const blockedLimiterCases: [
  string,
  () => PasswordLimiterResult,
  string,
][] = [
  [
    'the countdown',
    () => passwordLimiterSlowed(4),
    PASSWORD_ATTEMPTS_MESSAGE.slowed(4),
  ],
  [
    'the restart message',
    passwordLimiterLocked,
    PASSWORD_ATTEMPTS_MESSAGE.locked,
  ],
];
