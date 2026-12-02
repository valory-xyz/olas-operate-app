/** Contracts for the Connect agent's local server; Electron main calls it because it enables no CORS. */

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

/** The tool a launch aimed for, or `unknown` for one Pearl has no name for. */
export type ConnectRequested = ConnectHarness | 'unknown';

/** `failed`: no usable 2xx from `POST /session`; `not-launched`: a 2xx whose session did not open. */
export type ConnectLaunchStatus = 'launched' | 'not-launched' | 'failed';

/** Outcome of attempting to launch the session; `reachable: false` is a transport error. */
export type ConnectSessionResult =
  | {
      reachable: true;
      status: ConnectLaunchStatus;
      /** The tool that opened, after any fallback. */
      harness?: ConnectHarness;
      requested?: ConnectRequested;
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
      /** Computed by Electron main from Connect's answer. */
      status: ConnectLaunchStatus;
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
  /** Absent when Connect does not name one. */
  requested?: ConnectRequested;
  reason?: ConnectLaunchReason;
  error?: string;
};
