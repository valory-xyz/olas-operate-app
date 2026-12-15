import { renderHook } from '@testing-library/react';

import { useCspViolationLogger } from '../../hooks/useCspViolationLogger';
import { EARLY_CSP_VIOLATIONS_KEY } from '../../utils/contentSecurityPolicy';
import { resetLoggedKeys } from '../../utils/logOnce';

const violation = (blockedURI: string) =>
  Object.assign(new Event('securitypolicyviolation'), {
    effectiveDirective: 'img-src',
    blockedURI,
    documentURI: 'http://localhost:3000/',
  });

describe('useCspViolationLogger', () => {
  const logEvent = jest.fn();

  beforeEach(() => {
    resetLoggedKeys();
    logEvent.mockClear();
    Object.assign(window, { electronAPI: { logEvent } });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'electronAPI');
    Reflect.deleteProperty(window, EARLY_CSP_VIOLATIONS_KEY);
  });

  it('logs violations raised before it mounted, then stops the early collector', () => {
    // What _document's first script holds for a violation before the app mounts.
    Object.assign(window, {
      [EARLY_CSP_VIOLATIONS_KEY]: [
        {
          effectiveDirective: 'img-src',
          blockedURI: 'https://other.example/early.js',
          documentURI: 'http://localhost:3000/',
        },
      ],
    });

    renderHook(() => useCspViolationLogger());

    expect(logEvent).toHaveBeenCalledWith(
      '[CSP report-only] img-src would block https://other.example/early.js on http://localhost:3000/',
    );
    expect(
      (window as unknown as Record<string, unknown>)[EARLY_CSP_VIOLATIONS_KEY],
    ).toBeUndefined();

    document.dispatchEvent(violation('https://other.example/late.png'));
    expect(logEvent).toHaveBeenCalledTimes(2);
  });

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
