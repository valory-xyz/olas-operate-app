import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { act } from 'react';

// Import after mocks
import {
  SetupWelcome,
  SetupWelcomeLogin,
} from '../../../components/SetupPage/SetupWelcome';
import { PASSWORD_ATTEMPTS_MESSAGE } from '../../../constants/errors';
import { PAGES } from '../../../constants/pages';
import { SETUP_SCREEN } from '../../../constants/setupScreen';
import { AccountService } from '../../../service/Account';
import { WalletService } from '../../../service/Wallet';
import { PasswordAttemptsError } from '../../../utils/error';
import { createQueryClientWrapper } from '../../helpers/queryClient';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../config/providers', () => ({ providers: [] }));

// Stub antd so no ESM imports are triggered
jest.mock('antd', () => {
  const R = require('react');

  const Button = R.forwardRef(
    (
      {
        children,
        htmlType,
        loading,
        onClick,
        disabled,
        className,
      }: {
        children?: React.ReactNode;
        htmlType?: string;
        loading?: boolean;
        onClick?: () => void;
        disabled?: boolean;
        className?: string;
      },
      ref: React.Ref<HTMLButtonElement>,
    ) =>
      R.createElement(
        'button',
        {
          ref,
          className,
          type: htmlType || 'button',
          onClick,
          disabled: loading || disabled,
          'aria-busy': loading,
        },
        loading ? 'Loading...' : children,
      ),
  );
  Button.displayName = 'Button';

  const Input = {
    Password: R.forwardRef(
      (
        props: { size?: string; onChange?: (e: unknown) => void },
        ref: React.Ref<HTMLInputElement>,
      ) =>
        R.createElement('input', {
          ref,
          type: 'password',
          role: 'textbox',
          onChange: props.onChange,
        }),
    ),
  };
  Input.Password.displayName = 'Input.Password';

  const Form = ({
    children,
    onFinish,
  }: {
    children?: React.ReactNode;
    onFinish?: (values: unknown) => void;
    layout?: string;
  }) =>
    R.createElement(
      'form',
      {
        onSubmit: (e: React.FormEvent) => {
          e.preventDefault();
          onFinish?.({ password: 'test-password' });
        },
      },
      children,
    );
  Form.useForm = () => [{ resetFields: jest.fn(), getFieldValue: jest.fn() }];
  Form.Item = ({
    children,
    name,
  }: {
    children?: React.ReactNode;
    name?: string;
  }) => R.createElement('div', { 'data-form-item': name }, children);

  const Flex = ({
    children,
    className,
    gap,
  }: {
    children?: React.ReactNode;
    className?: string;
    gap?: number;
  }) => R.createElement('div', { className, 'data-gap': gap }, children);

  const Typography = {
    Title: ({
      children,
      level,
    }: {
      children?: React.ReactNode;
      level?: number;
    }) => R.createElement(`h${level ?? 1}`, null, children),
    Text: ({
      children,
      type,
      className,
    }: {
      children?: React.ReactNode;
      type?: string;
      className?: string;
    }) =>
      R.createElement('span', { 'data-text-type': type, className }, children),
  };

  const Card = ({
    children,
    styles,
  }: {
    children?: React.ReactNode;
    styles?: { body?: React.CSSProperties };
  }) =>
    R.createElement(
      'div',
      { 'data-testid': 'welcome-card', style: styles?.body },
      children,
    );

  return { Button, Input, Form, Flex, Typography, Card };
});

jest.mock('../../../components/ui/FormFlex', () => {
  const R = require('react');
  return {
    FormFlex: ({
      children,
      onFinish,
    }: {
      children?: React.ReactNode;
      onFinish?: (values: unknown) => void;
      form?: unknown;
      layout?: string;
    }) =>
      R.createElement(
        'form',
        {
          'data-testid': 'login-form',
          onSubmit: (e: React.FormEvent) => {
            e.preventDefault();
            onFinish?.({ password: 'test-password' });
          },
        },
        children,
      ),
  };
});

jest.mock('../../../components/ui/Typography', () => ({
  FormLabel: ({ children }: { children?: React.ReactNode }) =>
    require('react').createElement('label', null, children),
}));

jest.mock('../../../components/SetupPage/SetupWelcomeCreate', () => ({
  SetupWelcomeCreate: () =>
    require('react').createElement('div', {
      'data-testid': 'setup-welcome-create',
    }),
}));

jest.mock('../../../components/ui', () => ({
  LoadingSpinner: jest.requireActual('../../../components/ui/LoadingSpinner')
    .LoadingSpinner,
  ContentTransition: ({ children }: { children?: React.ReactNode }) =>
    require('react').createElement('div', null, children),
  Alert: ({ message }: { message?: React.ReactNode }) =>
    require('react').createElement('div', { role: 'alert' }, message),
}));
/* eslint-enable @typescript-eslint/no-var-requires */

// ---------------------------------------------------------------------------
// Service mocks
// ---------------------------------------------------------------------------

jest.mock('../../../service/Account', () => ({
  AccountService: {
    loginAccount: jest.fn(),
    getAccount: jest.fn(),
    getPasswordLimiterStatus: jest.fn(),
  },
}));

