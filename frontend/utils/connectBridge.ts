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

// A value a newer Connect added must not break the reply it came in.
const lenient = <T extends z.ZodTypeAny>(schema: T, field: string) =>
  schema.optional().catch(({ input }) => {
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

/**
 * The one launch-status rule, for `POST /session` answers and chat hand-offs
 * alike. A hand-off's `launch` is what Connect's launch answered, so it is
 * `ok`, even when it arrives on the chat's 503.
 */
export const launchStatus = (
  ok: boolean,
  launched: boolean,
): ConnectLaunchStatus => {
  if (!ok) return 'failed';
  return launched ? 'launched' : 'not-launched';
};

/** The tool a launch aimed for; `unknown` when Connect named one Pearl doesn't know. */
export const toRequested = (raw: unknown): ConnectRequested | undefined => {
  if (raw === undefined || raw === null) return undefined;
  return LenientHarnessSchema.parse(raw) ?? 'unknown';
};

export const narrowConnectSessionResult = (
  result: ConnectSessionBridgeResult,
): ConnectSessionResult => {
  if (!result.reachable) return result;
  return {
    reachable: true,
    status: launchStatus(result.ok, result.launched),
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
