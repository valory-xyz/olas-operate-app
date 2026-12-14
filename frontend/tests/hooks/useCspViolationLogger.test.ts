import { renderHook } from '@testing-library/react';

import { useCspViolationLogger } from '../../hooks/useCspViolationLogger';

const violation = (blockedURI: string) =>
  Object.assign(new Event('securitypolicyviolation'), {
    effectiveDirective: 'img-src',
    blockedURI,
    documentURI: 'http://localhost:3000/',
  });

describe('useCspViolationLogger', () => {
  it("logs violations to Pearl's logs", () => {
    const logEvent = jest.fn();
    renderHook(() => useCspViolationLogger(logEvent));

    document.dispatchEvent(violation('https://other.example/a.png'));

    expect(logEvent).toHaveBeenCalledWith(
      '[CSP report-only] img-src would block https://other.example/a.png on http://localhost:3000/',
    );
  });

  it('logs each distinct violation once', () => {
    const logEvent = jest.fn();
    renderHook(() => useCspViolationLogger(logEvent));

    document.dispatchEvent(violation('https://other.example/a.png'));
    document.dispatchEvent(violation('https://other.example/a.png?v=2'));
    document.dispatchEvent(violation('https://other.example/b.png'));

    expect(logEvent).toHaveBeenCalledTimes(2);
  });

  it('stops listening on unmount', () => {
    const logEvent = jest.fn();
    const { unmount } = renderHook(() => useCspViolationLogger(logEvent));
    unmount();

    document.dispatchEvent(violation('https://other.example/a.png'));

    expect(logEvent).not.toHaveBeenCalled();
  });

  it('does nothing outside Electron', () => {
    expect(() =>
      renderHook(() => useCspViolationLogger(undefined)),
    ).not.toThrow();
  });
});
