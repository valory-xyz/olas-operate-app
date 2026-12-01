/**
 * Contract for the Connect agent's local `POST /session` endpoint.
 *
 * The Connect agent's "brain" is a local Claude Code session. When the agent is
 * running, `POST http://127.0.0.1:8716/session` (re)launches that session and
 * the frontend surfaces the result. The request is issued by the Electron main
 * process (`connect-start-session`), not the renderer: the agent's server
 * enables no CORS, so a renderer fetch to it never leaves the browser.
 *
 * The failure state shown to the user is derived from the HTTP status +
 * `launched`, NOT from `harness` (which the server always sends and so can't
 * discriminate):
 * - a well-formed `200 { launched: false }` → the deep link wouldn't open, i.e.
 *   no Claude harness is installed (or the wrong one is selected) → prompt to
 *   download / surface the server message;
 * - anything else (transport error, or a non-2xx like `400` unknown-harness /
 *   `503` not-ready) → treated as a transient, retryable launch failure.
 *
 * OCB is the exception: a failed `ocb_cli` launch never falls back, and the
 * server's `reason` tells a failed install from a failed launch.
 */

/**
 * Harness the agent launched (or attempted to launch) — every value in the
 * agent server's `HARNESSES` tuple, Claude Code and Codex alike. Listed in
 * the order an unnamed launch falls back through (`workspace.py` →
 * `DEEP_LINKS`, then the terminal commands), so a Codex value is a
 * reachable answer rather than a theoretical one.
 */
export const CONNECT_HARNESSES = [
  'claude_code_cli',
  'codex_desktop',
  'claude_code_desktop',
  'codex_cli',
  'ocb_cli',
] as const;
export type ConnectHarness = (typeof CONNECT_HARNESSES)[number];

/** Why a `200 { launched: false }` launch failed. */
export const CONNECT_LAUNCH_REASONS = [
  'not_installed',
  'install_failed',
  'launch_failed',
] as const;
export type ConnectLaunchReason = (typeof CONNECT_LAUNCH_REASONS)[number];

/**
 * How a launch attempt ended: `failed` never got a usable answer from
 * `POST /session` (transport, non-2xx, malformed); `not-launched` is a 2xx
 * whose session did not open.
 */
export type ConnectLaunchStatus = 'launched' | 'not-launched' | 'failed';

/** Outcome of attempting to launch the session; `reachable: false` is a transport error. */
export type ConnectSessionResult =
  | {
      reachable: true;
      status: ConnectLaunchStatus;
      /** The tool that opened, after any fallback. */
      harness?: ConnectHarness;
      requested?: ConnectHarness;
      /** Connect named a tool Pearl doesn't know, so `requested` was dropped. */
      isRequestedUnknown?: boolean;
      reason?: ConnectLaunchReason;
      /** Connect's message: `error` on a 2xx, `detail` on a 4xx/5xx. */
      error?: string;
    }
  | { reachable: false };

/**
 * Which error state to surface for the Connect session:
 * - `not-installed`: the deep link wouldn't open → no Claude installed (or the
 *   wrong harness is selected) → prompt to download / surface the server message.
 * - `launch-failed`: transport error, or a non-2xx (unknown harness / not-ready
 *   / malformed) response → transient, retryable.
 * - `ocb-install-failed` / `ocb-launch-failed`: OCB was selected and Connect
 *   could not install it, or could not open it → retryable; Connect installs
 *   OCB itself, so there is nothing to download.
 * - `unknown-tool-failed`: a tool Pearl has no name for didn't open →
 *   retryable, with copy that names no tool.
 */
export type ConnectSessionErrorKind =
  | 'not-installed'
  | 'launch-failed'
  | 'ocb-install-failed'
  | 'ocb-launch-failed'
  | 'unknown-tool-failed';

/** A field is undefined when Connect doesn't report it or Pearl can't use it. */
export type ConnectSettingsResult =
  | {
      reachable: true;
      ok: true;
      harness?: ConnectHarness;
      minutesPerRun?: number;
    }
  | { reachable: true; ok: false }
  | { reachable: false };

/** What the Electron bridge returns: Connect's values, not yet validated. */
export type ConnectSessionBridgeResult =
  | {
      reachable: true;
      ok: boolean;
      launched: boolean;
      harness?: unknown;
      requested?: unknown;
      reason?: unknown;
      error?: unknown;
    }
  | { reachable: false };

/** What the Electron bridge returns: Connect's values, not yet validated. */
export type ConnectSettingsBridgeResult =
  | { reachable: true; ok: true; harness?: unknown; minutesPerRun?: unknown }
  | { reachable: true; ok: false }
  | { reachable: false };

/** The agent reply line's `launch`, validated: a hand-off's `POST /session` answer. */
export type ConnectChatLaunch = {
  launched: boolean;
  harness?: ConnectHarness;
  requested?: ConnectHarness;
  reason?: ConnectLaunchReason;
  error?: string;
  /** Connect named the tool it aimed for, so `POST /session` answered. */
  reachedSession: boolean;
};