jest.mock('../../../service/Wallet', () => ({
  WalletService: {
    getRecoverySeedPhrase: jest.fn(),
    getWallets: jest.fn(),
    createEoa: jest.fn(),
  },
}));

const mockLogToElectron = jest.fn();
jest.mock('../../../utils/electronWindow', () => ({
  ...jest.requireActual('../../../utils/electronWindow'),
  logToElectron: (message: string) => mockLogToElectron(message),
}));

// ---------------------------------------------------------------------------
// Hook mocks
// ---------------------------------------------------------------------------

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();
const mockSetIsReplacingBackup = jest.fn();
const mockGotoPage = jest.fn();
const mockSetUserLoggedIn = jest.fn();
const mockSetMnemonicExists = jest.fn();
const mockMessageError = jest.fn();
const mockMessageDestroy = jest.fn();
const mockMessageApi = { error: mockMessageError, destroy: mockMessageDestroy };

const mockUseOnlineStatusContext = jest.fn();
const mockUseServices = jest.fn();
const mockUseBackupSignerState = jest.fn();
/** A ready `useBackupSignerState` result. */
const signerState = (backupSignerAddress?: string) => ({
  state: 'ready',
  backupSignerAddress,
});
const mockUseIsInitiallyFunded = jest.fn();
const mockUseStore = jest.fn();
const mockUseLogBackupSignerError = jest.fn();
const mockCreateFirstWallet = jest.fn();
const mockStoreClear = jest.fn();
const mockElectronApi = { store: { clear: mockStoreClear } };
let mockSharedContext = {
  isAccountRecoveryStatusLoading: true,
  hasActiveRecoverySwap: false,
};

const mockLimiterLogEvent = jest.fn();
jest.mock('../../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ logEvent: mockLimiterLogEvent }),
}));

jest.mock('../../../hooks/useOnlineStatus', () => ({
  useOnlineStatusContext: () => mockUseOnlineStatusContext(),
}));

jest.mock('../../../hooks', () => ({
  useSetup: jest.fn(() => ({
    goto: mockGoto,
    setPassword: mockSetPassword,
    setIsReplacingBackup: mockSetIsReplacingBackup,
  })),
  usePageState: jest.fn(() => ({
    goto: mockGotoPage,
    setUserLoggedIn: mockSetUserLoggedIn,
  })),
  useMnemonicExists: jest.fn(() => ({
    setMnemonicExists: mockSetMnemonicExists,
  })),
  useOnlineStatusContext: (...args: unknown[]) =>
    mockUseOnlineStatusContext(...args),
  useServices: (...args: unknown[]) => mockUseServices(...args),
  useBackupSignerState: (...args: unknown[]) =>
    mockUseBackupSignerState(...args),
  useIsInitiallyFunded: (...args: unknown[]) =>
    mockUseIsInitiallyFunded(...args),
  useStore: (...args: unknown[]) => mockUseStore(...args),
  useLogBackupSignerError: (...args: unknown[]) =>
    mockUseLogBackupSignerError(...args),
  useElectronApi: () => mockElectronApi,
  useAccountCheck: () =>
    jest.requireActual('../../../hooks/useAccountCheck').useAccountCheck(),
  useCreateFirstWallet: () => mockCreateFirstWallet,
  useSharedContext: () => mockSharedContext,
  // The real hook, so Sign In is tested against the shared countdown.
  usePasswordLimiter: () =>
    jest
      .requireActual('../../../hooks/usePasswordLimiter')
      .usePasswordLimiter(),
}));

jest.mock('../../../context/MessageProvider', () => ({
  // One object across renders, as the real provider gives.
  useMessageApi: jest.fn(() => mockMessageApi),
}));

