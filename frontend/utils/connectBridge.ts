import { z } from 'zod';

import {
  CONNECT_HARNESSES,
  CONNECT_LAUNCH_REASONS,
  ConnectLaunchStatus,
  ConnectSessionBridgeResult,
  ConnectSessionResult,
  ConnectSettingsBridgeResult,
  ConnectSettingsResult,
} from '@/types/ConnectSession';

const loggedDrops = new Set<string>();

/**
 * Fail-soft: a value Pearl can't use, e.g. one a newer Connect added, reads
 * as absent, and is logged once per field and value.
 */
const lenient = <T extends z.ZodTypeAny>(schema: T, field: string) =>
  schema.optional().catch(({ input }) => {
    const key = `${field}:${JSON.stringify(input)}`;
    if (!loggedDrops.has(key)) {
      loggedDrops.add(key);
      console.error(`Dropped Connect's ${field}:`, input);
    }
    return undefined;
  });

export const LenientHarnessSchema = lenient(
  z.enum(CONNECT_HARNESSES),
  'harness',
);
export const LenientLaunchReasonSchema = lenient(
  z.enum(CONNECT_LAUNCH_REASONS),
  'reason',
);
export const LenientErrorSchema = lenient(z.string(), 'error');
const LenientMinutesSchema = lenient(
  z.number().int().min(0),
  'minutes per run',
);

const statusOf = (ok: boolean, launched: boolean): ConnectLaunchStatus => {
  if (!ok) return 'failed';
  return launched ? 'launched' : 'not-launched';
};

export const narrowConnectSessionResult = (
  result: ConnectSessionBridgeResult,
): ConnectSessionResult =>
  result.reachable
    ? {
        reachable: true,
        status: statusOf(result.ok, result.launched),
        harness: LenientHarnessSchema.parse(result.harness),
        requested: LenientHarnessSchema.parse(result.requested),
        isRequestedUnknown:
          result.requested !== undefined &&
          LenientHarnessSchema.parse(result.requested) === undefined,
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
