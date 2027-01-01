import { renderHook } from '@testing-library/react';

import { useLogQueryError } from '../../hooks/useLogQueryError';

describe('useLogQueryError', () => {
  const logEvent = jest.fn();
  beforeEach(() => {
    (window as unknown as Record<string, unknown>).electronAPI = { logEvent };
  });
  afterEach(() => {
    logEvent.mockClear();
    delete (window as unknown as Record<string, unknown>).electronAPI;
  });

  it('logs an error once, and a new one again', () => {
    const { rerender } = renderHook(
      ({ error }) => useLogQueryError('Services', error),
      { initialProps: { error: null as Error | null } },
    );
    expect(logEvent).not.toHaveBeenCalled();

    const error = new Error('HTTP 500');
    rerender({ error });
    rerender({ error });
    expect(logEvent.mock.calls).toEqual([['Services: Error: HTTP 500']]);

    rerender({ error: new Error('HTTP 502') });
    expect(logEvent.mock.calls).toEqual([
      ['Services: Error: HTTP 500'],
      ['Services: Error: HTTP 502'],
    ]);
  });
});
