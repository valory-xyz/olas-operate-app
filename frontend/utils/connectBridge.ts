import { isNil } from 'lodash';
import { z } from 'zod';

import {
  CONNECT_HARNESSES,
  CONNECT_LAUNCH_REASONS,
  ConnectLaunchStatus,
  ConnectReportedReason,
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

const HarnessSchema = z.enum(CONNECT_HARNESSES);

export const LenientHarnessSchema = lenient(HarnessSchema, 'harness');
const LaunchReasonSchema = z.enum(CONNECT_LAUNCH_REASONS);

/** A known value, `unknown` for one Pearl has no name for, absent for nil; `log` names an unknown one. */
const knownOrUnknown =
  <T extends string>(
    schema: z.ZodType<T>,
    log?: { key: string; label: string },
  ) =>
  (raw: unknown): T | 'unknown' | undefined => {
    if (isNil(raw)) return undefined;
    const parsed = schema.safeParse(raw);
    if (parsed.success) return parsed.data;
    if (log) logErrorOnce(`${log.key}:${JSON.stringify(raw)}`, log.label, raw);
    return 'unknown';
  };

/** An unknown reason stays `unknown`, never absent: only an older Connect sends none. */
export const toLaunchReason: (
  raw: unknown,
) => ConnectReportedReason | undefined = knownOrUnknown(LaunchReasonSchema, {
  key: 'connect:reason',
  label: 'Unknown Connect reason:',
});
export const LenientErrorSchema = lenient(z.string(), 'error');
const LenientMinutesSchema = lenient(
  z.number().int().min(0),
  'minutes per run',
);

/** A chat hand-off's status: its launch is always a usable answer. */
export const launchStatus = (launched: boolean): ConnectLaunchStatus =>
  launched ? 'launched' : 'not-launched';

/** Not logged: `unknown` already says Pearl has no name for the tool. */
export const toRequested: (raw: unknown) => ConnectRequested | undefined =
  knownOrUnknown(HarnessSchema);

/** Connect's launch fields, as `POST /session` and a chat hand-off both send them. */
export const ConnectLaunchFieldsSchema = z.object({
  harness: LenientHarnessSchema,
  requested: z.unknown().transform(toRequested),
  reason: z.unknown().transform(toLaunchReason),
  error: LenientErrorSchema,
});

export const narrowConnectSessionResult = (
  result: ConnectSessionBridgeResult,
): ConnectSessionResult => {
  if (!result.reachable) return result;
  return {
    reachable: true,
    status: result.status,
    // every field is lenient: parsing never throws
    ...ConnectLaunchFieldsSchema.parse(result),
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
