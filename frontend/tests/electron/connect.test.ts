import type * as ConnectBridge from '../../../electron/utils/connect';

const { callConnect, toConnectSessionResult, toConnectSettingsResult } =
  jest.requireActual<typeof ConnectBridge>('../../../electron/utils/connect');

const jsonResponse = (ok: boolean, status: number, body: unknown) =>
  ({
    ok,
    status,
    json: () =>
      body === undefined
        ? Promise.reject(new SyntaxError('Unexpected token'))
        : Promise.resolve(body),
  }) as Response;

const call = (fetchImpl: typeof fetch, init: RequestInit = {}) => {
  const log = jest.fn();
  const result = callConnect({
    url: 'http://127.0.0.1:8716',
    path: '/settings',
    init,
    toResult: toConnectSettingsResult,
    log,
    fetchImpl,
  });
  return { result, log };
};

describe('callConnect', () => {
  it('maps an answer and logs nothing for a 2xx JSON body', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse(true, 200, { harness: 'codex_cli' }));
    const { result, log } = call(fetchImpl);

    expect(await result).toEqual({
      reachable: true,
      ok: true,
      harness: 'codex_cli',
      minutesPerRun: undefined,
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:8716/settings',
      {},
    );
    expect(log).not.toHaveBeenCalled();
  });

  it('logs a non-2xx answer and a body that is not JSON', async () => {
    const { result, log } = call(
      jest.fn().mockResolvedValue(jsonResponse(false, 503, undefined)),
    );

    expect(await result).toEqual({ reachable: true, ok: false });
    expect(log).toHaveBeenCalledWith('[connect] /settings answered 503');
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('[connect] /settings body is not JSON'),
    );
  });

  it('reads a rejected fetch as unreachable', async () => {
    const { result, log } = call(
      jest.fn().mockRejectedValue(new TypeError('fetch failed')),
    );

    expect(await result).toEqual({ reachable: false });
    expect(log).toHaveBeenCalledWith(
      '[connect] /settings unreachable: TypeError: fetch failed',
    );
  });

  it('reads a call that never answers as unreachable once its signal times out', async () => {
    const neverAnswers = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        ),
      );
    // jsdom has no AbortSignal.timeout; abort the way its timer would.
    const controller = new AbortController();
    const { result } = call(neverAnswers as typeof fetch, {
      signal: controller.signal,
    });
    controller.abort(new Error('The operation was aborted due to timeout'));

    expect(await result).toEqual({ reachable: false });
  });
});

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
