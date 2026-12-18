import { WEB3AUTH_STATUS_URL } from '../../constants/urls';
import {
  BackupWalletError,
  BackupWalletService,
  WEB3AUTH_STATUS_TIMEOUT_MS,
} from '../../service/BackupWalletService';
import { PasswordAttemptsError } from '../../utils/error';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mockFetch = (response: {
  ok: boolean;
  status?: number;
  body: Record<string, unknown>;
}) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status ?? (response.ok ? 200 : 400),
    json: () => Promise.resolve(response.body),
  });
};

// ---------------------------------------------------------------------------
// getBackupOwnerStatus
// ---------------------------------------------------------------------------

describe('BackupWalletService.getBackupOwnerStatus', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns status on success', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      all_chains_synced: true,
      any_backup_missing: false,
      chains: [],
      chains_without_safe: [],
    };
    mockFetch({ ok: true, body });

    const result = await BackupWalletService.getBackupOwnerStatus();
    expect(result).toEqual(body);
  });

  it('throws on HTTP error', async () => {
    mockFetch({ ok: false, body: { error: 'Unauthorized' } });

    await expect(BackupWalletService.getBackupOwnerStatus()).rejects.toThrow(
      'Unauthorized',
    );
  });
});

// ---------------------------------------------------------------------------
// applyBackupOwner
// ---------------------------------------------------------------------------

describe('BackupWalletService.applyBackupOwner', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns response when all chains succeed', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [{ chain: 'gnosis', updated: true, message: 'ok' }],
      all_succeeded: true,
    };
    mockFetch({ ok: true, body });

    const result = await BackupWalletService.applyBackupOwner({
      backup_owner: '0xABC',
    });
    expect(result).toEqual(body);
  });

  it('throws PARTIAL_FAILURE with failed chains when all_succeeded is false', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [
        { chain: 'gnosis', updated: true, message: 'ok' },
        { chain: 'base', updated: false, message: 'gas estimation failed' },
      ],
      all_succeeded: false,
    };
    mockFetch({ ok: true, body });

    await expect(
      BackupWalletService.applyBackupOwner({ backup_owner: '0xABC' }),
    ).rejects.toMatchObject({
      name: 'BackupWalletError',
      code: 'PARTIAL_FAILURE',
      failedChains: ['base'],
      message: 'Backup owner update failed on chains: base',
    });
  });

  it('throws PARTIAL_FAILURE listing every failed chain', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [
        { chain: 'gnosis', updated: false, message: 'timeout' },
        { chain: 'base', updated: false, message: 'timeout' },
      ],
      all_succeeded: false,
    };
    mockFetch({ ok: true, body });

    await expect(
      BackupWalletService.applyBackupOwner({ backup_owner: '0xABC' }),
    ).rejects.toMatchObject({
      code: 'PARTIAL_FAILURE',
      failedChains: ['gnosis', 'base'],
    });
  });

  it('throws ALREADY_LINKED on 400 "Wallet Already Linked"', async () => {
    mockFetch({
      ok: false,
      status: 400,
      body: { error: 'Wallet Already Linked' },
    });

    await expect(
      BackupWalletService.applyBackupOwner({ backup_owner: '0xABC' }),
    ).rejects.toMatchObject({
      name: 'BackupWalletError',
      code: 'ALREADY_LINKED',
      message: 'Wallet Already Linked',
    });
  });

  it('throws NETWORK_ERROR on 401 with password error', async () => {
    mockFetch({
      ok: false,
      status: 401,
      body: { error: 'Password is not valid.' },
    });

    await expect(
      BackupWalletService.applyBackupOwner({
        backup_owner: '0xABC',
        password: 'wrong',
      }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'Password is not valid.',
    });
  });

  it('throws PasswordAttemptsError on a 429 too_many_attempts', async () => {
    mockFetch({
      ok: false,
      status: 429,
      body: { error: 'too_many_attempts', state: 'slowed', retry_after: 5 },
    });

    const attempt = BackupWalletService.applyBackupOwner({
      backup_owner: '0xABC',
      password: 'pw',
    });

    await expect(attempt).rejects.toBeInstanceOf(PasswordAttemptsError);
    await expect(attempt).rejects.toMatchObject({
      state: 'slowed',
      retryAfter: 5,
    });
  });

  it('throws BackupWalletError instances (not plain Error)', async () => {
    mockFetch({
      ok: false,
      status: 500,
      body: { error: 'Internal server error' },
    });

    await expect(
      BackupWalletService.applyBackupOwner({ backup_owner: '0xABC' }),
    ).rejects.toBeInstanceOf(BackupWalletError);
  });

  it('sends chain:all and password in request body', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [],
      all_succeeded: true,
    };
    mockFetch({ ok: true, body });

    await BackupWalletService.applyBackupOwner({
      backup_owner: '0xABC',
      password: 'secret',
    });

    const [, fetchOptions] = (global.fetch as jest.Mock).mock.calls[0];
    const parsed = JSON.parse(fetchOptions.body);
    expect(parsed.chain).toBe('all');
    expect(parsed.backup_owner).toBe('0xABC');
    expect(parsed.password).toBe('secret');
    expect(fetchOptions.method).toBe('PUT');
  });

  it('omits password from body when not provided', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [],
      all_succeeded: true,
    };
    mockFetch({ ok: true, body });

    await BackupWalletService.applyBackupOwner({ backup_owner: '0xABC' });

    const [, fetchOptions] = (global.fetch as jest.Mock).mock.calls[0];
    const parsed = JSON.parse(fetchOptions.body);
    expect(parsed.password).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// syncBackupOwner
