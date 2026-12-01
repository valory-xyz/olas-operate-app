/** How long Pearl waits for Connect's `GET /settings` before reading it as unreachable. */
const CONNECT_SETTINGS_TIMEOUT_MS = 5000;

/**
 * Maps a `GET /settings` answer to the renderer's shape. `body` is undefined
 * when the answer was not JSON; the renderer validates the values.
 */
const toConnectSettingsResult = (ok, body) => ({
  reachable: true,
  ok,
  harness: body?.harness,
  minutesPerRun: body?.minutes_per_run,
});

module.exports = { CONNECT_SETTINGS_TIMEOUT_MS, toConnectSettingsResult };
