import {
  CONNECT_HARNESSES,
  ConnectHarness,
  ConnectSessionResult,
  ConnectSettingsResult,
} from '@/types/ConnectSession';

const asHarness = (value: unknown): ConnectHarness | undefined =>
  (CONNECT_HARNESSES as readonly unknown[]).includes(value)
    ? (value as ConnectHarness)
    : undefined;

const asMinutes = (value: unknown): number | undefined =>
  Number.isInteger(value) && (value as number) >= 0
    ? (value as number)
    : undefined;

/** Drops a harness Pearl has no label for, e.g. one a newer Connect added. */
export const narrowConnectSessionResult = (
  result: ConnectSessionResult,
): ConnectSessionResult =>
  result.reachable
    ? {
        ...result,
        harness: asHarness(result.harness),
        requested: asHarness(result.requested),
      }
    : result;

/** Drops an unknown harness and a minutes value that isn't a whole number from 0. */
export const narrowConnectSettingsResult = (
  result: ConnectSettingsResult,
): ConnectSettingsResult =>
  result.reachable
    ? {
        ...result,
        harness: asHarness(result.harness),
        minutesPerRun: asMinutes(result.minutesPerRun),
      }
    : result;
