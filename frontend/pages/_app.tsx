import '../styles/globals.scss';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import type { AppProps } from 'next/app';
import { useEffect, useState } from 'react';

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
import { useElectronApi } from '@/hooks/useElectronApi';
import { useGlobalErrorHandlers } from '@/hooks/useGlobalErrorHandlers';

const queryClient = new QueryClient();

/** Child-window routes: they never call the middleware, so they mount none of its providers. */
const POPUP_ROUTES = new Set(['/onramp', '/web3auth', '/web3auth-swap-owner']);

const useIsMounted = () => {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);
  return isMounted;
};

function PopupApp({ Component, pageProps }: AppProps) {
  const isMounted = useIsMounted();
  const { nextLogError } = useElectronApi();

  useGlobalErrorHandlers(nextLogError);

  return (
    <ErrorBoundary logger={nextLogError}>
      <OnlineStatusProvider>
        <PageStateProvider>
          <SetupProvider>
            {isMounted ? (
              <Layout>
                <Component {...pageProps} />
              </Layout>
            ) : null}
          </SetupProvider>
        </PageStateProvider>
      </OnlineStatusProvider>
    </ErrorBoundary>
  );
}

function App({ Component, pageProps }: AppProps) {
  const isMounted = useIsMounted();

  const { nextLogError } = useElectronApi();

  useGlobalErrorHandlers(nextLogError);

  return (
    <ErrorBoundary logger={nextLogError}>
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
                                          {isMounted ? (
                                            <Layout>
                                              <Component {...pageProps} />
                                            </Layout>
                                          ) : null}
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
    </ErrorBoundary>
  );
}

export default function AppRoot(props: AppProps) {
  return (
    <ElectronApiProvider>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider theme={mainTheme}>
          {POPUP_ROUTES.has(props.router.pathname) ? (
            <PopupApp {...props} />
          ) : (
            <App {...props} />
          )}
        </ConfigProvider>
      </QueryClientProvider>
    </ElectronApiProvider>
  );
}
