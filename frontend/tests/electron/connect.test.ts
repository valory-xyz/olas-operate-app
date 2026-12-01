import type * as ConnectBridge from '../../../electron/utils/connect';

const { toConnectSessionResult, toConnectSettingsResult } = jest.requireActual<
  typeof ConnectBridge
>('../../../electron/utils/connect');

describe('toConnectSessionResult', () => {
  it("maps Connect's POST /session body, values unchecked", () => {
    expect(
      toConnectSessionResult(true, {
        launched: false,
        harness: 'claude_code_cli',
        requested: 'claude_code_cli',
        reason: 'not_installed',
        error: 'Claude Code is not installed',
      }),
    ).toEqual({
      reachable: true,
      ok: true,
      launched: false,
      harness: 'claude_code_cli',
      requested: 'claude_code_cli',
      reason: 'not_installed',
      error: 'Claude Code is not installed',
    });
  });

  it("reads a 4xx's detail as the error, and a non-JSON body as a failed call", () => {
    expect(
      toConnectSessionResult(false, { detail: 'workspace not ready' }),
    ).toMatchObject({
      ok: false,
      launched: false,
      error: 'workspace not ready',
    });
    expect(toConnectSessionResult(true, undefined)).toMatchObject({
      reachable: true,
      ok: false,
      launched: false,
    });
    expect(toConnectSessionResult(false, undefined)).toMatchObject({
      reachable: true,
      ok: false,
      launched: false,
      error: undefined,
    });
  });
});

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
    expect(toConnectSettingsResult(true, { harness: 'codex_cli' })).toEqual({
      reachable: true,
      ok: true,
      harness: 'codex_cli',
      minutesPerRun: undefined,
    });
  });

  it('carries no values from a failed read, JSON or not', () => {
    expect(
      toConnectSettingsResult(false, {
        harness: 'codex_cli',
        minutes_per_run: 5,
      }),
    ).toEqual({ reachable: true, ok: false });
    expect(toConnectSettingsResult(false, undefined)).toEqual({
      reachable: true,
      ok: false,
    });
  });
});
