import { useCallback, useMemo, useState } from 'react';

import {
  BACKUP_WALLET_CHECK_FAILED_MESSAGE,
  MasterEoa,
  MasterSafe,
  PAGES,
} from '@/constants';
import { MiddlewareDeploymentStatusMap } from '@/constants/deployment';
import { isInsufficientGasError } from '@/constants/errors';
import { useMessageApi } from '@/context/MessageProvider';
import {
  getLinkedBackupOwnerRead,
  useBackupOwnerStatus,
} from '@/hooks/useBackupOwnerStatus';
import { useBalanceContext } from '@/hooks/useBalanceContext';
import { useDeployability } from '@/hooks/useDeployability';
import { useElectronApi } from '@/hooks/useElectronApi';
import { MultisigOwners, useMultisigs } from '@/hooks/useMultisig';
import { usePageState } from '@/hooks/usePageState';
import { useSendToLinkBackupWallet } from '@/hooks/useSendToLinkBackupWallet';
import { useService } from '@/hooks/useService';
import { useServices } from '@/hooks/useServices';
import { useStakingContractContext } from '@/hooks/useStakingContractDetails';
import { useStakingProgram } from '@/hooks/useStakingProgram';
import {
  PrestartCheckFailedError,
  useStartService,
} from '@/hooks/useStartService';
import { useMasterWalletContext } from '@/hooks/useWallet';
import { WalletService } from '@/service/Wallet';
import { AgentConfig } from '@/types/Agent';
import { delayInSeconds } from '@/utils/delay';
import {
  isBackupWalletCheckFailure,
  isBackupWalletRefusal,
  SafeEligibilityError,
} from '@/utils/error';
import {
  BACKUP_SIGNER_STATUS,
  getSafeEligibility,
  getSafeEligibilityMessage,
} from '@/utils/safe';
import { isNoStakingProgram, isStakingAvailable } from '@/utils/stakingProgram';

const createSafeIfNeeded = async ({
  masterSafes,
  masterSafesOwners,
  masterEoa,
  linkedBackupOwner,
  linkedBackupOwnerReadFailed,
  selectedAgentConfig,
  gotoSettings,
  sendToLinkBackupWallet,
  showError,
}: {
  selectedAgentConfig: AgentConfig;
  gotoSettings: () => void;
  sendToLinkBackupWallet: (isOnboarding: boolean) => void;
  showError: (text: string) => void;
  masterEoa?: MasterEoa;
  masterSafes?: MasterSafe[];
  masterSafesOwners?: MultisigOwners[];
  linkedBackupOwner?: string | null;
  linkedBackupOwnerReadFailed?: boolean;
}) => {
  const eligibility = getSafeEligibility({
    chainId: selectedAgentConfig.evmHomeChainId,
    masterSafes,
    masterSafesOwners,
    masterEoa,
    linkedBackupOwner,
    linkedBackupOwnerReadFailed,
  });

  if (eligibility.status === BACKUP_SIGNER_STATUS.HasSafe) return;

  // Nothing to change in Settings: the user tries again.
  if (
    eligibility.status === BACKUP_SIGNER_STATUS.Loading ||
    eligibility.status === BACKUP_SIGNER_STATUS.LinkedWalletUnreadable
  ) {
    showError(getSafeEligibilityMessage(eligibility.status));
    throw new SafeEligibilityError(eligibility.status);
  }

  if (
    !eligibility.canProceed ||
    !eligibility.shouldCreateSafe ||
    !eligibility.backupOwner
  ) {
    showError(getSafeEligibilityMessage(eligibility.status));
    gotoSettings();
    throw new SafeEligibilityError(eligibility.status);
  }

  try {
    await WalletService.createSafe(
      selectedAgentConfig.middlewareHomeChainId,
      eligibility.backupOwner,
    );
  } catch (error) {
    if (isBackupWalletRefusal(error)) {
      sendToLinkBackupWallet(false);
    } else if (isBackupWalletCheckFailure(error)) {
      showError(BACKUP_WALLET_CHECK_FAILED_MESSAGE);
    }
    throw error;
  }
};

/**
 * hook to handle service deployment and starting the service
 */
