import { Button, Card, Flex, Form, Input, Typography } from 'antd';
import Image from 'next/image';
import {
  MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { PAGES, SETUP_SCREEN } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import {
  useAccountCheck,
  useBackupSignerState,
  useCreateFirstWallet,
  useElectronApi,
  useIsInitiallyFunded,
  useLogBackupSignerError,
  useMnemonicExists,
  useOnlineStatusContext,
  usePageState,
  usePasswordLimiter,
  useServices,
  useSetup,
  useSharedContext,
  useStore,
} from '@/hooks';
import { AccountService } from '@/service/Account';
import { WalletService } from '@/service/Wallet';
import { asEvmChainId, getErrorMessage, matchesAgentConfig } from '@/utils';
import { logToElectron } from '@/utils/electronWindow';
import { PasswordAttemptsError } from '@/utils/error';

import { ContentTransition, LoadingSpinner } from '../ui';
import { FormFlex } from '../ui/FormFlex';
import { FormLabel } from '../ui/Typography';
import { AccountUnreadable } from './AccountUnreadable';
import { BackupSignerUnavailableAlert } from './BackupSignerUnavailable';
import { SetupWelcomeCreate } from './SetupWelcomeCreate';

const { Title, Text } = Typography;

type UseSetupNavigationProps = {
  canNavigate: boolean;
  setIsLoggingIn: (loading: boolean) => void;
  /** The password just used to log in; read once, by the routing decision, then dropped. */
  loginPasswordRef: MutableRefObject<string | null>;
};

const useSetupNavigation = ({
  canNavigate,
  setIsLoggingIn,
  loginPasswordRef,
}: UseSetupNavigationProps) => {
  const { goto, setPassword, setIsReplacingBackup } = useSetup();
  const { goto: gotoPage } = usePageState();
  const { isOnline } = useOnlineStatusContext();
  const {
    selectedService,
    selectedAgentConfig,
    services,
    unreadableAgents,
    selectedUnreadableAgent,
    isFetched: isServicesFetched,
  } = useServices();
  const { isInitialFunded } = useIsInitiallyFunded();
  const backupSigner = useBackupSignerState();
  // Routing on an unsettled (or unreadable) backup signer could skip or wrongly
  // repeat the backup step.
  const isBackupSignerUnsettled =
    backupSigner.state === 'pending' || backupSigner.state === 'error';
  const needsNewBackup = backupSigner.state === 'needsNewBackup';
  const backupSignerAddress =
    backupSigner.state === 'ready'
      ? backupSigner.backupSignerAddress
      : undefined;
  const { storeState } = useStore();

  const selectedServiceOrAgentChainId = selectedService?.home_chain
    ? asEvmChainId(selectedService?.home_chain)
    : selectedAgentConfig.evmHomeChainId;

  const isServiceCreatedForAgent = useMemo(() => {
    if (!isServicesFetched) return false;
    if (!services) return false;
    if (!selectedService) return false;
    if (!selectedAgentConfig) return false;

    return services.some((service) =>
      matchesAgentConfig(service, selectedAgentConfig),
    );
  }, [isServicesFetched, services, selectedService, selectedAgentConfig]);

  // `services` leaves out an agent that can't be read, so an empty one proves nothing alone.
  const areAgentsKnown =
    !!selectedService ||
    !!selectedUnreadableAgent ||
    (services?.length === 0 && unreadableAgents?.length === 0);

  const isApplicationReady = useMemo(() => {
    if (
      !isOnline ||
      !canNavigate ||
      !isServicesFetched ||
      !areAgentsKnown ||
      storeState === undefined ||
      isBackupSignerUnsettled
    )
      return false;
    return true;
  }, [
    canNavigate,
    isOnline,
    isServicesFetched,
    areAgentsKnown,
    storeState,
    isBackupSignerUnsettled,
  ]);

  const isBackupWalletNotSet = useMemo(() => {
    // An ignored Google/Apple pick with no Pearl Safe yet returns to the
    // backup step even when a service already exists.
    if (needsNewBackup) return true;
    // If no services are created and backup wallet is not set as well.
    return !services?.length && !backupSignerAddress;
  }, [needsNewBackup, services?.length, backupSignerAddress]);

  useEffect(() => {
    if (!isApplicationReady) return;
    setIsLoggingIn(false);

    if (!selectedAgentConfig) return;

    const loginPassword = loginPasswordRef.current;
    loginPasswordRef.current = null;

    if (selectedUnreadableAgent) {
      gotoPage(PAGES.Main);
      return;
    }

    if (isBackupWalletNotSet) {
      // Replacing an ignored Google/Apple pick: the new pick must replace the canonical
      // backup owner too, which needs the password (`useApplyBackupDuringSetup` clears it).
      if (needsNewBackup && loginPassword) {
        setPassword(loginPassword);
        setIsReplacingBackup(true);
      }
      goto(SETUP_SCREEN.SetupBackupSigner);
      return;
    }

    // If the agent is disabled then redirect to agent selection,
    // if the disabled agent was previously selected.
    if (!selectedAgentConfig.isAgentEnabled) {
      goto(SETUP_SCREEN.AgentOnboarding);
      return;
    }

    // If no service is created for the selected agent
    if (!isServiceCreatedForAgent) {
      window.console.log(
        `No service created for chain ${selectedServiceOrAgentChainId}`,
      );
      goto(SETUP_SCREEN.AgentOnboarding);
      return;
    }

    if (isInitialFunded === false) {
      goto(SETUP_SCREEN.FundYourAgent);
      return;
    }

    gotoPage(PAGES.Main);
  }, [
    goto,
    gotoPage,
    isApplicationReady,
    isBackupWalletNotSet,
    isInitialFunded,
    isServiceCreatedForAgent,
    loginPasswordRef,
    needsNewBackup,
    selectedAgentConfig,
    selectedServiceOrAgentChainId,
    selectedUnreadableAgent,
    setIsLoggingIn,
    setIsReplacingBackup,
    setPassword,
  ]);

  // Login waits on an unreadable backup signer; say why instead of spinning silently.
  const errorReason =
    canNavigate && backupSigner.state === 'error' ? backupSigner.reason : null;
  useLogBackupSignerError(errorReason, 'at login');
  return { isBackupSignerError: errorReason !== null };
};

const WelcomeBack = () => (
  <Flex vertical align="center" gap={12} style={{ margin: '24px 0 40px 0' }}>
    <Title level={3} className="m-0">
      Welcome Back to Pearl
    </Title>
    <Text type="secondary">Sign in to your account to proceed.</Text>
  </Flex>
);

const SetupLoader = () => (
  <Flex
    justify="center"
    align="center"
    style={{ height: 140, marginBottom: 32 }}
  >
    <LoadingSpinner />
  </Flex>
);

const RecoveryProcessInProgress = () => (
  <Flex justify="center" className="mt-24 text-center">
    <Text type="secondary">
      Account recovery was in progress but could not be completed. Please open a
      support ticket.
    </Text>
  </Flex>
);

const ErrorMessages = ['does not exist', 'file does not exist', 'not exist'];

const PASSWORD_LIMITER_MESSAGE_KEY = 'password-limiter';

export const SetupWelcomeLogin = () => {
  const [form] = Form.useForm();
  const message = useMessageApi();
  const { goto } = useSetup();
  const { setUserLoggedIn } = usePageState();
  const { setMnemonicExists } = useMnemonicExists();
  const createFirstWallet = useCreateFirstWallet();
  const { storeState } = useStore();
  const {
    message: limiterMessage,
    isBlocked,
    onRefused,
  } = usePasswordLimiter();

  // Sign In reports a wrong password in a toast, so a refused try shows there too.
  useEffect(() => {
    if (!limiterMessage) {
      message.destroy(PASSWORD_LIMITER_MESSAGE_KEY);
      return;
    }
    message.error({
      key: PASSWORD_LIMITER_MESSAGE_KEY,
      content: limiterMessage,
      duration: 0,
    });
  }, [limiterMessage, message]);
  useEffect(
    () => () => message.destroy(PASSWORD_LIMITER_MESSAGE_KEY),
    [message],
  );

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [canNavigate, setCanNavigate] = useState(false);
  const [walletPassword, setWalletPassword] = useState<string | null>(null);
  const loginPasswordRef = useRef<string | null>(null);
  const { isBackupSignerError } = useSetupNavigation({
    canNavigate,
    setIsLoggingIn,
    loginPasswordRef,
  });

  const handleLogin = useCallback(
    async ({ password }: { password: string }) => {
      setIsLoggingIn(true);
      try {
        await AccountService.loginAccount(password);

        const wallets = await WalletService.getWallets().catch(
          (error: unknown) => {
            logToElectron(`Reading the wallets at sign in failed: ${error}`);
            throw error;
          },
        );
        if (wallets.length === 0) {
          setWalletPassword(password);
          return;
        }

        // Fire-and-forget: probes whether a mnemonic exists
        WalletService.getRecoverySeedPhrase(password)
          .then(() => setMnemonicExists(true))
          .catch((e: unknown) => {
            const errorMsg = getErrorMessage(e, '').toLowerCase();
            if (
              errorMsg.includes('mnemonic') &&
              ErrorMessages.some((m) => errorMsg.includes(m))
            ) {
              setMnemonicExists(false);
            }
          });

        loginPasswordRef.current = password;
        setCanNavigate(true);
        setUserLoggedIn();
      } catch (e) {
        if (e instanceof PasswordAttemptsError) {
          onRefused(e);
        } else {
          message.error(getErrorMessage(e));
        }
        setIsLoggingIn(false);
      }
    },
    [setUserLoggedIn, message, setMnemonicExists, onRefused],
  );

  // The setup after the wallet saves the user's choices, so the store has to be loaded first.
  useEffect(() => {
    if (!walletPassword || !storeState) return;
    setWalletPassword(null);
    createFirstWallet(walletPassword).catch((e: unknown) => {
      message.error(getErrorMessage(e));
      setIsLoggingIn(false);
    });
  }, [walletPassword, storeState, createFirstWallet, message]);

  return (
    <Flex vertical>
      <WelcomeBack />

      <FormFlex form={form} onFinish={handleLogin} layout="vertical">
        <Form.Item
          name="password"
          label={<FormLabel>Enter password</FormLabel>}
          rules={[{ required: true, message: 'Please input your Password.' }]}
          required={false}
        >
          <Input.Password size="large" />
        </Form.Item>

        <Flex vertical gap={16}>
          <Button
            htmlType="submit"
            type="primary"
            size="large"
            loading={isLoggingIn}
            disabled={isBlocked}
          >
            Continue
          </Button>
          {isBackupSignerError && <BackupSignerUnavailableAlert />}
          <Flex justify="center" align="center" gap={4}>
            <Text className="text-neutral-tertiary leading-24">
              Can&apos;t sign in?
            </Text>
            <Button
              type="link"
              size="small"
              className="btn-text-link text-base leading-24"
              onClick={() => goto(SETUP_SCREEN.AccountRecovery)}
            >
              View recovery options
            </Button>
          </Flex>
        </Flex>
      </FormFlex>
    </Flex>
  );
};

type WelcomeScreen =
  | 'loading'
  | 'recoveryNotComplete'
  | 'accountMissing'
  | 'accountNotChecked'
  | 'signUp'
  | 'signIn';

const useWelcomeScreen = (): WelcomeScreen => {
  const { isAccountRecoveryStatusLoading, hasActiveRecoverySwap } =
    useSharedContext();
  const { storeState, isStoreFailed } = useStore();
  const accountCheck = useAccountCheck();
  // After an offline start, the recovery status may load while the user signs in.
  const wasSignInShown = useRef(false);

  const screen = ((): WelcomeScreen => {
    if (hasActiveRecoverySwap) return 'recoveryNotComplete';
    if (isAccountRecoveryStatusLoading && !wasSignInShown.current)
      return 'loading';
    if (accountCheck === 'missing') return 'accountMissing';
    if (accountCheck === 'failed' || isStoreFailed) return 'accountNotChecked';
    if (accountCheck === 'ready') return 'signIn';
    if (accountCheck === 'none' && storeState) return 'signUp';
    return 'loading';
  })();

  useEffect(() => {
    wasSignInShown.current = screen === 'signIn';
  }, [screen]);

  return screen;
};

/**
 * Setup screen for creating or logging into an account
 */
export const SetupWelcome = () => {
  const { store } = useElectronApi();
  const screen = useWelcomeScreen();

  // A new account starts without what an earlier one left behind.
  const hasClearedStore = useRef(false);
  useEffect(() => {
    if (screen !== 'signUp' || hasClearedStore.current) return;
    hasClearedStore.current = true;
    store?.clear?.();
  }, [screen, store]);

  const welcomeScreen = useMemo(() => {
    switch (screen) {
      case 'signIn':
        return <SetupWelcomeLogin />;
      case 'signUp':
        return <SetupWelcomeCreate />;
      case 'loading':
        return <SetupLoader />;
      case 'recoveryNotComplete':
        return <RecoveryProcessInProgress />;
      case 'accountMissing':
        return <AccountUnreadable reason="missing" />;
      case 'accountNotChecked':
        return <AccountUnreadable reason="notChecked" />;
    }
  }, [screen]);

  return (
    <Card
      variant="borderless"
      styles={{
        body: { padding: screen === 'signUp' ? '32px 32px 24px' : 32 },
      }}
    >
      <Flex vertical align="center">
        <Image
          src="/onboarding-robot.svg"
          alt="Onboarding Pearl"
          width={56}
          height={56}
        />
      </Flex>
      <ContentTransition animationKey={screen} initialY={0} exitY={0}>
        {welcomeScreen}
      </ContentTransition>
    </Card>
  );
};