jest.mock('../../../utils', () => ({
  asEvmChainId: jest.fn((v: unknown) => v),
  getErrorMessage: jest.fn((e: unknown) =>
    e instanceof Error ? e.message : String(e),
  ),
  matchesAgentConfig: (
    service: { service_public_id: string; home_chain: unknown },
    config: {
      servicePublicId: string;
      middlewareHomeChainId: unknown;
      supportedChains?: number[];
    },
  ) => {
    if (service.service_public_id !== config.servicePublicId) return false;
    if (config.supportedChains) {
      return config.supportedChains.includes(service.home_chain as number);
    }
    return service.home_chain === config.middlewareHomeChainId;
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mockLoginAccount = AccountService.loginAccount as jest.Mock;
const mockGetAccount = AccountService.getAccount as jest.Mock;
const mockGetPasswordLimiterStatus =
  AccountService.getPasswordLimiterStatus as jest.Mock;
const mockGetWallets = WalletService.getWallets as jest.Mock;
const mockGetRecoverySeedPhrase =
  WalletService.getRecoverySeedPhrase as jest.Mock;

/**
 * Set hooks so isApplicationReady stays false after login resolves,
 * meaning useSetupNavigation's navigation effect will NOT fire.
 * isFetched=false keeps isApplicationReady = false.
 */
const setupHooksApplicationNotReady = () => {
  mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
  mockUseServices.mockReturnValue({
    selectedService: undefined,
    selectedAgentConfig: {
      evmHomeChainId: 100,
      servicePublicId: 'test',
      isAgentEnabled: true,
    },
    services: [],
    isFetched: false,
  });
  mockUseBackupSignerState.mockReturnValue(signerState());
  mockUseIsInitiallyFunded.mockReturnValue({ isInitialFunded: false });
  mockUseStore.mockReturnValue({ storeState: {} });
};

/**
 * Set hooks so isApplicationReady becomes true (isServicesFetched=true)
 * and isInitialFunded=true so the effect navigates directly to Main.
 */
const setupHooksInitialFunded = () => {
  mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
  mockUseServices.mockReturnValue({
    selectedService: { home_chain: 100, service_config_id: 'cfg-1' },
    selectedAgentConfig: {
      evmHomeChainId: 100,
      servicePublicId: 'test-public-id',
      middlewareHomeChainId: 100,
      isAgentEnabled: true,
    },
    services: [{ service_public_id: 'test-public-id', home_chain: 100 }],
    isFetched: true,
  });
  mockUseBackupSignerState.mockReturnValue(signerState('0xbackup'));
  mockUseIsInitiallyFunded.mockReturnValue({ isInitialFunded: true });
  mockUseStore.mockReturnValue({ storeState: {} });
};

/**
 * Set hooks so isApplicationReady becomes true and isInitialFunded=false
 * so the effect redirects to FundYourAgent.
 */
const setupHooksNotInitialFunded = () => {
  mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
  mockUseServices.mockReturnValue({
    selectedService: { home_chain: 100, service_config_id: 'cfg-1' },
    selectedAgentConfig: {
      evmHomeChainId: 100,
      servicePublicId: 'test-public-id',
      middlewareHomeChainId: 100,
      isAgentEnabled: true,
    },
    services: [{ service_public_id: 'test-public-id', home_chain: 100 }],
    isFetched: true,
  });
  mockUseBackupSignerState.mockReturnValue(signerState('0xbackup'));
  mockUseIsInitiallyFunded.mockReturnValue({ isInitialFunded: false });
  mockUseStore.mockReturnValue({ storeState: {} });
};

/**
 * Set hooks so isApplicationReady becomes true and isInitialFunded=undefined
 * (store still hydrating / legacy unmigrated boolean / no selectedServiceConfigId).
 * Should fall through to Main, not redirect to FundYourAgent.
 */
const setupHooksInitialFundedUndefined = () => {
  mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
  mockUseServices.mockReturnValue({
    selectedService: { home_chain: 100, service_config_id: 'cfg-1' },
    selectedAgentConfig: {
      evmHomeChainId: 100,
      servicePublicId: 'test-public-id',
      middlewareHomeChainId: 100,
      isAgentEnabled: true,
    },
    services: [{ service_public_id: 'test-public-id', home_chain: 100 }],
    isFetched: true,
  });
  mockUseBackupSignerState.mockReturnValue(signerState('0xbackup'));
  mockUseIsInitiallyFunded.mockReturnValue({ isInitialFunded: undefined });
  mockUseStore.mockReturnValue({ storeState: {} });
};

/**
 * Set hooks so the pearl store has not finished hydrating (storeState=undefined).
 * Even if canNavigate=true and isServicesFetched=true, isApplicationReady must
 * stay false — closing the cold-boot race where isInitialFunded reads stale data.
 */
const setupHooksStoreNotHydrated = () => {
  mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
  mockUseServices.mockReturnValue({
    selectedService: { home_chain: 100, service_config_id: 'cfg-1' },
    selectedAgentConfig: {
      evmHomeChainId: 100,
      servicePublicId: 'test-public-id',
      middlewareHomeChainId: 100,
      isAgentEnabled: true,
    },
    services: [{ service_public_id: 'test-public-id', home_chain: 100 }],
    isFetched: true,
  });
  mockUseBackupSignerState.mockReturnValue(signerState('0xbackup'));
  mockUseIsInitiallyFunded.mockReturnValue({ isInitialFunded: undefined });
  mockUseStore.mockReturnValue({ storeState: undefined });
};

const renderSetupWelcomeLogin = () =>
  render(<SetupWelcomeLogin />, { wrapper: createQueryClientWrapper() });

const renderSetupWelcome = () =>
  render(<SetupWelcome />, { wrapper: createQueryClientWrapper() });

const LIMITER_TOAST_KEY = 'password-limiter';

const expectLimiterToast = (content: string) =>
  expect(mockMessageError).toHaveBeenLastCalledWith(
    expect.objectContaining({ key: LIMITER_TOAST_KEY, content, duration: 0 }),
  );

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SetupWelcomeLogin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupHooksApplicationNotReady();
    mockGetWallets.mockResolvedValue([{ address: '0xeoa' }]);
    mockGetRecoverySeedPhrase.mockResolvedValue(undefined);
    mockGetPasswordLimiterStatus.mockResolvedValue({
      state: 'open',
      retry_after: null,
    });
  });

  describe('too many attempts', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    const getContinue = () => screen.getByRole('button', { name: /continue/i });

    it('Sign In shows the countdown and re-enables submit', async () => {
      jest.useFakeTimers();
      mockLoginAccount.mockRejectedValue(
        new PasswordAttemptsError('slowed', 2),
      );
      renderSetupWelcomeLogin();

      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() =>
        expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.slowed(2)),
      );
      expect(getContinue()).toBeDisabled();
      expect(mockMessageError).not.toHaveBeenCalledWith('Too many attempts');
      mockMessageDestroy.mockClear();

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.slowed(1));

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      await waitFor(() => expect(getContinue()).toBeEnabled());
      expect(mockMessageDestroy).toHaveBeenCalledWith(LIMITER_TOAST_KEY);
    });

    it('prompt opened during a wait shows the remaining seconds', async () => {
      mockGetPasswordLimiterStatus.mockResolvedValue({
        state: 'slowed',
        retry_after: 3,
      });
      renderSetupWelcomeLogin();

      await waitFor(() =>
        expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.slowed(3)),
      );
      expect(getContinue()).toBeDisabled();
    });

    it('locked state disables submit and keeps recovery options', async () => {
      mockLoginAccount.mockRejectedValue(
        new PasswordAttemptsError('locked', null),
      );
      renderSetupWelcomeLogin();

      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.locked));
      expect(getContinue()).toBeDisabled();

      const recoveryOptions = screen.getByRole('button', {
        name: 'View recovery options',
      });
      expect(recoveryOptions).toBeEnabled();
      fireEvent.click(recoveryOptions);
      expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AccountRecovery);
    });

    it('dismisses the limiter toast when Sign In closes', async () => {
      mockGetPasswordLimiterStatus.mockResolvedValue({
        state: 'locked',
        retry_after: null,
      });
      const { unmount } = renderSetupWelcomeLogin();
      await waitFor(() => expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.locked));
      mockMessageDestroy.mockClear();

      unmount();

      expect(mockMessageDestroy).toHaveBeenCalledWith(LIMITER_TOAST_KEY);
    });

    it('wrong password keeps the existing message', async () => {
      mockLoginAccount.mockRejectedValue(new Error('Password is not valid.'));
      renderSetupWelcomeLogin();

      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() =>
        expect(mockMessageError).toHaveBeenCalledWith('Password is not valid.'),
      );
      expect(getContinue()).toBeEnabled();
      expect(mockLogToElectron).not.toHaveBeenCalled();
    });

    it('status read failure does not block the prompt until a refusal arrives', async () => {
      mockGetPasswordLimiterStatus.mockRejectedValue(new Error('unreachable'));
      renderSetupWelcomeLogin();

      await waitFor(() =>
        expect(mockLimiterLogEvent).toHaveBeenCalledWith(
          'Password limiter status read failed: unreachable',
        ),
      );
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(getContinue()).toBeEnabled();
      expect(mockMessageError).not.toHaveBeenCalled();

      mockLoginAccount.mockRejectedValue(
        new PasswordAttemptsError('locked', null),
      );
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => expectLimiterToast(PASSWORD_ATTEMPTS_MESSAGE.locked));
      expect(getContinue()).toBeDisabled();
    });
  });

  it('spaces the Continue button, alert and recovery line 16px apart (row 208i)', () => {
    renderSetupWelcomeLogin();

    expect(
      screen.getByRole('button', { name: /continue/i }).parentElement,
    ).toHaveAttribute('data-gap', '16');
  });

  it('sets the recovery line at 16/24, with only the link in brand colour (row 208j)', () => {
    renderSetupWelcomeLogin();

    expect(screen.getByText("Can't sign in?")).toHaveClass(
      'text-neutral-tertiary',
      'leading-24',
    );
    expect(
      screen.getByRole('button', { name: 'View recovery options' }),
    ).toHaveClass('btn-text-link', 'text-base', 'leading-24');
  });

  describe('error path — login failure', () => {
    it('re-activates the button immediately when loginAccount rejects', async () => {
      mockLoginAccount.mockRejectedValue(new Error('Wrong password'));

      renderSetupWelcomeLogin();

      // Button starts enabled
      const button = screen.getByRole('button', { name: /continue/i });
      expect(button).not.toBeDisabled();

      // Submit the form
      fireEvent.submit(screen.getByTestId('login-form'));

      // Error message shown
      await waitFor(() => {
        expect(mockMessageError).toHaveBeenCalledWith('Wrong password');
      });

      // Button re-activated by catch block
      await waitFor(() => {
        const btn = screen.getByRole('button', { name: /continue/i });
        expect(btn).not.toBeDisabled();
      });
    });

    it('does not call setUserLoggedIn on login failure', async () => {
      mockLoginAccount.mockRejectedValue(new Error('Wrong password'));

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockMessageError).toHaveBeenCalledTimes(1);
      });

      expect(mockSetUserLoggedIn).not.toHaveBeenCalled();
    });
  });

  describe('success path — button stays in loading state', () => {
    it('keeps the button disabled after handleLogin resolves on success', async () => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();

      // Button starts enabled
      expect(
        screen.getByRole('button', { name: /continue/i }),
      ).not.toBeDisabled();

      // Submit the form
      fireEvent.submit(screen.getByTestId('login-form'));

      // Wait for setUserLoggedIn — handleLogin success path complete.
      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      // Button must remain disabled: the finally block was removed so
      // setIsLoggingIn(false) is NOT called here. useSetupNavigation will
      // call it only when isApplicationReady becomes true.
      // When loading=true the Button renders "Loading..." so query by type.
      const submitButton = screen
        .getAllByRole('button')
        .find((btn) => btn.getAttribute('type') === 'submit');
      expect(submitButton).toBeDefined();
      expect(submitButton).toBeDisabled();
    });

    it('does not show an error message on successful login', async () => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      expect(mockMessageError).not.toHaveBeenCalled();
    });
  });

  describe('mnemonic probe is fire-and-forget (does not block login)', () => {
    it('logs the user in before getRecoverySeedPhrase resolves', async () => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      // Mnemonic probe never resolves during the test — login must not wait.
      let resolveMnemonic: (value: unknown) => void = () => {};
      mockGetRecoverySeedPhrase.mockReturnValue(
        new Promise((resolve) => {
          resolveMnemonic = resolve;
        }),
      );

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      // setMnemonicExists must NOT have been called yet — probe is still pending.
      expect(mockSetMnemonicExists).not.toHaveBeenCalled();

      // Allow the mnemonic promise to resolve so React acts on it before the
      // test harness tears down (avoids unhandled-promise warnings).
      resolveMnemonic(undefined);
      await waitFor(() => {
        expect(mockSetMnemonicExists).toHaveBeenCalledWith(true);
      });
    });

    it('still logs the user in when getRecoverySeedPhrase rejects', async () => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });
      mockGetRecoverySeedPhrase.mockRejectedValue(
        new Error('Mnemonic file does not exist'),
      );

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      // Login error message must NOT fire — mnemonic probe failures are silent.
      expect(mockMessageError).not.toHaveBeenCalled();

      await waitFor(() => {
        expect(mockSetMnemonicExists).toHaveBeenCalledWith(false);
      });
    });
  });

  describe('isInitialFunded routing', () => {
    it('navigates to Main when isInitialFunded is true', async () => {
      setupHooksInitialFunded();
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();

      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      await waitFor(() => {
        expect(mockGotoPage).toHaveBeenCalledWith(
          expect.stringContaining('Main'),
        );
      });
    });

    it('does not route to FundYourAgent when isInitialFunded is true', async () => {
      setupHooksInitialFunded();
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      await waitFor(() => {
        expect(mockGotoPage).toHaveBeenCalled();
      });

      expect(mockGoto).not.toHaveBeenCalledWith(
        expect.stringContaining('FundYourAgent'),
      );
    });

    it('redirects to FundYourAgent when isInitialFunded is false', async () => {
      setupHooksNotInitialFunded();
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(
          expect.stringContaining('FundYourAgent'),
        );
      });

      expect(mockGotoPage).not.toHaveBeenCalledWith(
        expect.stringContaining('Main'),
      );
    });

    it('returns to the backup wallet step when a new backup is needed, even with a service', async () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue({ state: 'needsNewBackup' });
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      });
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
      // So the re-pick on the backup step replaces the canonical backup owner too.
      expect(mockSetPassword).toHaveBeenCalledWith('test-password');
      expect(mockSetIsReplacingBackup).toHaveBeenCalledWith(true);
    });

    it('drops the login password after the first routing decision', async () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue(signerState('0xbackup'));
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      const { rerender } = renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));
      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
      });

      // The signer changes before unmount (e.g. the status turned disabled).
      mockUseBackupSignerState.mockReturnValue({ state: 'needsNewBackup' });
      rerender(<SetupWelcomeLogin />);
      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      });
      expect(mockSetPassword).not.toHaveBeenCalled();
    });

    it('goes to the backup step with no service and no backup, without keeping the password', async () => {
      setupHooksNotInitialFunded();
      mockUseServices.mockReturnValue({
        ...mockUseServices(),
        services: [],
        unreadableAgents: [],
        selectedService: undefined,
      });
      mockUseBackupSignerState.mockReturnValue(signerState());
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      });
      // Only replacing an ignored Google/Apple pick needs it.
      expect(mockSetPassword).not.toHaveBeenCalled();
    });

    it('keeps going to FundYourAgent when a service exists and no new backup is needed', async () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue(signerState());
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
      });
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      // The password isn't kept when nothing will apply it.
      expect(mockSetPassword).not.toHaveBeenCalled();
    });

    it('does not route while the backup signer is unreadable, and logs why', async () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue({
        state: 'error',
        reason: 'Failed to read the wallets: HTTP 500',
      });
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      expect(
        screen.getByText(/Couldn.t check your backup wallet/),
      ).toBeInTheDocument();
      expect(mockUseLogBackupSignerError).toHaveBeenLastCalledWith(
        'Failed to read the wallets: HTTP 500',
        'at login',
      );
    });

    it('shows no backup-signer warning before login, even when the backup signer is unreadable', () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue({
        state: 'error',
        reason: 'Failed to read the wallets: HTTP 500',
      });

      renderSetupWelcomeLogin();
      // Nothing to log before the user has logged in.
      expect(mockUseLogBackupSignerError).toHaveBeenLastCalledWith(
        null,
        'at login',
      );

      expect(
        screen.queryByText(/Couldn.t check your backup wallet/),
      ).not.toBeInTheDocument();
    });

    it('does not route while the backup signer is pending, then routes once it settles as needing a new backup', async () => {
      setupHooksNotInitialFunded();
      mockUseBackupSignerState.mockReturnValue({ state: 'pending' });
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      const { rerender } = renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      // Merely pending (not unreadable) shows no warning.
      expect(
        screen.queryByText(/Couldn.t check your backup wallet/),
      ).not.toBeInTheDocument();

      mockUseBackupSignerState.mockReturnValue({ state: 'needsNewBackup' });
      rerender(<SetupWelcomeLogin />);

      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
      });
      expect(mockGoto).not.toHaveBeenCalledWith(SETUP_SCREEN.FundYourAgent);
    });

    it('falls through to Main when isInitialFunded is undefined (store hydrating / legacy)', async () => {
      setupHooksInitialFundedUndefined();
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      await waitFor(() => {
        expect(mockGotoPage).toHaveBeenCalledWith(
          expect.stringContaining('Main'),
        );
      });

      expect(mockGoto).not.toHaveBeenCalledWith(
        expect.stringContaining('FundYourAgent'),
      );
    });
  });

  describe('account without a wallet', () => {
    beforeEach(() => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });
      mockGetWallets.mockResolvedValue([]);
    });

    it('creates the wallet instead of looking for agents', async () => {
      setupHooksInitialFunded();
      mockCreateFirstWallet.mockResolvedValue(undefined);
      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockCreateFirstWallet).toHaveBeenCalledWith('test-password');
      });
      expect(mockGotoPage).not.toHaveBeenCalled();
      expect(mockGetRecoverySeedPhrase).not.toHaveBeenCalled();
    });

    it('waits for the saved settings first', async () => {
      mockUseStore.mockReturnValue({ storeState: undefined });
      const { rerender } = renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));
      await waitFor(() => expect(mockGetWallets).toHaveBeenCalled());
      await act(async () => {});
      expect(mockCreateFirstWallet).not.toHaveBeenCalled();

      mockUseStore.mockReturnValue({ storeState: {} });
      rerender(<SetupWelcomeLogin />);
      expect(mockCreateFirstWallet.mock.calls).toEqual([['test-password']]);
    });

    it('creates none when the wallets could not be read, and logs why', async () => {
      mockGetWallets.mockRejectedValue(new Error('Failed to fetch wallets'));
      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockMessageError).toHaveBeenCalledWith(
          'Failed to fetch wallets',
        );
      });
      expect(mockLogToElectron).toHaveBeenCalledWith(
        'Reading the wallets at sign in failed: Error: Failed to fetch wallets',
      );
      expect(mockCreateFirstWallet).not.toHaveBeenCalled();
      expect(mockSetUserLoggedIn).not.toHaveBeenCalled();
    });

    it('shows why the wallet could not be created, and lets the user try again', async () => {
      mockCreateFirstWallet.mockRejectedValueOnce(
        new Error('Failed to create EOA'),
      );
      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockMessageError).toHaveBeenCalledWith('Failed to create EOA');
      });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue/i })).toBeEnabled();
      });
      fireEvent.submit(screen.getByTestId('login-form'));
      await waitFor(() => {
        expect(mockCreateFirstWallet).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('unreadable agents', () => {
    const logIn = async () => {
      mockLoginAccount.mockResolvedValue({ message: 'ok' });
      const view = renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));
      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });
      return view;
    };
    const unreadableAgent = {
      serviceConfigId: 'cfg-2',
      reason: 'technicalIssue',
      agentType: null,
    };

    it.each(['0xbackup', undefined])(
      'opens the main page, not setup, when no agent can be read (backup wallet: %s)',
      async (backupSignerAddress) => {
        setupHooksNotInitialFunded();
        mockUseBackupSignerState.mockReturnValue(
          signerState(backupSignerAddress),
        );
        mockUseServices.mockReturnValue({
          ...mockUseServices(),
          services: [],
          selectedService: undefined,
          unreadableAgents: [unreadableAgent],
          selectedUnreadableAgent: unreadableAgent,
        });
        await logIn();

        await waitFor(() => {
          expect(mockGotoPage).toHaveBeenCalledWith(PAGES.Main);
        });
        expect(mockGoto).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['which agents can be read', { services: [] }],
      ['the agents', { unreadableAgents: [] }],
    ])('waits to hear %s before going to setup', async (_, known) => {
      setupHooksNotInitialFunded();
      mockUseServices.mockReturnValue({
        ...mockUseServices(),
        services: undefined,
        selectedService: undefined,
        ...known,
      });
      const { rerender } = await logIn();
      expect(mockGoto).not.toHaveBeenCalled();
      expect(mockGotoPage).not.toHaveBeenCalled();

      mockUseServices.mockReturnValue({
        ...mockUseServices(),
        services: [],
        unreadableAgents: [],
      });
      rerender(<SetupWelcomeLogin />);
      await waitFor(() => {
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding);
      });
    });
  });

  it('waits for an agent to be selected when there is one', async () => {
    setupHooksInitialFunded();
    mockUseServices.mockReturnValue({
      ...mockUseServices(),
      selectedService: undefined,
      unreadableAgents: [],
    });
    mockLoginAccount.mockResolvedValue({ message: 'ok' });
    renderSetupWelcomeLogin();
    fireEvent.submit(screen.getByTestId('login-form'));
    await waitFor(() => {
      expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
    });

    expect(mockGotoPage).not.toHaveBeenCalled();
    expect(mockGoto).not.toHaveBeenCalled();
  });

  describe('store hydration gate', () => {
    it('does not navigate when storeState is undefined (pearl store not yet hydrated)', async () => {
      setupHooksStoreNotHydrated();
      mockLoginAccount.mockResolvedValue({ message: 'ok' });

      renderSetupWelcomeLogin();
      fireEvent.submit(screen.getByTestId('login-form'));

      await waitFor(() => {
        expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
      });

      // isApplicationReady is false because storeState === undefined,
      // so no navigation should fire even though canNavigate=true and
      // isServicesFetched=true.
      expect(mockGotoPage).not.toHaveBeenCalled();
      expect(mockGoto).not.toHaveBeenCalled();
    });
  });
});

