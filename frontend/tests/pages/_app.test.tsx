import { render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import NextApp from 'next/app';
import { act } from 'react';
import { useIsClient } from 'usehooks-ts';

import { useCspViolationLogger } from '../../hooks/useCspViolationLogger';
import { useElectronApi } from '../../hooks/useElectronApi';
import { useGlobalErrorHandlers } from '../../hooks/useGlobalErrorHandlers';

// Mock styles
jest.mock('../../styles/globals.scss', () => ({}));

// Mock hooks
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: jest.fn(() => ({ nextLogError: jest.fn() })),
}));
jest.mock('../../hooks/useGlobalErrorHandlers', () => ({
  useGlobalErrorHandlers: jest.fn(),
}));
jest.mock('../../hooks/useCspViolationLogger', () => ({
  useCspViolationLogger: jest.fn(),
}));
jest.mock('usehooks-ts', () => ({
  ...jest.requireActual('usehooks-ts'),
  useIsClient: jest.fn(() => true),
}));

jest.mock('../../constants', () => ({
  mainTheme: jest.requireActual('../../constants/theme/theme').mainTheme,
  isPopupRoute: jest.requireActual('../../constants/pages').isPopupRoute,
}));

// Mock ErrorBoundary
jest.mock('../../components/ErrorBoundary', () => ({
  __esModule: true,
  default: ({
    children,
    logger,
  }: {
    children: React.ReactNode;
    logger?: unknown;
  }) => (
    <div data-testid="error-boundary" data-has-logger={String(!!logger)}>
      {children}
    </div>
  ),
}));

// Mock Layout
jest.mock('../../components/Layout', () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}));

// Mock all providers as passthrough wrappers
jest.mock('../../context/ElectronApiProvider', () => ({
  ElectronApiProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="electron-api-provider">{children}</div>
  ),
}));
jest.mock('../../context/OnlineStatusProvider', () => ({
  OnlineStatusProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="online-status-provider">{children}</div>
  ),
}));
jest.mock('../../context/StoreProvider', () => ({
  StoreProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="store-provider">{children}</div>
  ),
}));
jest.mock('../../context/PageStateProvider', () => ({
  PageStateProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="page-state-provider">{children}</div>
  ),
}));
jest.mock('../../context/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="services-provider">{children}</div>
  ),
}));
jest.mock('../../context/MasterWalletProvider', () => ({
  MasterWalletProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="master-wallet-provider">{children}</div>
  ),
}));
jest.mock('../../context/StakingProgramProvider', () => ({
  StakingProgramProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="staking-program-provider">{children}</div>
  ),
}));
jest.mock('../../context/StakingContractDetailsProvider', () => ({
  StakingContractDetailsProvider: ({
    children,
  }: {
    children: React.ReactNode;
  }) => <div data-testid="staking-contract-details-provider">{children}</div>,
}));
jest.mock('../../context/RewardProvider', () => ({
  RewardProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="reward-provider">{children}</div>
  ),
}));
jest.mock('../../context/BalanceProvider/BalanceProvider', () => ({
  BalanceProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="balance-provider">{children}</div>
  ),
}));
jest.mock(
  '../../context/BalancesAndRefillRequirementsProvider/BalancesAndRefillRequirementsProvider',
  () => ({
    BalancesAndRefillRequirementsProvider: ({
      children,
    }: {
      children: React.ReactNode;
    }) => (
      <div data-testid="balances-and-refill-requirements-provider">
        {children}
      </div>
    ),
  }),
);
jest.mock('../../context/AutoRunHoldProvider', () => ({
  AutoRunHoldProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="auto-run-hold-provider">{children}</div>
  ),
}));
jest.mock('../../context/AutoRunProvider/AutoRunProvider', () => ({
  AutoRunProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="auto-run-provider">{children}</div>
  ),
}));
jest.mock('../../context/SetupProvider', () => ({
  SetupProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="setup-provider">{children}</div>
  ),
}));
jest.mock('../../context/SettingsProvider', () => ({
  SettingsProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="settings-provider">{children}</div>
  ),
}));
jest.mock('../../context/MessageProvider', () => ({
  MessageProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="message-provider">{children}</div>
  ),
}));
jest.mock('../../context/SharedProvider/SharedProvider', () => ({
  SharedProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="shared-provider">{children}</div>
  ),
}));
jest.mock('../../context/PearlWalletProvider', () => ({
  PearlWalletProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pearl-wallet-provider">{children}</div>
  ),
}));
jest.mock('../../context/SupportModalProvider', () => ({
  SupportModalProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="support-modal-provider">{children}</div>
  ),
}));
jest.mock('../../components/OnboardingSurvey/TimingClassifier', () => ({
  OnboardingSurveyTimingClassifier: () => null,
}));
jest.mock('../../components/LegacyTabWelcome/Audience', () => ({
  LegacyTabWelcomeAudience: () => (
    <div data-testid="legacy-tab-welcome-audience" />
  ),
}));
jest.mock('../../components/ConnectRuns/EndStoppedConnectRuns', () => ({
  EndStoppedConnectRuns: () => <div data-testid="end-stopped-connect-runs" />,
}));
jest.mock('../../components/FundingFlow/CompleteSetupFromFundingRuns', () => ({
  CompleteSetupFromFundingRuns: () => (
    <div data-testid="complete-setup-from-funding-runs" />
  ),
}));

