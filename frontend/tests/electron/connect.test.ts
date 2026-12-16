import type * as ConnectBridge from '../../../electron/utils/connect';

// `electron/` resolves `dotenv` from the root install, which CI's frontend-only install lacks.
jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const {
  callConnect,
  getConnectSettings,
  startConnectSession,
  toConnectSessionResult,
  toConnectSettingsResult,
} = jest.requireActual<typeof ConnectBridge>('../../../electron/utils/connect');

const SESSION_ID = 'connect-9c51238f-cff2-491c-86cc-0c337be89142';

const jsonResponse = (ok: boolean, status: number, body: unknown) =>
  ({
    ok,
    status,
    json: () =>
      body === undefined
        ? Promise.reject(new SyntaxError('Unexpected token'))
        : Promise.resolve(body),
  }) as Response;

/** A fetch that only rejects, on abort, as fetch does when Connect stalls. */
const neverAnswers = jest.fn(
  (_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) =>
      init?.signal?.addEventListener('abort', () =>
        reject(new Error('The operation was aborted')),
      ),
    ),
);

describe('toConnectSessionResult', () => {
  it("maps Connect's POST /session body, values unchecked", () => {
    const body = {
      launched: false,
      harness: 'claude_code_cli',
      requested: 'claude_code_cli',
      reason: 'not_installed',
      error: 'Claude Code is not installed',
    };
    const { launched: _launched, ...values } = body;
    expect(toConnectSessionResult(true, body)).toEqual({
      reachable: true,
      status: 'not-launched',
      ...values,
    });
  });

  it.each([
    [true, 'launched'],
    [false, 'not-launched'],
  ])('reads a 2xx answer with launched %s as %s', (launched, status) => {
    expect(toConnectSessionResult(true, { launched })).toMatchObject({
      status,
    });
  });

  it.each([
    [
      'a 4xx with its detail',
      false,
      { detail: 'workspace not ready' },
      'workspace not ready',
    ],
    [
      'a 4xx that says launched',
      false,
      { launched: true, harness: 'codex_cli', detail: 'x' },
      'x',
    ],
    ['a 2xx that is not JSON', true, undefined, undefined],
    ['a 2xx JSON null', true, null, undefined],
    ['a 2xx JSON array', true, [], undefined],
    ['a 2xx JSON number', true, 42, undefined],
    ['a 2xx JSON string', true, 'text', undefined],
    ['a 2xx with no launched', true, {}, undefined],
    ['a 2xx with only a detail', true, { detail: 'busy' }, 'busy'],
    [
      'a 2xx whose launched is not a boolean',
      true,
      { launched: 'false' },
      undefined,
    ],
  ])('reads %s as a failed call', (_case, ok, body, error) => {
    expect(toConnectSessionResult(ok, body)).toEqual({
      reachable: true,
      status: 'failed',
      error,
    });
  });
});