export const useServiceDeployment = () => {
  const { showNotification } = useElectronApi();

  const { goto: gotoPage } = usePageState();
  const sendToLinkBackupWallet = useSendToLinkBackupWallet();
  const message = useMessageApi();
  const { masterWallets, masterSafes, masterEoa } = useMasterWalletContext();
  const {
    selectedService,
    setPaused: setIsServicePollingPaused,
    refetch: updateServicesState,
    isLoading: isServicesLoading,
    selectedAgentConfig,
    selectedAgentType,
    overrideSelectedServiceStatus,
  } = useServices();
  const serviceId = selectedService?.service_config_id;
  const { service, isServiceRunning } = useService(serviceId);

  const { setIsPaused: setIsBalancePollingPaused, updateBalances } =
    useBalanceContext();

  // Staking contract details
  const {
    isAllStakingContractDetailsRecordLoaded,
    setIsPaused: setIsStakingContractInfoPollingPaused,
    refetchSelectedStakingContractDetails: refetchActiveStakingContractDetails,
  } = useStakingContractContext();
  const { selectedStakingProgramId } = useStakingProgram();
  const { masterSafesOwners } = useMultisigs(masterSafes);
  const {
    backupOwnerStatus,
    isFetching: isBackupOwnerStatusFetching,
    isError: isBackupOwnerStatusError,
  } = useBackupOwnerStatus();
  const { linkedBackupOwner, linkedBackupOwnerReadFailed } =
    getLinkedBackupOwnerRead(backupOwnerStatus, {
      isFetching: isBackupOwnerStatusFetching,
      isError: isBackupOwnerStatusError,
    });
  const { startService } = useStartService();

  const isLoading = useMemo(() => {
    if (isServicesLoading || isServiceRunning) return true;
    // An agent that cannot stake on this chain, or a service that runs
    // unstaked, reads no staking contract to start: don't gate on the record,
    // which may never load for it.
    if (
      isStakingAvailable(
        selectedAgentConfig,
        selectedAgentConfig.evmHomeChainId,
      ) &&
      !isNoStakingProgram(selectedStakingProgramId) &&
      !isAllStakingContractDetailsRecordLoaded
    ) {
      return true;
    }
    return false;
  }, [
    selectedAgentConfig,
    selectedStakingProgramId,
    isAllStakingContractDetailsRecordLoaded,
    isServiceRunning,
    isServicesLoading,
  ]);

  const deployability = useDeployability();
  const isDeployable = deployability.canRun && !isLoading;

  const pauseAllPolling = useCallback(() => {
    setIsServicePollingPaused(true);
    setIsBalancePollingPaused(true);
    setIsStakingContractInfoPollingPaused(true);
  }, [
    setIsServicePollingPaused,
    setIsBalancePollingPaused,
    setIsStakingContractInfoPollingPaused,
  ]);

  const resumeAllPolling = useCallback(() => {
    setIsServicePollingPaused(false);
    setIsBalancePollingPaused(false);
    setIsStakingContractInfoPollingPaused(false);
  }, [
    setIsServicePollingPaused,
    setIsBalancePollingPaused,
    setIsStakingContractInfoPollingPaused,
  ]);

  const updateStatesSequentially = useCallback(async () => {
    await updateServicesState?.();
    await refetchActiveStakingContractDetails();
    await updateBalances();
  }, [
    updateServicesState,
    refetchActiveStakingContractDetails,
    updateBalances,
  ]);

  // Surface the start-failure error (if any) so a host can render the
  // InsufficientSignerGasModal when the error is an INSUFFICIENT_SIGNER_GAS
  // body. We track this outside react-query because handleStart is a plain
  // callback and existing callers (and tests) rely on its imperative shape.
  const [startError, setStartError] = useState<unknown>(null);
  const isStartError = startError !== null;
  const resetStart = useCallback(() => setStartError(null), []);

  const handleStart = useCallback(async () => {
    if (!masterWallets?.[0]) return;
    if (!selectedStakingProgramId) {
      throw new Error('Staking program ID required');
    }

    setStartError(null);
    pauseAllPolling();
    overrideSelectedServiceStatus(MiddlewareDeploymentStatusMap.DEPLOYING);

    try {
      await startService({
        agentType: selectedAgentType,
        agentConfig: selectedAgentConfig,
        service,
        stakingProgramId: selectedStakingProgramId,
        createServiceIfMissing: true,
        withdrawalOnly: deployability.isWithdrawalOnlyStart,
        createSafeIfNeeded: () =>
          createSafeIfNeeded({
            masterSafes,
            masterSafesOwners,
            masterEoa,
            linkedBackupOwner,
            linkedBackupOwnerReadFailed,
            selectedAgentConfig,
            gotoSettings: () => gotoPage(PAGES.Settings),
            sendToLinkBackupWallet,
            showError: message.error,
          }),
      });
    } catch (error) {
      console.error('Error during start:', error);
      // Gas, prestart-check, Safe-step and backup wallet errors have their own UI; no toast.
      if (
        !isInsufficientGasError(error) &&
        !(error instanceof SafeEligibilityError) &&
        !(error instanceof PrestartCheckFailedError) &&
        !isBackupWalletRefusal(error) &&
        !isBackupWalletCheckFailure(error)
      ) {
        showNotification?.(
          'An error occurred while starting. Please try again.',
        );
      }
      setStartError(error);
      overrideSelectedServiceStatus(null);
      resumeAllPolling();
      throw error;
    }

    try {
      await updateStatesSequentially();
    } catch (error) {
      console.error('Failed to update states:', error);
      showNotification?.('Failed to update state.');
    }

    overrideSelectedServiceStatus(MiddlewareDeploymentStatusMap.DEPLOYED);
    resumeAllPolling();
    await delayInSeconds(5);
    overrideSelectedServiceStatus(null);
  }, [
    masterWallets,
    selectedStakingProgramId,
    deployability.isWithdrawalOnlyStart,
    pauseAllPolling,
    overrideSelectedServiceStatus,
    resumeAllPolling,
    masterSafes,
    masterSafesOwners,
    masterEoa,
    linkedBackupOwner,
    linkedBackupOwnerReadFailed,
    selectedAgentConfig,
    gotoPage,
    sendToLinkBackupWallet,
    message,
    showNotification,
    updateStatesSequentially,
    selectedAgentType,
    service,
    startService,
  ]);

  return {
    isLoading,
    isDeployable,
    handleStart,
    isStartError,
    startError,
    resetStart,
  };
};
