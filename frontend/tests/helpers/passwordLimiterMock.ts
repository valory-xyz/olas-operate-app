import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';

/** `usePasswordLimiter` results for prompt tests; route the hook to `mockUsePasswordLimiter`. */
export const mockUsePasswordLimiter = jest.fn();
export const mockOnPasswordRefused = jest.fn();

export const passwordLimiterOpen = () => ({
  message: null,
  isBlocked: false,
  onRefused: mockOnPasswordRefused,
});

export const passwordLimiterSlowed = (seconds: number) => ({
  message: PASSWORD_ATTEMPTS_MESSAGE.slowed(seconds),
  isBlocked: true,
  onRefused: mockOnPasswordRefused,
});

export const passwordLimiterLocked = () => ({
  message: PASSWORD_ATTEMPTS_MESSAGE.locked,
  isBlocked: true,
  onRefused: mockOnPasswordRefused,
});
