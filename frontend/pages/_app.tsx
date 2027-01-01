import '../styles/globals.scss';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import NextApp, { AppContext, type AppProps } from 'next/app';
import { ReactNode } from 'react';
import { useIsClient } from 'usehooks-ts';

import { EndStoppedConnectRuns } from '@/components/ConnectRuns/EndStoppedConnectRuns';
import ErrorBoundary from '@/components/ErrorBoundary';
import { CompleteSetupFromFundingRuns } from '@/components/FundingFlow/CompleteSetupFromFundingRuns';
import { Layout } from '@/components/Layout';
import { LegacyTabWelcomeAudience } from '@/components/LegacyTabWelcome/Audience';
import { OnboardingSurveyTimingClassifier } from '@/components/OnboardingSurvey/TimingClassifier';
import { isPopupRoute, mainTheme } from '@/constants';
import { AutoRunHoldProvider } from '@/context/AutoRunHoldProvider';
import { AutoRunProvider } from '@/context/AutoRunProvider/AutoRunProvider';
import { BalanceProvider } from '@/context/BalanceProvider/BalanceProvider';
import { BalancesAndRefillRequirementsProvider } from '@/context/BalancesAndRefillRequirementsProvider/BalancesAndRefillRequirementsProvider';
import { ElectronApiProvider } from '@/context/ElectronApiProvider';
import { MasterWalletProvider } from '@/context/MasterWalletProvider';
import { MessageProvider } from '@/context/MessageProvider';
import { OnlineStatusProvider } from '@/context/OnlineStatusProvider';
import { PageStateProvider } from '@/context/PageStateProvider';
import { PearlWalletProvider } from '@/context/PearlWalletProvider';
import { RewardProvider } from '@/context/RewardProvider';
import { ServicesProvider } from '@/context/ServicesProvider';
import { SettingsProvider } from '@/context/SettingsProvider';
import { SetupProvider } from '@/context/SetupProvider';
import { SharedProvider } from '@/context/SharedProvider/SharedProvider';
import { StakingContractDetailsProvider } from '@/context/StakingContractDetailsProvider';
import { StakingProgramProvider } from '@/context/StakingProgramProvider';
import { StoreProvider } from '@/context/StoreProvider';
import { SupportModalProvider } from '@/context/SupportModalProvider';
import { useCspViolationLogger } from '@/hooks/useCspViolationLogger';
import { useElectronApi } from '@/hooks/useElectronApi';
import { useGlobalErrorHandlers } from '@/hooks/useGlobalErrorHandlers';
import { readCspNonce } from '@/utils/contentSecurityPolicy';

declare let __webpack_nonce__: string | undefined;

const queryClient = new QueryClient();

/** Nonce for the tags antd, styled-components and webpack inject. */
const cspNonce = readCspNonce();
if (cspNonce) __webpack_nonce__ = cspNonce;

// Static `message` calls render outside the app tree, so they need the theme handed to them.
ConfigProvider.config({
  holderRender: (children) => (
    <ConfigProvider theme={mainTheme} csp={{ nonce: cspNonce }}>
      {children}
    </ConfigProvider>
  ),
});

type ProviderStack = (page: ReactNode) => ReactNode;

/** Child windows never call the daemon, so they mount none of its providers. */
const popupProviders: ProviderStack = (page) => (
  <OnlineStatusProvider>
    <PageStateProvider>
      <SetupProvider>{page}</SetupProvider>
    </PageStateProvider>
  </OnlineStatusProvider>
);

const mainProviders: ProviderStack = (page) => (
  <OnlineStatusProvider>
    <StoreProvider>
      <PageStateProvider>
        <ServicesProvider>
          <MasterWalletProvider>
            <StakingProgramProvider>
              <StakingContractDetailsProvider>
                <RewardProvider>
                  <BalanceProvider>
                    <BalancesAndRefillRequirementsProvider>
                      <AutoRunHoldProvider>
                        <AutoRunProvider>
                          <SetupProvider>
                            <SettingsProvider>
                              <MessageProvider>
                                <SharedProvider>
                                  <PearlWalletProvider>
                                    <SupportModalProvider>
                                      <OnboardingSurveyTimingClassifier />
                                      <LegacyTabWelcomeAudience />
                                      <CompleteSetupFromFundingRuns />
                                      <EndStoppedConnectRuns />
                                      {page}
                                    </SupportModalProvider>
                                  </PearlWalletProvider>
                                </SharedProvider>
                              </MessageProvider>
                            </SettingsProvider>
                          </SetupProvider>
                        </AutoRunProvider>
                      </AutoRunHoldProvider>
                    </BalancesAndRefillRequirementsProvider>
                  </BalanceProvider>
                </RewardProvider>
              </StakingContractDetailsProvider>
            </StakingProgramProvider>
          </MasterWalletProvider>
        </ServicesProvider>
      </PageStateProvider>
    </StoreProvider>
  </OnlineStatusProvider>
);

function App({
  Component,
  pageProps,
  withProviders,
}: AppProps & { withProviders: ProviderStack }) {
  const isClient = useIsClient();

  const { nextLogError } = useElectronApi();

  useGlobalErrorHandlers(nextLogError);
  useCspViolationLogger();

  return (
    <ErrorBoundary logger={nextLogError}>
      {withProviders(
        isClient ? (
          <Layout>
            <Component {...pageProps} />
          </Layout>
        ) : null,
      )}
    </ErrorBoundary>
  );
}

export default function AppRoot(props: AppProps) {
  return (
    <ElectronApiProvider>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider theme={mainTheme} csp={{ nonce: cspNonce }}>
          <App
            {...props}
            withProviders={
              isPopupRoute(props.router.pathname)
                ? popupProviders
                : mainProviders
            }
          />
        </ConfigProvider>
      </QueryClientProvider>
    </ElectronApiProvider>
  );
}

/** Renders every page per request, so each document gets its own CSP nonce. */
AppRoot.getInitialProps = (context: AppContext) =>
  NextApp.getInitialProps(context);
