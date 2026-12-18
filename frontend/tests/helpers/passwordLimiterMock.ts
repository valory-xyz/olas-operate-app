import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';
import type { usePasswordLimiter } from '../../hooks/usePasswordLimiter';
import type { PasswordLimiterStatus } from '../../service/Account';

type PasswordLimiterResult = ReturnType<typeof usePasswordLimiter>;

/** `usePasswordLimiter` results for prompt tests; route the hook to `mockUsePasswordLimiter`. */
export const mockUsePasswordLimiter = jest.fn();
export const mockOnPasswordRefused = jest.fn();

// Every field is derived from the state as the hook derives it, so a mock cannot return a result the hook would not.
const limiterWith = (
  state: PasswordLimiterStatus['state'],
  seconds: number,
): PasswordLimiterResult => {
  // The hook shows a wait only while seconds remain, so a slowed state with none is open.
  const message =
    state === 'locked'
      ? PASSWORD_ATTEMPTS_MESSAGE.locked
      : state === 'slowed' && seconds > 0
        ? PASSWORD_ATTEMPTS_MESSAGE.slowed(seconds)
        : null;
  return {
    message,
    isBlocked: message !== null,
    isLocked: state === 'locked',
    onRefused: mockOnPasswordRefused,
  };
};

export const passwordLimiterOpen = () => limiterWith('open', 0);

export const passwordLimiterSlowed = (seconds: number) =>
  limiterWith('slowed', seconds);

export const passwordLimiterLocked = () => limiterWith('locked', 0);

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