describe('SetupWelcome', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupHooksApplicationNotReady();
    mockGetAccount.mockResolvedValue({ status: 'ready' });
    mockGetPasswordLimiterStatus.mockResolvedValue({
      state: 'open',
      retry_after: null,
    });
    mockSharedContext = {
      isAccountRecoveryStatusLoading: true,
      hasActiveRecoverySwap: false,
    };
  });

  const settleRecoveryStatus = () => {
    mockSharedContext = {
      isAccountRecoveryStatusLoading: false,
      hasActiveRecoverySwap: false,
    };
  };

  it('shows the shared loading spinner while the account status loads (row 51)', () => {
    renderSetupWelcome();

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('pads the card 32px on every side outside the create state (row 208a)', () => {
    renderSetupWelcome();

    expect(screen.getByTestId('welcome-card')).toHaveStyle({ padding: '32px' });
  });

  it('draws the Pearl robot at 56 x 56 (row 208b)', () => {
    renderSetupWelcome();

    const robot = screen.getByAltText('Onboarding Pearl');
    expect(robot).toHaveAttribute('width', '56');
    expect(robot).toHaveAttribute('height', '56');
  });

  it('pads the create-state card 32px with 24px at the bottom (row 208a)', async () => {
    settleRecoveryStatus();
    mockGetAccount.mockResolvedValue({ status: 'none' });
    renderSetupWelcome();

    expect(
      await screen.findByTestId('setup-welcome-create'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('welcome-card')).toHaveStyle({
      padding: '32px 32px 24px',
    });
  });

  it('clears the saved data once for a new account, after it has loaded', async () => {
    settleRecoveryStatus();
    mockGetAccount.mockResolvedValue({ status: 'none' });
    mockUseStore.mockReturnValue({ storeState: undefined });
    const { rerender } = renderSetupWelcome();
    await act(async () => {});
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(mockStoreClear).not.toHaveBeenCalled();

    mockUseStore.mockReturnValue({ storeState: {} });
    rerender(<SetupWelcome />);
    expect(screen.getByTestId('setup-welcome-create')).toBeInTheDocument();
    mockUseStore.mockReturnValue({ storeState: { autoRun: {} } });
    rerender(<SetupWelcome />);
    expect(mockStoreClear).toHaveBeenCalledTimes(1);
  });

  const MISSING_TEXT =
    'The file with your account details is missing. Quit Pearl and open it again. If you see this message again, contact Valory support at support@valory.zendesk.com.';
  const NOT_CHECKED_TEXT =
    "Pearl couldn't check your account. Quit Pearl and open it again. If you see this message again, contact Valory support at support@valory.zendesk.com.";

  it('says that the account file is missing, without clearing the saved data', async () => {
    settleRecoveryStatus();
    mockGetAccount.mockResolvedValue({ status: 'missing' });
    renderSetupWelcome();

    expect(await screen.findByText(MISSING_TEXT)).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't Read Your Pearl Account"),
    ).toBeInTheDocument();
    expect(mockStoreClear).not.toHaveBeenCalled();
  });

  it.each(['none', 'missing'])(
    'keeps loading, and clears nothing, before the recovery status is known (%s)',
    async (status) => {
      mockGetAccount.mockResolvedValue({ status });
      renderSetupWelcome();
      await act(async () => {});
      expect(
        screen.getByRole('status', { name: 'Loading' }),
      ).toBeInTheDocument();
      expect(mockStoreClear).not.toHaveBeenCalled();
    },
  );

  it('shows an unfinished recovery over a missing account file', async () => {
    mockSharedContext = {
      isAccountRecoveryStatusLoading: false,
      hasActiveRecoverySwap: true,
    };
    mockGetAccount.mockResolvedValue({ status: 'missing' });
    renderSetupWelcome();
    await act(async () => {});
    expect(
      screen.getByText(/Account recovery was in progress/),
    ).toBeInTheDocument();
    expect(screen.queryByText(MISSING_TEXT)).not.toBeInTheDocument();
  });

  it('shows a missing account file over settings that never loaded', async () => {
    settleRecoveryStatus();
    mockGetAccount.mockResolvedValue({ status: 'missing' });
    mockUseStore.mockReturnValue({
      storeState: undefined,
      isStoreFailed: true,
    });
    renderSetupWelcome();
    expect(await screen.findByText(MISSING_TEXT)).toBeInTheDocument();
  });

  it.each(['none', 'ready'])(
    'says that the account could not be checked when the settings never loaded (%s)',
    async (status) => {
      settleRecoveryStatus();
      mockGetAccount.mockResolvedValue({ status });
      mockUseStore.mockReturnValue({
        storeState: undefined,
        isStoreFailed: true,
      });
      renderSetupWelcome();

      expect(await screen.findByText(NOT_CHECKED_TEXT)).toBeInTheDocument();
      expect(mockStoreClear).not.toHaveBeenCalled();
    },
  );

  describe('with a failing account check', () => {
    let consoleSpy: jest.SpyInstance;
    beforeEach(() => {
      jest.useFakeTimers();
      consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      settleRecoveryStatus();
    });
    afterEach(() => {
      consoleSpy.mockRestore();
      jest.useRealTimers();
    });
    const wait = (ms: number) =>
      act(() => jest.advanceTimersByTimeAsync(ms) as Promise<unknown>);

    it('goes on when the check works within 30 seconds', async () => {
      mockGetAccount
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValue({ status: 'ready' });
      renderSetupWelcome();
      await wait(0);
      expect(screen.queryByTestId('login-form')).not.toBeInTheDocument();
      await wait(3_000);
      expect(screen.getByTestId('login-form')).toBeInTheDocument();
    });

    it('keeps loading after it while the recovery status is not known', async () => {
      mockSharedContext = {
        isAccountRecoveryStatusLoading: true,
        hasActiveRecoverySwap: false,
      };
      mockGetAccount.mockRejectedValue(new Error('down'));
      renderSetupWelcome();
      await wait(30_000);
      expect(
        screen.getByRole('status', { name: 'Loading' }),
      ).toBeInTheDocument();
    });

    it('says so after 30 seconds when it keeps failing, and logs why', async () => {
      mockGetAccount.mockRejectedValue(new Error('down'));
      renderSetupWelcome();
      await wait(29_999);
      expect(screen.queryByText(NOT_CHECKED_TEXT)).not.toBeInTheDocument();
      await wait(1);
      expect(screen.getByText(NOT_CHECKED_TEXT)).toBeInTheDocument();
      expect(mockStoreClear).not.toHaveBeenCalled();
      const logged = mockLogToElectron.mock.calls.map(([message]) => message);
      expect(logged[0]).toBe('Account check failed: Error: down');
      expect(logged.at(-1)).toBe(
        'Account check given up: Error: No success within 30000 ms',
      );
    });

    it('gives the check 30 more seconds when the connection changes', async () => {
      mockUseOnlineStatusContext.mockReturnValue({ isOnline: false });
      mockGetAccount.mockRejectedValue(new Error('down'));
      const { rerender } = renderSetupWelcome();
      await wait(20_000);

      mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
      rerender(<SetupWelcome />);
      await wait(29_999);
      expect(screen.queryByText(NOT_CHECKED_TEXT)).not.toBeInTheDocument();
      await wait(1);
      expect(screen.getByText(NOT_CHECKED_TEXT)).toBeInTheDocument();
    });

    it('keeps sign in open when a later check fails', async () => {
      mockGetAccount.mockResolvedValue({ status: 'ready' });
      const { rerender } = renderSetupWelcome();
      await wait(0);

      mockUseOnlineStatusContext.mockReturnValue({ isOnline: false });
      mockGetAccount.mockRejectedValue(new Error('down'));
      rerender(<SetupWelcome />);
      await wait(30_000);
      expect(screen.getByTestId('login-form')).toBeInTheDocument();
    });

    it('checks again once the connection is back', async () => {
      mockUseOnlineStatusContext.mockReturnValue({ isOnline: false });
      mockGetAccount.mockRejectedValue(new Error('down'));
      const { rerender } = renderSetupWelcome();
      await wait(30_000);
      expect(screen.getByText(NOT_CHECKED_TEXT)).toBeInTheDocument();

      mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
      mockGetAccount.mockResolvedValue({ status: 'ready' });
      rerender(<SetupWelcome />);
      await wait(0);
      expect(screen.getByTestId('login-form')).toBeInTheDocument();
    });
  });

  it('keeps sign in open while the recovery status loads after a reconnect, then shows an unfinished recovery', async () => {
    settleRecoveryStatus();
    mockUseOnlineStatusContext.mockReturnValue({ isOnline: false });
    mockGetAccount.mockResolvedValue({ status: 'ready' });
    const { rerender } = renderSetupWelcome();
    const form = await screen.findByTestId('login-form');

    mockUseOnlineStatusContext.mockReturnValue({ isOnline: true });
    mockSharedContext = {
      isAccountRecoveryStatusLoading: true,
      hasActiveRecoverySwap: false,
    };
    rerender(<SetupWelcome />);
    await act(async () => {});
    expect(screen.getByTestId('login-form')).toBe(form);

    mockSharedContext = {
      isAccountRecoveryStatusLoading: false,
      hasActiveRecoverySwap: true,
    };
    rerender(<SetupWelcome />);
    expect(
      screen.getByText(/Account recovery was in progress/),
    ).toBeInTheDocument();
  });

  it('sets the unfinished recovery message as secondary text 24px under the robot (row 208k)', () => {
    mockSharedContext = {
      isAccountRecoveryStatusLoading: false,
      hasActiveRecoverySwap: true,
    };
    renderSetupWelcome();

    const text = screen.getByText(/Account recovery was in progress/);
    expect(text).toHaveAttribute('data-text-type', 'secondary');
    expect(text.parentElement).toHaveClass('mt-24', 'text-center');
  });
});