const mockUseElectronApi = useElectronApi as jest.MockedFunction<
  typeof useElectronApi
>;
const mockUseGlobalErrorHandlers =
  useGlobalErrorHandlers as jest.MockedFunction<typeof useGlobalErrorHandlers>;

// _app reads the document's CSP nonce when it loads, as `_document` renders it.
const CSP_NONCE = 'document-nonce';
document.head.innerHTML = `<meta property="csp-nonce" content="${CSP_NONCE}">`;
const globalWithNonce = globalThis as { __webpack_nonce__?: string };
globalWithNonce.__webpack_nonce__ = undefined;

// Must import after mocks are set up
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { default: AppRoot } = require('../../pages/_app');

const MockComponent = () => (
  <div data-testid="page-component">Page Content</div>
);

const createMockRouter = () => ({
  route: '/',
  pathname: '/',
  query: {},
  asPath: '/',
  basePath: '',
  isLocaleDomain: false,
  push: jest.fn(),
  replace: jest.fn(),
  reload: jest.fn(),
  back: jest.fn(),
  forward: jest.fn(),
  prefetch: jest.fn(() => Promise.resolve()),
  beforePopState: jest.fn(),
  events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
  isFallback: false,
  isReady: true,
  isPreview: false,
});

const defaultAppProps = {
  Component: MockComponent,
  pageProps: {},
  router: createMockRouter(),
};

