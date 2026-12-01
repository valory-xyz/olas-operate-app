import {
  narrowConnectSessionResult,
  narrowConnectSettingsResult,
} from '../../utils/connectBridge';

describe('narrowConnectSessionResult', () => {
  it('keeps known values and drops ones Pearl has no label for', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        ok: true,
        launched: false,
        harness: 'brand_new_tool',
        requested: 'brand_new_tool',
        reason: 'brand_new_reason',
        error: 'nope',
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      launched: false,
      harness: undefined,
      requested: undefined,
      reason: undefined,
      error: 'nope',
    });
  });

  it('keeps a known harness, requested and reason', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        ok: true,
        launched: false,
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

  it('drops an error that is not text, which the alert would fail to render', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        ok: false,
        launched: false,
        error: { code: 1 },
      }),
    ).toMatchObject({ error: undefined });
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
