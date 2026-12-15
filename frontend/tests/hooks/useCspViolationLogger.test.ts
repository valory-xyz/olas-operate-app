import { renderHook } from '@testing-library/react';

import { useCspViolationLogger } from '../../hooks/useCspViolationLogger';
import {
  EARLY_CSP_VIOLATION_COLLECTOR,
  EARLY_CSP_VIOLATIONS_KEY,
} from '../../utils/contentSecurityPolicy';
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
    // _document's first script, run as the page would run it; its listener is
    // captured so it can be removed afterwards.
    const addListener = jest.spyOn(document, 'addEventListener');
    new Function(EARLY_CSP_VIOLATION_COLLECTOR)();
    const [, collectorListener] = addListener.mock.calls[0];
    addListener.mockRestore();
    const onError = jest.fn();
    window.addEventListener('error', onError);

    try {
      document.dispatchEvent(violation('https://other.example/early.js'));
      renderHook(() => useCspViolationLogger());

      expect(logEvent).toHaveBeenCalledWith(
        '[CSP report-only] img-src would block https://other.example/early.js on http://localhost:3000/',
      );

      document.dispatchEvent(violation('https://other.example/late.png'));
      expect(onError).not.toHaveBeenCalled();
      expect(
        (window as unknown as Record<string, unknown>)[
          EARLY_CSP_VIOLATIONS_KEY
        ],
      ).toBeUndefined();
      expect(logEvent).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('error', onError);
      document.removeEventListener(
        'securitypolicyviolation',
        collectorListener as EventListener,
      );
    }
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
