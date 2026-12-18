import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';
import type { usePasswordLimiter } from '../../hooks/usePasswordLimiter';

type PasswordLimiterResult = ReturnType<typeof usePasswordLimiter>;

/** `usePasswordLimiter` results for prompt tests; route the hook to `mockUsePasswordLimiter`. */
export const mockUsePasswordLimiter = jest.fn();
export const mockOnPasswordRefused = jest.fn();

// `isBlocked` is derived as the hook derives it, so a mock cannot pair a message with an open limiter.
const limiterWith = (
  message: string | null,
  isLocked = false,
): PasswordLimiterResult => ({
  message,
  isBlocked: message !== null,
  isLocked,
  onRefused: mockOnPasswordRefused,
});

export const passwordLimiterOpen = () => limiterWith(null);

export const passwordLimiterSlowed = (seconds: number) =>
  limiterWith(PASSWORD_ATTEMPTS_MESSAGE.slowed(seconds));

export const passwordLimiterLocked = () =>
  limiterWith(PASSWORD_ATTEMPTS_MESSAGE.locked, true);

export const blockedLimiterCases: [
  name: string,
  limiter: () => PasswordLimiterResult,
  message: string,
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
