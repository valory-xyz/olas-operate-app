import {
  getErrorMessage,
  parseApiError,
  PasswordAttemptsError,
} from '../../utils/error';

const makeResponse = (status: number, body: unknown) =>
  ({ status, json: jest.fn().mockResolvedValue(body) }) as unknown as Response;

describe('parseApiError', () => {
  it('throws with error field from response JSON', async () => {
    const response = {
      json: jest.fn().mockResolvedValue({ error: 'Invalid token' }),
    } as unknown as Response;

    await expect(parseApiError(response)).rejects.toThrow('Invalid token');
  });

  it('throws with message field from response JSON', async () => {
    const response = {
      json: jest.fn().mockResolvedValue({ message: 'Not found' }),
    } as unknown as Response;

    await expect(parseApiError(response)).rejects.toThrow('Not found');
  });

  it('prefers error field over message field', async () => {
    const response = {
      json: jest
        .fn()
        .mockResolvedValue({ error: 'Error text', message: 'Message text' }),
    } as unknown as Response;

    await expect(parseApiError(response)).rejects.toThrow('Error text');
  });

  it('throws with fallback message when JSON has no error or message', async () => {
    const response = {
      json: jest.fn().mockResolvedValue({ code: 500 }),
    } as unknown as Response;

    await expect(parseApiError(response)).rejects.toThrow(
      'Something went wrong',
    );
  });

  it('throws with custom fallback message', async () => {
    const response = {
      json: jest.fn().mockResolvedValue({}),
    } as unknown as Response;

    await expect(parseApiError(response, 'Custom fallback')).rejects.toThrow(
      'Custom fallback',
    );
  });

  it('throws with fallback when JSON parsing fails', async () => {
    const response = {
      json: jest.fn().mockRejectedValue(new Error('parse error')),
    } as unknown as Response;

    await expect(parseApiError(response)).rejects.toThrow(
      'Something went wrong',
    );
  });
});

describe('parseApiError with too many password attempts', () => {
  it('maps a slowed 429 to PasswordAttemptsError with its wait', async () => {
    const response = makeResponse(429, {
      error: 'too_many_attempts',
      state: 'slowed',
      retry_after: 5,
    });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PasswordAttemptsError);
    expect(error).toMatchObject({ state: 'slowed', retryAfter: 5 });
  });

  it('maps a locked 429 to PasswordAttemptsError with no wait', async () => {
    const response = makeResponse(429, {
      error: 'too_many_attempts',
      state: 'locked',
      retry_after: null,
    });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PasswordAttemptsError);
    expect(error).toMatchObject({ state: 'locked', retryAfter: null });
  });

  it('builds PasswordAttemptsError whatever error the caller would build', async () => {
    const response = makeResponse(429, {
      error: 'too_many_attempts',
      state: 'slowed',
      retry_after: 5,
    });
    const createError = jest.fn((message: string) => new Error(message));

    const error = await parseApiError(response, 'x', createError).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(PasswordAttemptsError);
    expect(createError).not.toHaveBeenCalled();
  });

  it('maps a slowed 429 whose wait is not a number to no wait', async () => {
    const response = makeResponse(429, {
      error: 'too_many_attempts',
      state: 'slowed',
      retry_after: '5',
    });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PasswordAttemptsError);
    expect(error).toMatchObject({ state: 'slowed', retryAfter: null });
  });

  it.each([
    ['an open', { state: 'open' }],
    ['a missing', {}],
  ])('does not map too_many_attempts with %s state', async (_case, details) => {
    const response = makeResponse(429, {
      error: 'too_many_attempts',
      retry_after: null,
      ...details,
    });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(PasswordAttemptsError);
    expect(error).toEqual(new Error('too_many_attempts'));
  });

  it('only too_many_attempts maps to PasswordAttemptsError', async () => {
    const response = makeResponse(429, { error: 'rate_limited' });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(PasswordAttemptsError);
    expect(error).toEqual(new Error('rate_limited'));
  });

  it('does not map too_many_attempts on a status other than 429', async () => {
    const response = makeResponse(401, {
      error: 'too_many_attempts',
      state: 'locked',
      retry_after: null,
    });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(PasswordAttemptsError);
  });

  it('wrong password keeps the existing message', async () => {
    const response = makeResponse(401, { error: 'Password is not valid.' });

    const error = await parseApiError(response).catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(PasswordAttemptsError);
    expect(error).toEqual(new Error('Password is not valid.'));
  });
});

describe('getErrorMessage', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns message from Error instance', () => {
    expect(getErrorMessage(new Error('test error'))).toBe('test error');
  });

  it('returns default fallback for non-Error values', () => {
    expect(getErrorMessage('string error')).toBe('Something went wrong');
    expect(getErrorMessage(42)).toBe('Something went wrong');
    expect(getErrorMessage(null)).toBe('Something went wrong');
    expect(getErrorMessage(undefined)).toBe('Something went wrong');
  });

  it('returns custom fallback for non-Error values', () => {
    expect(getErrorMessage('oops', 'Custom message')).toBe('Custom message');
  });

  it('logs the error to console', () => {
    const error = new Error('logged');
    getErrorMessage(error);
    expect(console.error).toHaveBeenCalledWith(error);
  });
});
