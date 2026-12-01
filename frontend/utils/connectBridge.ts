import { z } from 'zod';

import {
  CONNECT_HARNESSES,
  CONNECT_LAUNCH_REASONS,
  ConnectSessionBridgeResult,
  ConnectSessionResult,
  ConnectSettingsBridgeResult,
  ConnectSettingsResult,
} from '@/types/ConnectSession';

// A value Pearl doesn't know, e.g. one a newer Connect added, reads as absent.
export const LenientHarnessSchema = z
  .enum(CONNECT_HARNESSES)
  .optional()
  .catch(undefined);
export const LenientLaunchReasonSchema = z
  .enum(CONNECT_LAUNCH_REASONS)
  .optional()
  .catch(undefined);
const LenientErrorSchema = z.string().optional().catch(undefined);
const LenientMinutesSchema = z
  .number()
  .int()
  .min(0)
  .optional()
  .catch(undefined);

export const narrowConnectSessionResult = (
  result: ConnectSessionBridgeResult,
): ConnectSessionResult =>
  result.reachable
    ? {
        ...result,
        harness: LenientHarnessSchema.parse(result.harness),
        requested: LenientHarnessSchema.parse(result.requested),
        reason: LenientLaunchReasonSchema.parse(result.reason),
        error: LenientErrorSchema.parse(result.error),
      }
    : result;

export const narrowConnectSettingsResult = (
  result: ConnectSettingsBridgeResult,
): ConnectSettingsResult =>
  result.reachable && result.ok
    ? {
        reachable: true,
        ok: true,
        harness: LenientHarnessSchema.parse(result.harness),
        minutesPerRun: LenientMinutesSchema.parse(result.minutesPerRun),
      }
    : result;
