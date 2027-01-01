import { MutableRefObject, useCallback, useRef } from 'react';

import { isActiveDeploymentStatus } from '@/constants';
import { AutoRunHold } from '@/context/AutoRunHoldProvider';
import { ServicesService } from '@/service/Services';
import { sleepAwareDelay, withTimeout } from '@/utils/delay';

import {
  AUTO_RUN_HEALTH_METRIC,
  AutoRunHealthMetricNoRotation,
  START_TIMEOUT_SECONDS,
  STOP_RECOVERY_MAX_ATTEMPTS,
  STOP_RECOVERY_RETRY_SECONDS,
  STOP_REQUEST_TIMEOUT_SECONDS,
} from '../constants';
import { probeDeploymentStatus } from '../utils/probeDeployment';

type UseAutoRunStopOperationsParams = Pick<
  AutoRunHold,
  'isHeld' | 'trackAttempt'
> & {
  runningServiceConfigIdRef: MutableRefObject<string | null>;
  recordMetric: (metric: AutoRunHealthMetricNoRotation) => void;
  logMessage: (message: string) => void;
  logVerbose: (message: string) => void;
};

export const useAutoRunStopOperations = ({
  isHeld,
  trackAttempt,
  runningServiceConfigIdRef,
  recordMetric,
  logMessage,
  logVerbose,
}: UseAutoRunStopOperationsParams) => {
  const stopOperationSeqRef = useRef(0);

  const waitForStoppedDeployment = useCallback(
    async (
      serviceConfigId: string,
      timeoutSeconds: number,
      opId: string,
      attempt: number,
    ) => {
      const startedAt = Date.now();
      let checks = 0;
      let lastStatus: unknown = undefined;
      while (Date.now() - startedAt < timeoutSeconds * 1000) {
        try {
          const deployment = await probeDeploymentStatus(serviceConfigId);
          checks += 1;
          lastStatus = deployment?.status;
          // Note: still checks `isActiveDeploymentStatus` (which includes
          // STOPPING) — we want to wait until the deployment has actually
          // left the STOPPING state, i.e. reached BUILT/STOPPED.
          if (!isActiveDeploymentStatus(deployment?.status)) {
            return {
              stopped: true,
              lastStatus,
              checks,
              elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            };
          }
        } catch (error) {
          logVerbose(
            `op=${opId} phase=stop_confirm status=poll_error attempt=${attempt} service=${serviceConfigId} error=${error}`,
          );
        }
        const waitOk = await sleepAwareDelay(5);
        if (!waitOk) {
          return {
            stopped: false,
            lastStatus,
            checks,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          };
        }
      }
      const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
      logMessage(
        `op=${opId} phase=stop_confirm status=timeout attempt=${attempt} service=${serviceConfigId} checks=${checks} elapsed=${elapsedSeconds}s lastStatus=${String(lastStatus)}`,
      );
      return { stopped: false, lastStatus, checks, elapsedSeconds };
    },
    [logMessage, logVerbose],
  );

  const stopAgentOnce = useCallback(
    async (serviceConfigId: string, opId: string, attempt: number) => {
      try {
        logVerbose(
          `op=${opId} phase=stop_request status=begin attempt=${attempt} service=${serviceConfigId}`,
        );
        await withTimeout(
          ServicesService.stopDeployment(serviceConfigId),
          STOP_REQUEST_TIMEOUT_SECONDS * 1000,
          () =>
            new Error(
              `stop request for ${serviceConfigId} timed out after ${STOP_REQUEST_TIMEOUT_SECONDS}s`,
            ),
        );
        logVerbose(
          `op=${opId} phase=stop_request status=ok attempt=${attempt} service=${serviceConfigId}`,
        );
      } catch (error) {
        logMessage(
          `op=${opId} phase=stop_request status=error attempt=${attempt} service=${serviceConfigId} error=${error}`,
        );
      }

      const stopResult = await waitForStoppedDeployment(
        serviceConfigId,
        START_TIMEOUT_SECONDS,
        opId,
        attempt,
      );
      if (stopResult.stopped) {
        logVerbose(
          `op=${opId} phase=stop_confirm status=ok attempt=${attempt} service=${serviceConfigId} checks=${stopResult.checks} elapsed=${stopResult.elapsedSeconds}s`,
        );
        return true;
      }

      const stoppedByRunningState =
        runningServiceConfigIdRef.current !== serviceConfigId;
      if (stoppedByRunningState) {
        logVerbose(
          `op=${opId} phase=stop_confirm status=local_fallback_ok attempt=${attempt} service=${serviceConfigId} runningService=${String(runningServiceConfigIdRef.current)}`,
        );
        return true;
      }

      logMessage(
        `op=${opId} phase=stop_confirm status=failed attempt=${attempt} service=${serviceConfigId} runningService=${String(runningServiceConfigIdRef.current)} lastStatus=${String(stopResult.lastStatus)} checks=${stopResult.checks} elapsed=${stopResult.elapsedSeconds}s`,
      );
      return false;
    },
    [
      logMessage,
      logVerbose,
      runningServiceConfigIdRef,
      waitForStoppedDeployment,
    ],
  );

  const stopAgentWithRecovery = useCallback(
    async (serviceConfigId: string) => {
      stopOperationSeqRef.current += 1;
      const opId = `stop-${stopOperationSeqRef.current}-${serviceConfigId}`;
      for (
        let attempt = 0;
        attempt < STOP_RECOVERY_MAX_ATTEMPTS;
        attempt += 1
      ) {
        if (isHeld()) {
          logMessage(`op=${opId} phase=stop_request status=held`);
          return false;
        }
        const stopOk = await trackAttempt(() =>
          stopAgentOnce(serviceConfigId, opId, attempt + 1),
        );
        if (stopOk) return true;
        if (attempt >= STOP_RECOVERY_MAX_ATTEMPTS - 1) break;
        logVerbose(
          `op=${opId} phase=stop_retry status=scheduled nextAttempt=${attempt + 2}/${STOP_RECOVERY_MAX_ATTEMPTS} wait=${STOP_RECOVERY_RETRY_SECONDS}s service=${serviceConfigId}`,
        );
        const retryOk = await sleepAwareDelay(STOP_RECOVERY_RETRY_SECONDS);
        if (!retryOk) return false;
      }
      recordMetric(AUTO_RUN_HEALTH_METRIC.STOP_TIMEOUTS);
      return false;
    },
    [isHeld, logMessage, logVerbose, recordMetric, stopAgentOnce, trackAttempt],
  );

  return {
    stopAgentWithRecovery,
  };
};