describe('AppRoot (_app)', () => {
  const mockNextLogError = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseElectronApi.mockReturnValue({
      nextLogError: mockNextLogError,
    });
  });

  it('gives static message calls the app theme (rows 34, 30b, 69a-69d)', async () => {
    act(() => {
      message.success('Saved');
    });

    const content = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(
        '.ant-message-notice-content',
      );
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const holder = document.querySelector<HTMLElement>('.ant-message');
    const icon = document.querySelector<HTMLElement>(
      '.ant-message-success > .anticon',
    );

    expect(getComputedStyle(holder as HTMLElement)).toMatchObject({
      fontFamily: 'Inter',
      fontSize: '14px',
    });
    expect(getComputedStyle(content).padding).toBe('9px 12px');
    expect(getComputedStyle(content).boxShadow).toContain(
      '0 3px 6px 0 rgba(115, 132, 156, 0.15)',
    );
    expect(getComputedStyle(icon as HTMLElement)).toMatchObject({
      color: 'rgb(40, 184, 88)',
      fontSize: '16px',
    });

    act(() => {
      message.destroy();
    });
  });

  it('renders child Component after mount', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    expect(screen.getByTestId('page-component')).toBeInTheDocument();
    expect(screen.getByText('Page Content')).toBeInTheDocument();
  });

  it('renders no page content until it runs in the browser', async () => {
    (useIsClient as jest.Mock).mockReturnValueOnce(false);

    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    expect(screen.queryByTestId('page-component')).not.toBeInTheDocument();
    expect(screen.queryByTestId('layout')).not.toBeInTheDocument();
    expect(screen.getByTestId('electron-api-provider')).toBeInTheDocument();
  });

  it('logs report-only CSP violations', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    expect(useCspViolationLogger).toHaveBeenCalled();
  });

  it('mounts CompleteSetupFromFundingRuns at the root, outside the page', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const setupCompletion = screen.getByTestId(
      'complete-setup-from-funding-runs',
    );
    expect(setupCompletion).toBeInTheDocument();
    expect(screen.getByTestId('support-modal-provider')).toContainElement(
      setupCompletion,
    );
    expect(screen.getByTestId('page-component')).not.toContainElement(
      setupCompletion,
    );
  });

  it('mounts EndStoppedConnectRuns at the root, so a run ends on any page', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const watcher = screen.getByTestId('end-stopped-connect-runs');
    expect(screen.getByTestId('support-modal-provider')).toContainElement(
      watcher,
    );
    expect(screen.getByTestId('page-component')).not.toContainElement(watcher);
  });

  it('decides the Legacy tab welcome audience at the root, outside the page', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const audience = screen.getByTestId('legacy-tab-welcome-audience');
    expect(screen.getByTestId('support-modal-provider')).toContainElement(
      audience,
    );
    expect(screen.getByTestId('page-component')).not.toContainElement(audience);
  });

  it('calls useGlobalErrorHandlers with nextLogError', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    expect(mockUseGlobalErrorHandlers).toHaveBeenCalledWith(mockNextLogError);
  });

  it('passes logger prop to ErrorBoundary', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const errorBoundary = screen.getByTestId('error-boundary');
    expect(errorBoundary).toBeInTheDocument();
    expect(errorBoundary).toHaveAttribute('data-has-logger', 'true');
  });

  it('wraps content in ElectronApiProvider at the outermost level', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const electronApiProvider = screen.getByTestId('electron-api-provider');
    expect(electronApiProvider).toBeInTheDocument();
    // ElectronApiProvider should contain the error boundary
    expect(electronApiProvider).toContainElement(
      screen.getByTestId('error-boundary'),
    );
  });

  it('renders the full provider tree without errors', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    // Verify key providers in the tree are present
    expect(screen.getByTestId('electron-api-provider')).toBeInTheDocument();
    expect(screen.getByTestId('online-status-provider')).toBeInTheDocument();
    expect(screen.getByTestId('store-provider')).toBeInTheDocument();
    expect(screen.getByTestId('page-state-provider')).toBeInTheDocument();
    expect(screen.getByTestId('services-provider')).toBeInTheDocument();
    expect(screen.getByTestId('master-wallet-provider')).toBeInTheDocument();
    expect(screen.getByTestId('staking-program-provider')).toBeInTheDocument();
    expect(
      screen.getByTestId('staking-contract-details-provider'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('reward-provider')).toBeInTheDocument();
    expect(screen.getByTestId('balance-provider')).toBeInTheDocument();
    expect(
      screen.getByTestId('balances-and-refill-requirements-provider'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('auto-run-provider')).toBeInTheDocument();
    expect(screen.getByTestId('setup-provider')).toBeInTheDocument();
    expect(screen.getByTestId('settings-provider')).toBeInTheDocument();
    expect(screen.getByTestId('message-provider')).toBeInTheDocument();
    expect(screen.getByTestId('shared-provider')).toBeInTheDocument();
    expect(screen.getByTestId('pearl-wallet-provider')).toBeInTheDocument();
    expect(screen.getByTestId('support-modal-provider')).toBeInTheDocument();
    expect(screen.getByTestId('layout')).toBeInTheDocument();
    expect(screen.getByTestId('page-component')).toBeInTheDocument();
  });

  it('puts the Auto-run hold above Auto-run and the pages', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const hold = screen.getByTestId('auto-run-hold-provider');
    expect(hold).toContainElement(screen.getByTestId('auto-run-provider'));
    expect(hold).toContainElement(screen.getByTestId('page-component'));
  });

  it('wraps Component inside Layout', async () => {
    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    const layout = screen.getByTestId('layout');
    expect(layout).toContainElement(screen.getByTestId('page-component'));
  });

  it('passes pageProps to the child Component', async () => {
    const CustomComponent = (props: { greeting: string }) => (
      <div data-testid="custom-component">{props.greeting}</div>
    );

    const propsWithPageProps = {
      ...defaultAppProps,
      Component: CustomComponent,
      pageProps: { greeting: 'Hello World' },
    };

    await act(async () => {
      render(<AppRoot {...propsWithPageProps} />);
    });

    expect(screen.getByTestId('custom-component')).toHaveTextContent(
      'Hello World',
    );
  });

  it('handles nextLogError being undefined', async () => {
    mockUseElectronApi.mockReturnValue({
      nextLogError: undefined,
    });

    await act(async () => {
      render(<AppRoot {...defaultAppProps} />);
    });

    expect(mockUseGlobalErrorHandlers).toHaveBeenCalledWith(undefined);
    expect(screen.getByTestId('page-component')).toBeInTheDocument();
  });

  describe.each(['/web3auth', '/web3auth-swap-owner'])(
    'popup route %s',
    (pathname) => {
      const popupProps = {
        ...defaultAppProps,
        router: { ...createMockRouter(), route: pathname, pathname },
      };

      it('renders the page inside Layout', async () => {
        await act(async () => {
          render(<AppRoot {...popupProps} />);
        });

        expect(screen.getByTestId('layout')).toContainElement(
          screen.getByTestId('page-component'),
        );
        expect(screen.getByTestId('error-boundary')).toHaveAttribute(
          'data-has-logger',
          'true',
        );
      });

      it('mounts no daemon-backed provider or background writer', async () => {
        await act(async () => {
          render(<AppRoot {...popupProps} />);
        });

        [
          'store-provider',
          'services-provider',
          'master-wallet-provider',
          'staking-program-provider',
          'staking-contract-details-provider',
          'reward-provider',
          'balance-provider',
          'balances-and-refill-requirements-provider',
          'auto-run-hold-provider',
          'auto-run-provider',
          'settings-provider',
          'shared-provider',
          'pearl-wallet-provider',
          'support-modal-provider',
          'complete-setup-from-funding-runs',
          'end-stopped-connect-runs',
          'legacy-tab-welcome-audience',
        ].forEach((testId) => {
          expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
        });
      });
    },
  );
});