describe('toConnectSettingsResult', () => {
  it("maps Connect's GET /settings body to the renderer's shape", () => {
    expect(
      toConnectSettingsResult(true, {
        // the shape Connect's GET /settings answers
        protected: { mode: 'unrestricted', whitelist: {} },
        harness: 'claude_code_desktop',
        harnesses: [
          { id: 'claude_code_desktop', available: true },
          { id: 'codex_cli', available: true },
        ],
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

  it.each([
    ['a 2xx that is not JSON', true, undefined],
    ['a 2xx JSON null', true, null],
    ['a 2xx JSON array', true, []],
    ['a 2xx JSON number', true, 42],
    ['a 2xx JSON string', true, 'text'],
    ['a failed read with values', false, { harness: 'codex_cli' }],
    ['a failed read that is not JSON', false, undefined],
  ])('reads %s as a failed read, with no values', (_case, ok, body) => {
    expect(toConnectSettingsResult(ok, body)).toEqual({
      reachable: true,
      ok: false,
    });
  });
});

describe('callConnect', () => {
  const call = (
    fetchImpl: typeof fetch,
    toResult: typeof toConnectSettingsResult = toConnectSettingsResult,
  ) => {
    const log = jest.fn();
    const result = callConnect({
      path: '/settings',
      timeoutMs: 1000,
      toResult,
      log,
      fetchImpl,
    });
    return { result, log };
  };

  it('maps a 2xx JSON answer and logs nothing', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse(true, 200, { harness: 'codex_cli' }));
    const { result, log } = call(fetchImpl);

    expect(await result).toMatchObject({ ok: true, harness: 'codex_cli' });
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:8716/settings',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(log).not.toHaveBeenCalled();
  });

  it('reads a 2xx that is not JSON as a failed read, and logs it', async () => {
    const { result, log } = call(
      jest.fn().mockResolvedValue(jsonResponse(true, 200, undefined)),
    );

    expect(await result).toEqual({ reachable: true, ok: false });
    expect(log.mock.calls).toEqual([
      [expect.stringContaining('[connect] /settings body is not JSON')],
    ]);
  });

  it('reads a 2xx that is not a JSON object as a failed read, and logs it', async () => {
    const { result, log } = call(
      jest.fn().mockResolvedValue(jsonResponse(true, 200, [])),
    );

    expect(await result).toEqual({ reachable: true, ok: false });
    expect(log.mock.calls).toEqual([
      ['[connect] /settings answered a non-object'],
    ]);
  });

  it.each([
    [
      'its detail',
      { detail: 'workspace not ready' },
      ': "workspace not ready"',
    ],
    ['a validation detail', { detail: [{ msg: 'bad' }] }, ': [{"msg":"bad"}]'],
    ['no detail', { error: 'x' }, ''],
    ['a non-object', [], ''],
  ])(
    'logs a non-2xx answer once, by its status and %s',
    async (_case, body, said) => {
      const { result, log } = call(
        jest.fn().mockResolvedValue(jsonResponse(false, 503, body)),
      );

      expect(await result).toEqual({ reachable: true, ok: false });
      expect(log.mock.calls).toEqual([
        [`[connect] /settings answered 503${said}`],
      ]);
    },
  );

  it('reads a rejected fetch as unreachable', async () => {
    const { result, log } = call(
      jest.fn().mockRejectedValue(new TypeError('fetch failed')),
    );

    expect(await result).toEqual({ reachable: false });
    expect(log).toHaveBeenCalledWith(
      '[connect] /settings unreachable: TypeError: fetch failed',
    );
  });

  it('does not read a mapper error as unreachable', async () => {
    const { result, log } = call(
      jest.fn().mockResolvedValue(jsonResponse(true, 200, {})),
      () => {
        throw new Error('mapper bug');
      },
    );

    await expect(result).rejects.toThrow('mapper bug');
    expect(log).not.toHaveBeenCalled();
  });
});

describe('startConnectSession', () => {
  it.each([
    ['not JSON', undefined],
    ['JSON null', null],
    ['a JSON array', []],
  ])(
    'reads a 2xx that is %s as a failed launch, logged once by callConnect',
    async (_case, body) => {
      const log = jest.fn();
      const fetchImpl = jest
        .fn()
        .mockResolvedValue(jsonResponse(true, 200, body));

      const result = await startConnectSession({ log, fetchImpl });

      expect(result).toEqual({
        reachable: true,
        status: 'failed',
        error: undefined,
      });
      expect(log).toHaveBeenCalledTimes(1);
    },
  );

  it("logs why a 2xx did not launch, with Connect's words", async () => {
    const log = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(
      jsonResponse(true, 200, {
        launched: false,
        requested: 'ocb_cli',
        reason: 'install_pending',
        error: 'OCB is still being installed; retry in a minute.',
      }),
    );

    await startConnectSession({ log, fetchImpl });

    expect(log).toHaveBeenCalledWith(
      '[connect] /session did not launch: requested=ocb_cli reason=install_pending error="OCB is still being installed; retry in a minute." session_id=-',
    );
  });

  it('startConnectSession logs the session id when not launched', async () => {
    const log = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(
      jsonResponse(true, 200, {
        launched: false,
        requested: 'claude_code_cli',
        reason: 'not_installed',
        error: 'not installed',
        session_id: SESSION_ID,
      }),
    );

    await startConnectSession({ log, fetchImpl });

    expect(log.mock.calls).toEqual([
      [
        `[connect] /session did not launch: requested=claude_code_cli reason=not_installed error="not installed" session_id=${SESSION_ID}`,
      ],
    ]);
  });

  it.each([
    [{}, 'undefined'],
    [{ launched: 'true' }, '"true"'],
  ])(
    'logs a 2xx %j that says nothing usable about launching',
    async (body, shown) => {
      const log = jest.fn();
      const fetchImpl = jest
        .fn()
        .mockResolvedValue(jsonResponse(true, 200, body));

      const result = await startConnectSession({ log, fetchImpl });

      expect(result).toMatchObject({ reachable: true, status: 'failed' });
      expect(log.mock.calls).toEqual([
        [
          `[connect] /session answered 2xx without a boolean launched: ${shown}`,
        ],
      ]);
    },
  );

  it('logs a non-2xx once, as callConnect words it', async () => {
    const log = jest.fn();
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse(false, 503, { detail: 'not ready' }));

    await startConnectSession({ log, fetchImpl });

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/^\[connect\] \/session answered 503/);
  });

  it('startConnectSession logs the session id when launched', async () => {
    const log = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(
      jsonResponse(true, 200, {
        launched: true,
        harness: 'ocb_cli',
        requested: 'ocb_cli',
        session_id: SESSION_ID,
      }),
    );

    const result = await startConnectSession({ log, fetchImpl });

    expect(result).toMatchObject({ reachable: true, status: 'launched' });
    expect(log.mock.calls).toEqual([
      [
        `[connect] /session launched: harness=ocb_cli requested=ocb_cli session_id=${SESSION_ID}`,
      ],
    ]);
  });

  it.each([
    ['startConnectSession without session_id', {}],
    ['startConnectSession ignores a non-string session_id', { session_id: 42 }],
  ])('%s: launched as before, shown as -', async (_case, extra) => {
    const log = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(
      jsonResponse(true, 200, {
        launched: true,
        harness: 'codex_cli',
        requested: 'codex_cli',
        ...extra,
      }),
    );

    const result = await startConnectSession({ log, fetchImpl });

    expect(result).toEqual({
      reachable: true,
      status: 'launched',
      harness: 'codex_cli',
      requested: 'codex_cli',
      reason: undefined,
      error: undefined,
    });
    expect(log.mock.calls).toEqual([
      [
        '[connect] /session launched: harness=codex_cli requested=codex_cli session_id=-',
      ],
    ]);
  });
});

describe.each([
  [
    'getConnectSettings',
    getConnectSettings,
    '/settings',
    5_000,
    'a GET',
    { method: undefined },
    { harness: 'codex_cli', minutes_per_run: 15 },
    { reachable: true, ok: true, harness: 'codex_cli', minutesPerRun: 15 },
  ],
  [
    'startConnectSession',
    startConnectSession,
    '/session',
    300_000,
    'a POST',
    { method: 'POST' },
    { launched: true, harness: 'codex_cli' },
    { reachable: true, status: 'launched', harness: 'codex_cli' },
  ],
] as const)(
  '%s',
  (_name, endpoint, path, timeoutMs, verb, expectedInit, answer, mapped) => {
    beforeEach(() => {
      jest.useFakeTimers();
      neverAnswers.mockClear();
    });
    afterEach(() => jest.useRealTimers());

    /** Asserts `call` is still pending 1 ms before the timeout; returns what it settles to at it. */
    const settleAtTimeout = async (call: Promise<unknown>) => {
      let settled = false;
      const result = call.then((value) => {
        settled = true;
        return value;
      });

      await jest.advanceTimersByTimeAsync(timeoutMs - 1);
      expect(settled).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      return result;
    };

    it(`sends ${verb} to ${path} and maps its answer`, async () => {
      const fetchImpl = jest
        .fn()
        .mockResolvedValue(jsonResponse(true, 200, answer));

      const result = await endpoint({ log: jest.fn(), fetchImpl });

      const [url, init] = fetchImpl.mock.calls[0];
      expect(url).toBe(`http://127.0.0.1:8716${path}`);
      expect({ method: init.method }).toEqual(expectedInit);
      expect(result).toMatchObject(mapped);
    });

    it(`sends to ${path} through the global fetch when given none, as main.js calls it`, async () => {
      const original = global.fetch;
      const globalFetch = jest
        .fn()
        .mockResolvedValue(jsonResponse(true, 200, answer));
      global.fetch = globalFetch;
      try {
        const result = await endpoint({ log: jest.fn(), fetchImpl: undefined });

        expect(globalFetch.mock.calls[0][0]).toBe(
          `http://127.0.0.1:8716${path}`,
        );
        expect(result).toMatchObject(mapped);
      } finally {
        global.fetch = original;
      }
    });

    it(`reads a Connect that stalls past ${timeoutMs} ms as unreachable, and not before`, async () => {
      expect(
        await settleAtTimeout(
          endpoint({
            log: jest.fn(),
            fetchImpl: neverAnswers as unknown as typeof fetch,
          }),
        ),
      ).toEqual({ reachable: false });
    });

    it(`reads a fetch that ignores the abort as unreachable at ${timeoutMs} ms`, async () => {
      const log = jest.fn();
      expect(
        await settleAtTimeout(
          endpoint({
            log,
            // settles never, abort or not: only the raced timeout ends the call
            fetchImpl: jest.fn(() => new Promise<Response>(() => {})),
          }),
        ),
      ).toEqual({ reachable: false });
      expect(log).toHaveBeenCalledWith(
        `[connect] ${path} unreachable: Error: no answer within ${timeoutMs} ms`,
      );
    });

    it(`reads a body that stalls past ${timeoutMs} ms as unreachable, and not before`, async () => {
      const log = jest.fn();
      const stalledBody = {
        ok: true,
        status: 200,
        json: () => new Promise(() => {}),
      } as unknown as Response;
      expect(
        await settleAtTimeout(
          endpoint({
            log,
            fetchImpl: jest.fn().mockResolvedValue(stalledBody),
          }),
        ),
      ).toEqual({ reachable: false });
      expect(log).toHaveBeenCalledWith(
        `[connect] ${path} unreachable: Error: no answer within ${timeoutMs} ms`,
      );
    });
  },
);
