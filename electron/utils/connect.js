const {
  AGENT_SERVER_URL,
  CONNECT_SESSION_TIMEOUT_MS,
  CONNECT_SETTINGS_TIMEOUT_MS,
} = require('../constants');

// Only a JSON object is an answer; `null`, an array or non-JSON is not.
const isAnswer = (body) =>
  body !== null && typeof body === 'object' && !Array.isArray(body);

// Values pass through unchecked: the renderer validates them.
const toConnectSessionResult = (ok, body) => {
  if (!ok || !isAnswer(body)) {
    return { reachable: true, ok: false, launched: false, error: body?.detail };
  }
  return {
    reachable: true,
    ok: true,
    launched: Boolean(body.launched),
    harness: body.harness,
    // OCB's own alerts read which harness a 200 aimed for, and why it failed.
    requested: body.requested,
    reason: body.reason,
    error: body.error,
  };
};

const toConnectSettingsResult = (ok, body) =>
  ok && isAnswer(body)
    ? {
        reachable: true,
        ok: true,
        harness: body.harness,
        minutesPerRun: body.minutes_per_run,
      }
    : { reachable: true, ok: false };

/** One call to Connect's local server; never throws, and a transport error or timeout is `{ reachable: false }`. */
const callConnect = async ({
  path,
  init = {},
  timeoutMs,
  toResult,
  log,
  fetchImpl = fetch,
}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${AGENT_SERVER_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
  } catch (e) {
    log(`[connect] ${path} unreachable: ${e}`);
    return { reachable: false };
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) log(`[connect] ${path} answered ${response.status}`);
  const body = await response.json().catch((e) => {
    log(`[connect] ${path} body is not JSON: ${e}`);
    return undefined;
  });
  return toResult(response.ok, body);
};

const startConnectSession = ({ log, fetchImpl }) =>
  callConnect({
    path: '/session',
    init: { method: 'POST' },
    timeoutMs: CONNECT_SESSION_TIMEOUT_MS,
    toResult: toConnectSessionResult,
    log,
    fetchImpl,
  });

const getConnectSettings = ({ log, fetchImpl }) =>
  callConnect({
    path: '/settings',
    timeoutMs: CONNECT_SETTINGS_TIMEOUT_MS,
    toResult: toConnectSettingsResult,
    log,
    fetchImpl,
  });

module.exports = {
  callConnect,
  getConnectSettings,
  startConnectSession,
  toConnectSessionResult,
  toConnectSettingsResult,
};
