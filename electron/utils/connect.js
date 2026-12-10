const {
  AGENT_SERVER_URL,
  CONNECT_SESSION_TIMEOUT_MS,
  CONNECT_SETTINGS_TIMEOUT_MS,
} = require('../constants');

const isAnswer = (body) =>
  body !== null && typeof body === 'object' && !Array.isArray(body);

// Values pass through unchecked: the renderer validates them.
const toConnectSessionResult = (ok, body) => {
  // Only an answer that says whether it launched is usable.
  if (!ok || !isAnswer(body) || typeof body.launched !== 'boolean') {
    return {
      reachable: true,
      status: 'failed',
      error: isAnswer(body) ? body.detail : undefined,
    };
  }
  return {
    reachable: true,
    status: body.launched ? 'launched' : 'not-launched',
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

/** One call to Connect; a transport error or a timeout (headers or body) is `{ reachable: false }`. */
const callConnect = async ({
  path,
  init = {},
  timeoutMs,
  toResult,
  log,
  fetchImpl = fetch,
}) => {
  const controller = new AbortController();
  // Bounds a fetch or body read that ignores the abort.
  const timedOut = new Promise((_resolve, reject) =>
    controller.signal.addEventListener('abort', () =>
      reject(new Error(`no answer within ${timeoutMs} ms`)),
    ),
  );
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const unreachable = (e) => {
    log(`[connect] ${path} unreachable: ${e}`);
    return { reachable: false };
  };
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
      return unreachable(e);
    }
    let body;
    try {
      body = await Promise.race([response.json(), timedOut]);
    } catch (e) {
      if (controller.signal.aborted) return unreachable(e);
      log(`[connect] ${path} body is not JSON: ${e}`);
    }
    if (!response.ok) {
      // Connect's `detail` says why; FastAPI's 422 sends a list.
      const detail = isAnswer(body) ? body.detail : undefined;
      log(
        `[connect] ${path} answered ${response.status}${
          detail === undefined ? '' : `: ${JSON.stringify(detail)}`
        }`,
      );
    }
    if (response.ok && body !== undefined && !isAnswer(body)) {
      log(`[connect] ${path} answered a non-object`);
    }
    return toResult(response.ok, body);
  } finally {
    clearTimeout(timer);
  }
};

// what the log shows for a Connect that sends no session id (an older one)
const NO_SESSION_ID = '-';

const sessionIdOf = (body) =>
  isAnswer(body) && typeof body.session_id === 'string'
    ? body.session_id
    : NO_SESSION_ID;

const startConnectSession = async ({ log, fetchImpl }) => {
  let sessionId = NO_SESSION_ID;
  const result = await callConnect({
    path: '/session',
    init: { method: 'POST' },
    timeoutMs: CONNECT_SESSION_TIMEOUT_MS,
    toResult: (ok, body) => {
      sessionId = sessionIdOf(body);
      const mapped = toConnectSessionResult(ok, body);
      // `callConnect` logs a non-2xx and a body that is not an object, not this
      if (ok && isAnswer(body) && mapped.status === 'failed') {
        log(
          `[connect] /session answered 2xx without a boolean launched: ${JSON.stringify(body.launched)}`,
        );
      }
      return mapped;
    },
    log,
    fetchImpl,
  });
  if (result.reachable && result.status === 'launched') {
    log(
      `[connect] /session launched: harness=${result.harness} requested=${result.requested} session_id=${sessionId}`,
    );
  }
  if (result.reachable && result.status === 'not-launched') {
    log(
      `[connect] /session did not launch: requested=${result.requested} reason=${result.reason} error=${JSON.stringify(result.error)} session_id=${sessionId}`,
    );
  }
  return result;
};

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
