import {
  narrowConnectSessionResult,
  narrowConnectSettingsResult,
} from '../../utils/connectBridge';

describe('narrowConnectSessionResult', () => {
  it('keeps a known harness and drops one Pearl has no label for', () => {
    expect(
      narrowConnectSessionResult({
        reachable: true,
        ok: true,
        launched: true,
        harness: 'brand_new_tool' as never,
        requested: 'codex_cli',
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      launched: true,
      harness: undefined,
      requested: 'codex_cli',
    });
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
    const result = narrowConnectSettingsResult({
      reachable: true,
      ok: true,
      harness: 'ocb_cli',
      minutesPerRun: minutes as number,
    });
    expect(result.reachable && result.minutesPerRun).toBe(expected);
  });

  it('drops an unknown harness', () => {
    const result = narrowConnectSettingsResult({
      reachable: true,
      ok: true,
      harness: 'brand_new_tool' as never,
    });
    expect(result.reachable && result.harness).toBeUndefined();
  });
});
