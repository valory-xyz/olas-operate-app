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

/**
 * One call to Connect's local server. A transport error, or no full answer
 * within `timeoutMs` (headers and body), is `{ reachable: false }`. Never
 * throws as long as `toResult` does not.
 */
const callConnect = async ({
  path,
  init = {},
  timeoutMs,
  toResult,
  log,
  fetchImpl = fetch,
}) => {
  const controller = new AbortController();
  // Also bounds a body read that ignores the abort.
  const timedOut = new Promise((_resolve, reject) =>
    controller.signal.addEventListener('abort', () =>
      reject(new Error(`no answer within ${timeoutMs} ms`)),
    ),
  );
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await Promise.race([
        fetchImpl(`${AGENT_SERVER_URL}${path}`, {
          ...init,
          signal: controller.signal,
        }),
        timedOut,
      ]);
    } catch (e) {
      log(`[connect] ${path} unreachable: ${e}`);
      return { reachable: false };
    }
    if (!response.ok) log(`[connect] ${path} answered ${response.status}`);
    let body;
    try {
      body = await Promise.race([response.json(), timedOut]);
    } catch (e) {
      if (controller.signal.aborted) {
        log(`[connect] ${path} unreachable: ${e}`);
        return { reachable: false };
      }
      log(`[connect] ${path} body is not JSON: ${e}`);
    }
    if (response.ok && body !== undefined && !isAnswer(body)) {
      log(`[connect] ${path} answered a non-object`);
    }
    return toResult(response.ok, body);
  } finally {
    clearTimeout(timer);
  }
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
