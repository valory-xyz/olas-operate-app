// Values pass through unchecked: the renderer validates them. A 2xx without a
// JSON body reads as a failed (retryable) call, never as an answer.
const toConnectSessionResult = (ok, body) => ({
  reachable: true,
  ok: ok && body !== undefined,
  launched: Boolean(body?.launched),
  harness: body?.harness,
  // OCB's own alerts read which harness a 200 aimed for, and why it failed.
  requested: body?.requested,
  reason: body?.reason,
  // 200 failures carry `error`; 4xx/5xx HTTPExceptions carry `detail`.
  error: body?.error ?? body?.detail,
});

// A failed read carries no settings, so a non-2xx body's values never show.
const toConnectSettingsResult = (ok, body) =>
  ok && body !== undefined
    ? {
        reachable: true,
        ok: true,
        harness: body.harness,
        minutesPerRun: body.minutes_per_run,
      }
    : { reachable: true, ok: false };

/**
 * One call to Connect's local server. Never throws; a transport error or
 * timeout becomes `{ reachable: false }`.
 */
const callConnect = async ({
  url,
  path,
  init = {},
  toResult,
  log,
  fetchImpl = fetch,
}) => {
  try {
    const response = await fetchImpl(`${url}${path}`, init);
    if (!response.ok) log(`[connect] ${path} answered ${response.status}`);
    const body = await response.json().catch((e) => {
      log(`[connect] ${path} body is not JSON: ${e}`);
      return undefined;
    });
    return toResult(response.ok, body);
  } catch (e) {
    log(`[connect] ${path} unreachable: ${e}`);
    return { reachable: false };
  }
};

module.exports = {
  callConnect,
  toConnectSessionResult,
  toConnectSettingsResult,
};
