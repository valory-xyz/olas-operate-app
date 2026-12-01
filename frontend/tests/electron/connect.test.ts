// The Electron main process maps Connect's answer before the renderer sees it.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { toConnectSettingsResult } = require('../../../electron/utils/connect');

describe('toConnectSettingsResult', () => {
  it("maps Connect's GET /settings body to the renderer's shape", () => {
    expect(
      toConnectSettingsResult(true, {
        password_protected: false,
        harness: 'claude_code_desktop',
        harnesses: ['claude_code_desktop', 'codex_cli'],
        minutes_per_run: 15,
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      harness: 'claude_code_desktop',
      minutesPerRun: 15,
    });
  });

  it('leaves minutes per run undefined for a Connect that does not report it', () => {
    expect(
      toConnectSettingsResult(true, { harness: 'codex_cli' }).minutesPerRun,
    ).toBeUndefined();
  });

  it('keeps a failed answer that was not JSON as reachable but empty', () => {
    expect(toConnectSettingsResult(false, undefined)).toEqual({
      reachable: true,
      ok: false,
      harness: undefined,
      minutesPerRun: undefined,
    });
  });
});
