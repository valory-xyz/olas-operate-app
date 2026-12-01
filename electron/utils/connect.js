/** Past this, a stalled Connect reads as unreachable rather than holding the popover. */
const CONNECT_SETTINGS_TIMEOUT_MS = 5000;

// Values pass through unchecked: the renderer validates them.
// A 2xx without a JSON body reads as a failed (retryable) call, not "not installed".
const toConnectSessionResult = (ok, body) => ({
  reachable: true,
  ok: ok && body !== undefined,
  launched: Boolean(body?.launched),
  harness: body?.harness,
  // which harness a 200 aimed for, and why it failed: the renderer shows
  // OCB's own alerts from these
  requested: body?.requested,
  reason: body?.reason,
  // 200 failures carry `error`; 4xx/5xx HTTPExceptions carry `detail`.
  error: body?.error ?? body?.detail,
});

// A failed read carries no settings, so a non-2xx body's values never show.
const toConnectSettingsResult = (ok, body) =>
  ok
    ? {
        reachable: true,
        ok,
        harness: body?.harness,
        minutesPerRun: body?.minutes_per_run,
      }
    : { reachable: true, ok };

module.exports = {
  CONNECT_SETTINGS_TIMEOUT_MS,
  toConnectSessionResult,
  toConnectSettingsResult,
};
