import { PASSWORD_ATTEMPTS_MESSAGE } from '../../constants/errors';

/**
 * Shared `usePasswordLimiter` results for prompt component tests. Route the
 * hook to `mockUsePasswordLimiter` in the suite's `jest.mock`, e.g.
 *
 *   usePasswordLimiter: () => mockUsePasswordLimiter(),
 */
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
