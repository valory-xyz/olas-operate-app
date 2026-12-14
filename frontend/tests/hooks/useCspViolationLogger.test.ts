import { renderHook } from '@testing-library/react';

import { useCspViolationLogger } from '../../hooks/useCspViolationLogger';
import { resetLoggedErrors } from '../../utils/logOnce';

const violation = (blockedURI: string) =>
  Object.assign(new Event('securitypolicyviolation'), {
    effectiveDirective: 'img-src',
    blockedURI,
    documentURI: 'http://localhost:3000/',
  });

describe('useCspViolationLogger', () => {
  const logEvent = jest.fn();

  beforeEach(() => {
    resetLoggedErrors();
    logEvent.mockClear();
    Object.assign(window, { electronAPI: { logEvent } });
  });

  afterEach(() => Reflect.deleteProperty(window, 'electronAPI'));

  it('logs violations to electron.log', () => {
    renderHook(() => useCspViolationLogger());

    document.dispatchEvent(violation('https://other.example/a.png'));

    expect(logEvent).toHaveBeenCalledWith(
      '[CSP report-only] img-src would block https://other.example/a.png on http://localhost:3000/',
    );
  });

  it('logs each distinct violation once', () => {
    renderHook(() => useCspViolationLogger());

    document.dispatchEvent(violation('https://other.example/a.png'));
    document.dispatchEvent(violation('https://other.example/a.png?v=2'));
    document.dispatchEvent(violation('https://other.example/b.png'));

    expect(logEvent).toHaveBeenCalledTimes(2);
  });

  it('stops listening on unmount', () => {
    const { unmount } = renderHook(() => useCspViolationLogger());
    unmount();

    document.dispatchEvent(violation('https://other.example/a.png'));

    expect(logEvent).not.toHaveBeenCalled();
  });
});
