import { isNil } from 'lodash';
import { z } from 'zod';

import {
  CONNECT_HARNESSES,
  CONNECT_LAUNCH_REASONS,
  ConnectLaunchStatus,
  ConnectRequested,
  ConnectSessionBridgeResult,
  ConnectSessionResult,
  ConnectSettingsBridgeResult,
  ConnectSettingsResult,
} from '@/types/ConnectSession';

import { logErrorOnce } from './logOnce';

// A value a newer Connect added must not break the reply it came in; `null` is absent.
const lenient = <T extends z.ZodTypeAny>(schema: T, field: string) =>
  schema
    .nullish()
    .transform((value) => value ?? undefined)
    .catch(({ input }) => {
      logErrorOnce(
        `connect:${field}:${JSON.stringify(input)}`,
        `Dropped Connect's ${field}:`,
        input,
      );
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

/** A chat hand-off's status: its launch is always a usable answer. */
export const launchStatus = (launched: boolean): ConnectLaunchStatus =>
  launched ? 'launched' : 'not-launched';

const HarnessSchema = z.enum(CONNECT_HARNESSES);

export const toRequested = (raw: unknown): ConnectRequested | undefined => {
  if (isNil(raw)) return undefined;
  // Not a drop: `unknown` already says Pearl has no name for it.
  const parsed = HarnessSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'unknown';
};

export const narrowConnectSessionResult = (
  result: ConnectSessionBridgeResult,
): ConnectSessionResult => {
  if (!result.reachable) return result;
  return {
    reachable: true,
    status: result.status,
    harness: LenientHarnessSchema.parse(result.harness),
    requested: toRequested(result.requested),
    reason: LenientLaunchReasonSchema.parse(result.reason),
    error: LenientErrorSchema.parse(result.error),
  };
};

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