// ---------------------------------------------------------------------------

describe('BackupWalletService.syncBackupOwner', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns response when all chains succeed', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [{ chain: 'gnosis', updated: true, message: 'ok' }],
      all_succeeded: true,
    };
    mockFetch({ ok: true, body });

    const result = await BackupWalletService.syncBackupOwner();
    expect(result).toEqual(body);
  });

  it('throws PARTIAL_FAILURE with failed chains when all_succeeded is false', async () => {
    const body = {
      canonical_backup_owner: '0xABC',
      results: [
        { chain: 'gnosis', updated: true, message: 'ok' },
        { chain: 'ethereum', updated: false, message: 'rpc timeout' },
      ],
      all_succeeded: false,
    };
    mockFetch({ ok: true, body });

    await expect(BackupWalletService.syncBackupOwner()).rejects.toMatchObject({
      name: 'BackupWalletError',
      code: 'PARTIAL_FAILURE',
      failedChains: ['ethereum'],
      message: 'Backup owner sync failed on chains: ethereum',
    });
  });

  it('throws NETWORK_ERROR on HTTP 400 when no canonical set', async () => {
    mockFetch({
      ok: false,
      status: 400,
      body: { error: 'No canonical backup owner is set.' },
    });

    await expect(BackupWalletService.syncBackupOwner()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'No canonical backup owner is set.',
    });
  });
});

describe('BackupWalletService.getWeb3AuthStatus', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('returns the pearl-api response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ enabled: true }),
    });

    await expect(BackupWalletService.getWeb3AuthStatus()).resolves.toEqual({
      enabled: true,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      WEB3AUTH_STATUS_URL,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it.each([[{ data: { enabled: true } }], [{ enabled: 'true' }], [null]])(
    'rejects a 200 whose body is not { enabled: boolean } (%p)',
    async (body) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(body),
      });

      await expect(BackupWalletService.getWeb3AuthStatus()).rejects.toThrow(
        'Unexpected Web3Auth status response',
      );
    },
  );

  it('throws with the status and response text on a non-OK response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: () => Promise.resolve('Not Found'),
    });

    await expect(BackupWalletService.getWeb3AuthStatus()).rejects.toThrow(
      'Failed to fetch Web3Auth status: 404 Not Found',
    );
  });

  // Like real fetch: rejects at once on an aborted signal, otherwise never answers.
  const hangingFetch = () =>
    jest.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          if (init.signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          // Real fetch rejects with the signal's abort reason.
          init.signal.addEventListener('abort', () =>
            reject(init.signal.reason),
          );
        }),
    ) as unknown as typeof fetch;

  it('times out a request that never answers after exactly 10 s', async () => {
    jest.useFakeTimers();
    global.fetch = hangingFetch();

    const outcome = BackupWalletService.getWeb3AuthStatus().catch(
      (error: Error) => error,
    );
    const { signal } = (global.fetch as jest.Mock).mock.calls[0][1];

    jest.advanceTimersByTime(9_999);
    expect(signal.aborted).toBe(false);

    jest.advanceTimersByTime(1);
    await expect(outcome).resolves.toHaveProperty(
      'message',
      'Web3Auth status timed out after 10000 ms',
    );
    expect(WEB3AUTH_STATUS_TIMEOUT_MS).toBe(10_000);
  });

  it('times out a response whose body never arrives', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn((_url: string, init: { signal: AbortSignal }) =>
      Promise.resolve({
        ok: true,
        json: () =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      }),
    ) as unknown as typeof fetch;

    const outcome = BackupWalletService.getWeb3AuthStatus().catch(
      (error: Error) => error,
    );
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(outcome).resolves.toHaveProperty('message', 'Aborted');
  });

  it('aborts at once when the caller signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    global.fetch = hangingFetch();

    const outcome = BackupWalletService.getWeb3AuthStatus(
      controller.signal,
    ).catch((error: Error) => error);
    const { signal } = (global.fetch as jest.Mock).mock.calls[0][1];

    expect(signal.aborted).toBe(true);
    await expect(outcome).resolves.toHaveProperty('message', 'Aborted');
  });

  it('aborts when the caller aborts', async () => {
    const controller = new AbortController();
    global.fetch = hangingFetch();

    const pending = BackupWalletService.getWeb3AuthStatus(controller.signal);
    controller.abort();
    // The caller's own abort reason, not the timeout's.
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
  });
});
