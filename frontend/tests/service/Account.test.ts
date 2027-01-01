import { CONTENT_TYPE_JSON_UTF8 } from '../../constants/headers';
import { BACKEND_URL } from '../../constants/urls';
import { AccountService, LoginRejectedError } from '../../service/Account';
import { PasswordAttemptsError } from '../../utils/error';

const mockJsonResponse = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(body),
  } as Response);

const mockJsonErrorBody = (errorMessage: string) => ({
  error: errorMessage,
});

beforeEach(() => {
  global.fetch = jest.fn();
  jest.restoreAllMocks();
});

describe('AccountService', () => {
  const expectedHeaders = { ...CONTENT_TYPE_JSON_UTF8 };

  describe('getAccount', () => {
    it('returns account status on success', async () => {
      const responseBody = { is_setup: true, status: 'ready' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.getAccount();
      expect(result).toEqual(responseBody);
      expect(fetch).toHaveBeenCalledWith(`${BACKEND_URL}/account`, {
        headers: expectedHeaders,
      });
    });

    it('names the HTTP status of a non-ok response', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse({}, false, 500));

      await expect(AccountService.getAccount()).rejects.toThrow(
        'Failed to get account (HTTP 500)',
      );
    });

    it.each([undefined, 'damaged'])(
      'refuses a status it does not know (%s)',
      async (status) => {
        jest
          .spyOn(global, 'fetch')
          .mockReturnValue(mockJsonResponse({ is_setup: true, status }));
        await expect(AccountService.getAccount()).rejects.toThrow(
          `Unknown account status: ${status}`,
        );
      },
    );

    it('returns is_setup: false for new account', async () => {
      const responseBody = { is_setup: false, status: 'none' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.getAccount();
      expect(result).toEqual(responseBody);
    });
  });

  describe('createAccount', () => {
    it('returns response on success', async () => {
      const responseBody = { message: 'Account created' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.createAccount('mypassword');
      expect(result).toEqual(responseBody);
      expect(fetch).toHaveBeenCalledWith(`${BACKEND_URL}/account`, {
        method: 'POST',
        headers: expectedHeaders,
        body: JSON.stringify({ password: 'mypassword' }),
      });
    });

    it('throws parsed API error when password too short (400)', async () => {
      const errorBody = mockJsonErrorBody(
        'Password must be at least 8 characters long',
      );
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 400));

      await expect(AccountService.createAccount('short')).rejects.toThrow(
        'Password must be at least 8 characters long',
      );
    });

    it('throws parsed API error when account already exists (409)', async () => {
      const errorBody = mockJsonErrorBody('Account already exists');
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 409));

      await expect(AccountService.createAccount('password123')).rejects.toThrow(
        'Account already exists',
      );
    });

    it('throws fallback message when response body has no error field', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse({}, false, 500));

      await expect(AccountService.createAccount('password123')).rejects.toThrow(
        'Failed to create account',
      );
    });

    it('uses message field if error field is absent', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(
          mockJsonResponse({ message: 'custom message' }, false, 400),
        );

      await expect(AccountService.createAccount('password123')).rejects.toThrow(
        'custom message',
      );
    });
  });

  describe('updateAccount', () => {
    it('sends old and new password and returns response on success', async () => {
      const responseBody = { message: 'Password updated' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.updateAccount(
        'oldpass123',
        'newpass456',
      );
      expect(result).toEqual(responseBody);
      expect(fetch).toHaveBeenCalledWith(`${BACKEND_URL}/account`, {
        method: 'PUT',
        headers: expectedHeaders,
        body: JSON.stringify({
          old_password: 'oldpass123',
          new_password: 'newpass456',
        }),
      });
    });

    it('throws parsed API error on failure', async () => {
      const errorBody = mockJsonErrorBody('Invalid old password');
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 401));

      await expect(
        AccountService.updateAccount('wrongpass', 'newpass456'),
      ).rejects.toThrow('Invalid old password');
    });

    it('throws fallback message when response body is unparseable', async () => {
      jest.spyOn(global, 'fetch').mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 500,
          json: () => Promise.reject(new Error('invalid json')),
        } as Response),
      );

      await expect(AccountService.updateAccount('old', 'new')).rejects.toThrow(
        'Failed to update account',
      );
    });
  });

  describe('resetAccountWithMnemonic', () => {
    const mnemonic =
      'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12';

    it('sends mnemonic and new password and returns response on success', async () => {
      const responseBody = { message: 'Password reset' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.resetAccountWithMnemonic(
        mnemonic,
        'newpass456',
      );
      expect(result).toEqual(responseBody);
      expect(fetch).toHaveBeenCalledWith(`${BACKEND_URL}/account`, {
        method: 'PUT',
        headers: expectedHeaders,
        body: JSON.stringify({
          mnemonic,
          new_password: 'newpass456',
        }),
      });
    });

    it('throws the wrapped invalid-mnemonic error from backend', async () => {
      const errorBody = mockJsonErrorBody(
        'Failed to update password: Seed phrase is not valid.',
      );
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 400));

      await expect(
        AccountService.resetAccountWithMnemonic(mnemonic, 'newpass456'),
      ).rejects.toThrow('Seed phrase is not valid.');
    });

    it('throws fallback message when response body is unparseable', async () => {
      jest.spyOn(global, 'fetch').mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 500,
          json: () => Promise.reject(new Error('invalid json')),
        } as Response),
      );

      await expect(
        AccountService.resetAccountWithMnemonic(mnemonic, 'newpass456'),
      ).rejects.toThrow('Failed to reset account password');
    });
  });

  describe('loginAccount', () => {
    it('returns response on success', async () => {
      const responseBody = { message: 'Login successful' };
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(responseBody));

      const result = await AccountService.loginAccount('mypassword');
      expect(result).toEqual(responseBody);
      expect(fetch).toHaveBeenCalledWith(`${BACKEND_URL}/account/login`, {
        method: 'POST',
        headers: expectedHeaders,
        body: JSON.stringify({ password: 'mypassword' }),
      });
    });

    it('throws parsed API error for invalid password (401)', async () => {
      const errorBody = mockJsonErrorBody('Invalid password');
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 401));

      const rejection = AccountService.loginAccount('wrongpass');
      await expect(rejection).rejects.toThrow('Invalid password');
      await expect(rejection).rejects.toBeInstanceOf(LoginRejectedError);
    });

    it('throws parsed API error when no account (404)', async () => {
      const errorBody = mockJsonErrorBody('Account not found');
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse(errorBody, false, 404));

      const refusal = AccountService.loginAccount('password');
      await expect(refusal).rejects.toThrow('Account not found');
      await expect(refusal).rejects.not.toBeInstanceOf(LoginRejectedError);
    });

    it('throws fallback message when body has no error field', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse({}, false, 500));

      const failure = AccountService.loginAccount('password');
      await expect(failure).rejects.toThrow('Failed to login');
      await expect(failure).rejects.not.toBeInstanceOf(LoginRejectedError);
    });

    it('throws PasswordAttemptsError, not LoginRejectedError, on a too_many_attempts 429', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(
          mockJsonResponse(
            { error: 'too_many_attempts', state: 'slowed', retry_after: 5 },
            false,
            429,
          ),
        );

      const refusal = AccountService.loginAccount('password');
      await expect(refusal).rejects.toBeInstanceOf(PasswordAttemptsError);
      await expect(refusal).rejects.not.toBeInstanceOf(LoginRejectedError);
    });
  });

  describe('getPasswordLimiterStatus', () => {
    it('reads the status from the password limiter route', async () => {
      const status = { state: 'slowed', retry_after: 3 };
      jest.spyOn(global, 'fetch').mockReturnValue(mockJsonResponse(status));

      const result = await AccountService.getPasswordLimiterStatus();

      expect(result).toEqual(status);
      expect(fetch).toHaveBeenCalledWith(
        `${BACKEND_URL}/account/password_limiter`,
        { headers: expectedHeaders },
      );
    });

    it('throws when the status cannot be read', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockReturnValue(mockJsonResponse({}, false, 500));

      await expect(AccountService.getPasswordLimiterStatus()).rejects.toThrow(
        'Failed to get password limiter status',
      );
    });
  });
});
