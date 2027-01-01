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

import { toErrorText } from './error';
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

const LenientHarnessSchema = lenient(HarnessSchema, 'harness');
const LaunchReasonSchema = z.enum(CONNECT_LAUNCH_REASONS);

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
const toLaunchReason: (raw: unknown) => ConnectReportedReason | undefined =
  knownOrUnknown(LaunchReasonSchema, {
    key: 'connect:reason',
    label: 'Unknown Connect reason:',
  });

/** Not logged: `unknown` already says Pearl has no name for the tool. */
const toRequested: (raw: unknown) => ConnectRequested | undefined =
  knownOrUnknown(HarnessSchema);

const LenientErrorSchema = lenient(z.string(), 'error');
const LenientMinutesSchema = lenient(
  z.number().int().min(0),
  'minutes per run',
);

/** A chat hand-off's status: its launch is always a usable answer. */
export const launchStatus = (launched: boolean): ConnectLaunchStatus =>
  launched ? 'launched' : 'not-launched';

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

/** Calls a Connect bridge function; a rejected call is logged once and reads as no answer. */
export const callConnectBridge = async <T>(
  call: (() => Promise<T>) | undefined,
  label: string,
  serviceConfigId: string | undefined,
): Promise<T | undefined> => {
  try {
    return await call?.();
  } catch (error) {
    const message = toErrorText(error);
    logErrorOnce(
      `${label}:${serviceConfigId}:${message}`,
      `${label} IPC failed for ${serviceConfigId}:`,
      message,
    );
    return undefined;
  }
};