describe('AppRoot (_app) under the CSP', () => {
  beforeEach(() => {
    mockUseElectronApi.mockReturnValue({ nextLogError: jest.fn() });
  });

  it('style tags carry the nonce', async () => {
    /* eslint-disable @typescript-eslint/no-var-requires */
    const { Button } = require('antd');
    const styled = require('styled-components').default;
    /* eslint-enable @typescript-eslint/no-var-requires */
    const Panel = styled.div`
      padding: 8px;
    `;
    const StyledPage = () => (
      <Panel>
        <Button type="primary">Continue</Button>
      </Panel>
    );

    await act(async () => {
      render(<AppRoot {...defaultAppProps} Component={StyledPage} />);
    });

    const styleTags = Array.from(document.querySelectorAll('style'));
    expect(styleTags.length).toBeGreaterThan(1);
    styleTags.forEach((styleTag) => {
      expect(styleTag.getAttribute('nonce')).toBe(CSP_NONCE);
    });
  });

  it('hands the nonce to webpack for the scripts it loads', () => {
    expect(globalWithNonce.__webpack_nonce__).toBe(CSP_NONCE);
  });

  it('renders every page per request, so each document gets its own nonce', async () => {
    const appInitialProps = { pageProps: { from: 'page' } };
    const getInitialProps = jest
      .spyOn(NextApp, 'getInitialProps')
      .mockResolvedValue(appInitialProps);
    const context = { Component: MockComponent, ctx: {} };

    await expect(AppRoot.getInitialProps(context)).resolves.toBe(
      appInitialProps,
    );
    expect(getInitialProps).toHaveBeenCalledWith(context);
    getInitialProps.mockRestore();
  });
});
