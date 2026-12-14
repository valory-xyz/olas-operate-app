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
import { OnboardingSurveyTimingClassifier } from '@/components/OnboardingSurvey/TimingClassifier';
import { mainTheme } from '@/constants';
import { AutoRunProvider } from '@/context/AutoRunProvider/AutoRunProvider';
import { BalanceProvider } from '@/context/BalanceProvider/BalanceProvider';
import { BalancesAndRefillRequirementsProvider } from '@/context/BalancesAndRefillRequirementsProvider/BalancesAndRefillRequirementsProvider';
import { ElectronApiProvider } from '@/context/ElectronApiProvider';
import { MasterWalletProvider } from '@/context/MasterWalletProvider';
import { MessageProvider } from '@/context/MessageProvider';
import { OnlineStatusProvider } from '@/context/OnlineStatusProvider';
import { OnRampProvider } from '@/context/OnRampProvider';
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

/** This document's CSP nonce, for the styles antd and styled-components inject. */
const cspNonce = readCspNonce();
if (cspNonce) {
  // webpack stamps its chunk scripts, and styled-components its styles, with this.
  __webpack_nonce__ = cspNonce;
}

/** Child-window routes: they never call the middleware, so they mount none of its providers. */
const POPUP_ROUTES = new Set(['/onramp', '/web3auth', '/web3auth-swap-owner']);

type ProviderStack = (page: ReactNode) => ReactNode;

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
                      <AutoRunProvider>
                        <SetupProvider>
                          <SettingsProvider>
                            <MessageProvider>
                              <SharedProvider>
                                <OnRampProvider>
                                  <PearlWalletProvider>
                                    <SupportModalProvider>
                                      <OnboardingSurveyTimingClassifier />
                                      <CompleteSetupFromFundingRuns />
                                      <EndStoppedConnectRuns />
                                      {page}
                                    </SupportModalProvider>
                                  </PearlWalletProvider>
                                </OnRampProvider>
                              </SharedProvider>
                            </MessageProvider>
                          </SettingsProvider>
                        </SetupProvider>
                      </AutoRunProvider>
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

  const { nextLogError, logEvent } = useElectronApi();

  useGlobalErrorHandlers(nextLogError);
  useCspViolationLogger(logEvent);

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
              POPUP_ROUTES.has(props.router.pathname)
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
