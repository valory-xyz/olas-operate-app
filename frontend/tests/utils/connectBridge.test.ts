import {
  narrowConnectSessionResult,
  narrowConnectSettingsResult,
} from '../../utils/connectBridge';
import { resetLoggedErrors } from '../../utils/logOnce';

beforeEach(() => resetLoggedErrors());

const requestedOf = (requested: unknown) => {
  const result = narrowConnectSessionResult({
    reachable: true,
    status: 'not-launched',
    requested,
  });
  return result.reachable ? result.requested : undefined;
};

describe('narrowConnectSessionResult', () => {
  it('keeps known values and drops ones Pearl has no label for', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        status: 'not-launched',
        harness: 'brand_new_tool',
        requested: 'brand_new_tool',
        reason: 'brand_new_reason',
        error: 'nope',
      }),
    ).toEqual({
      reachable: true,
      status: 'not-launched',
      harness: undefined,
      requested: 'unknown',
      reason: 'unknown',
      error: 'nope',
    });
  });

  it.each(['launched', 'not-launched', 'failed'] as const)(
    'passes the %s status Electron computed through',
    (status) => {
      const result = narrowConnectSessionResult({ reachable: true, status });
      expect(result).toMatchObject({ status });
      expect(result.reachable && result.requested).toBeUndefined();
    },
  );

  it('logs a dropped value once per field and value', () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const result = (harness: string, reason?: string) => ({
      reachable: true as const,
      status: 'not-launched' as const,
      harness,
      reason,
    });

    narrowConnectSessionResult(result('logged_once_tool'));
    narrowConnectSessionResult(result('logged_once_tool'));
    narrowConnectSessionResult(result('another_tool'));
    narrowConnectSessionResult(result('another_tool', 'logged_once_tool'));

    expect(logError.mock.calls).toEqual([
      ["Dropped Connect's harness:", 'logged_once_tool'],
      ["Dropped Connect's harness:", 'another_tool'],
      ['Unknown Connect reason:', 'logged_once_tool'],
    ]);
    logError.mockRestore();
  });

  it.each([
    [undefined, undefined],
    [null, undefined],
    ['codex_cli', 'codex_cli'],
    ['brand_new_tool', 'unknown'],
  ])('reads requested %p as %p', (raw, requested) => {
    expect(requestedOf(raw)).toBe(requested);
  });

  it('logs no drop for a requested tool Pearl has no name for: `unknown` says so', () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(requestedOf('logged_never_tool')).toBe('unknown');
    expect(logError).not.toHaveBeenCalled();
    logError.mockRestore();
  });

  it('keeps a known harness, requested and reason', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        status: 'not-launched',
        harness: 'codex_cli',
        requested: 'ocb_cli',
        reason: 'install_failed',
      }),
    ).toMatchObject({
      harness: 'codex_cli',
      requested: 'ocb_cli',
      reason: 'install_failed',
    });
  });

  // Every value of Connect's LaunchReason.
  it.each([
    'not_installed',
    'none_opened',
    'install_failed',
    'install_pending',
    'launch_failed',
    'not_opened',
  ])("keeps Connect's %s reason without logging a drop", (reason) => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      narrowConnectSessionResult({
        reachable: true,
        status: 'not-launched',
        reason,
      }),
    ).toMatchObject({ reason });
    expect(logError).not.toHaveBeenCalled();
    logError.mockRestore();
  });

  it('drops an error that is not text, which the alert would fail to render', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        status: 'failed',
        error: { code: 1 },
      }),
    ).toMatchObject({ error: undefined });
  });

  it('reads a null harness or reason as absent, logging nothing', () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(
      narrowConnectSessionResult({
        reachable: true,
        status: 'not-launched',
        harness: null,
        reason: null,
      }),
    ).toMatchObject({ harness: undefined, reason: undefined });
    expect(logError).not.toHaveBeenCalled();
    logError.mockRestore();
  });

  it('leaves an unreachable result as it is', () => {
    expect(narrowConnectSessionResult({ reachable: false })).toEqual({
      reachable: false,
    });
  });
});

describe('narrowConnectSettingsResult', () => {
  it.each([
    [15, 15],
    [0, 0],
    [1.5, undefined],
    [-1, undefined],
    ['15', undefined],
  ])('reads minutes per run %p as %p', (minutes, expected) => {
    expect(
      narrowConnectSettingsResult({
        reachable: true,
        ok: true,
        harness: 'ocb_cli',
        minutesPerRun: minutes,
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      harness: 'ocb_cli',
      minutesPerRun: expected,
    });
  });

  it('drops an unknown harness', () => {
    expect(
      narrowConnectSettingsResult({
        reachable: true,
        ok: true,
        harness: 'brand_new_tool',
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      harness: undefined,
      minutesPerRun: undefined,
    });
  });

  it('passes a failed or unreachable read through without values', () => {
    expect(narrowConnectSettingsResult({ reachable: true, ok: false })).toEqual(
      { reachable: true, ok: false },
    );
    expect(narrowConnectSettingsResult({ reachable: false })).toEqual({
      reachable: false,
    });
  });
});
