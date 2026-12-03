import { get, isNil, isObject } from 'lodash';
import { z } from 'zod';

import { BACKEND_URL_V2, CONTENT_TYPE_JSON_UTF8 } from '@/constants';
import {
  ChatActed,
  ChatReply,
  ChatRequest,
  FeedAgentMessageEntry,
  FeedEntry,
  FeedUserMessageEntry,
  LoadedFeedPage,
} from '@/types/AgentChat';
import { ConnectChatLaunch } from '@/types/ConnectSession';
import { ConnectLaunchFieldsSchema } from '@/utils/connectBridge';
import { logErrorOnce } from '@/utils/logOnce';

/** A schema that may parse wider input than it outputs, e.g. via `.catch`. */
type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

const FeedLineSchema = z.object({
  id: z.number().int(),
  ts: z.number(),
});

const FeedUserMessageEntrySchema: z.ZodType<FeedUserMessageEntry> =
  FeedLineSchema.extend({
    kind: z.literal('message'),
    role: z.literal('user'),
    text: z.string(),
    client_id: z.string(),
  });

const ConnectChatLaunchSchema: Schema<ConnectChatLaunch> =
  ConnectLaunchFieldsSchema.extend({ launched: z.boolean() });

const MAX_LOGGED_BODY_CHARS = 200;

const feedLineLabel = (serviceConfigId: string, id: number) =>
  `${serviceConfigId} feed line ${id}`;

/** Only a launch without a readable `launched` is dropped, never the reply. */
const parseLaunch = (
  where: string,
  launch: unknown,
): ConnectChatLaunch | undefined => {
  if (isNil(launch)) return undefined;
  const parsed = ConnectChatLaunchSchema.safeParse(launch);
  if (parsed.success) return parsed.data;
  logErrorOnce(
    `launch:${where}:${JSON.stringify(launch)}`,
    `Dropped the launch on ${where}:`,
    parsed.error.issues,
  );
  return undefined;
};

type RawAgentMessageEntry = Omit<FeedAgentMessageEntry, 'launch'> & {
  launch?: unknown;
};

const withLaunch = (
  where: string,
  { launch, ...entry }: RawAgentMessageEntry,
): FeedAgentMessageEntry => {
  const parsed = parseLaunch(where, launch);
  return parsed ? { ...entry, launch: parsed } : entry;
};

const RawAgentMessageEntrySchema: Schema<RawAgentMessageEntry> =
  FeedLineSchema.extend({
    kind: z.literal('message'),
    role: z.literal('agent'),
    text: z.string(),
    client_id: z.string().optional(),
    launch: z.unknown().optional(),
  });

type RawFeedEntry =
  | Exclude<FeedEntry, FeedAgentMessageEntry>
  | RawAgentMessageEntry;

const RawFeedEntrySchema: Schema<RawFeedEntry> = z.union([
  FeedUserMessageEntrySchema,
  RawAgentMessageEntrySchema,
  FeedLineSchema.extend({
    kind: z.literal('event'),
    title: z.string(),
    fields: z.array(
      z.object({
        label: z.string(),
        value: z.string(),
        url: z.string().optional(),
      }),
    ),
  }),
]);

/** The middleware only serves lines with an integer `id`. */
const FeedPageSchema = z.object({
  entries: z.array(z.object({ id: z.number().int() }).passthrough()),
  has_more: z.boolean(),
});

const RawChatReplySchema = z.object({
  message: FeedUserMessageEntrySchema,
  reply: RawAgentMessageEntrySchema,
});

/** What a failed request still did: Connect acted on a non-2xx, or saved a 2xx Pearl cannot read. */
export type ChatErrorOutcome =
  | { kind: 'acted'; acted: ChatActed }
  | { kind: 'saved-unreadable'; launch?: ConnectChatLaunch };

type AgentChatErrorDetails = {
  /** Set if there was a response. */
  status?: number;
  outcome?: ChatErrorOutcome;
  cause?: unknown;
};

/** A failed chat request. */
export class AgentChatError extends Error {
  readonly status?: number;
  readonly outcome?: ChatErrorOutcome;

  constructor(
    message: string,
    { status, outcome, cause }: AgentChatErrorDetails = {},
  ) {
    super(message, { cause });
    this.name = 'AgentChatError';
    this.status = status;
    this.outcome = outcome;
  }
}

/** Connect's `DECLINED_UNSAVED` words: an unsaved decline carries no other marker. */
const CONNECT_DECLINED_UNSAVED =
  'Cancelled, but this answer could not be saved to the feed.';
/** Connect's `STILL_ACTING` words: its `launch: null` is also `APPLIED_UNSAVED`'s. */
const CONNECT_STILL_ACTING =
  'Started, but it is taking a while. Check your coding tool before asking again.';

const handoffOn = (where: string, launch: unknown): ChatActed | undefined => {
  if (isNil(launch)) return undefined;
  const parsed = parseLaunch(where, launch);
  return parsed ? { kind: 'read', launch: parsed } : { kind: 'unreadable' };
};

/** Connect's failed answer: a `launch` key, even `null`, means it acted. */
const actedOn = (
  where: string,
  failure: unknown,
  message: string,
): ChatActed | undefined => {
  if (message === CONNECT_STILL_ACTING) return { kind: 'still-acting' };
  if (isObject(failure) && 'launch' in failure) {
    return handoffOn(where, failure.launch) ?? { kind: 'applied' };
  }
  return message === CONNECT_DECLINED_UNSAVED
    ? { kind: 'declined' }
    : undefined;
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const errorMessageOf = (body: unknown, text: string, fallback: string) => {
  const error = isObject(body) ? get(body, 'error') : undefined;
  return typeof error === 'string' ? error : text.trim() || fallback;
};

const readErrorMessage = async (response: Response, fallback: string) => {
  const text = await response.text();
  return errorMessageOf(parseJson(text), text, fallback);
};

/**
 * One page of the agent's feed, oldest → newest. Omit `before` for the newest
 * page. Lines that don't match the feed contract are dropped and logged; a
 * page that doesn't is an error.
 */
const getAgentFeed = async (
  serviceConfigId: string,
  { before, limit }: { before?: number; limit?: number },
): Promise<LoadedFeedPage> => {
  const params = new URLSearchParams();
  if (before !== undefined) params.set('before', String(before));
  if (limit !== undefined) params.set('limit', String(limit));
  const query = params.toString();

  const response = await fetch(
    `${BACKEND_URL_V2}/service/${serviceConfigId}/feed${query ? `?${query}` : ''}`,
    { method: 'GET', headers: { ...CONTENT_TYPE_JSON_UTF8 } },
  );
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, 'Failed to fetch agent feed'),
    );
  }

  const page = FeedPageSchema.safeParse(await response.json());
  if (!page.success) {
    throw new Error(`Unexpected agent feed page: ${page.error.message}`);
  }

  const entries = page.data.entries.flatMap((entry) => {
    const parsed = RawFeedEntrySchema.safeParse(entry);
    if (parsed.success) {
      const line = parsed.data;
      return [
        line.kind === 'message' && line.role === 'agent'
          ? withLaunch(feedLineLabel(serviceConfigId, line.id), line)
          : line,
      ];
    }
    // Feed ids are per service, so a dropped line is keyed by both.
    logErrorOnce(
      `line:${serviceConfigId}:${entry.id}`,
      `Dropped agent feed line ${entry.id}:`,
      parsed.error.issues,
    );
    return [];
  });
  return {
    entries,
    has_more: page.data.has_more,
    oldestId: page.data.entries[0]?.id,
    newestId: page.data.entries.at(-1)?.id,
  };
};

/**
 * Sends a chat message to the running agent and waits for its reply.
 * Throws an `AgentChatError` on failure.
 */
const sendAgentChat = async (
  serviceConfigId: string,
  body: ChatRequest,
): Promise<ChatReply> => {
  let response: Response;
  try {
    response = await fetch(
      `${BACKEND_URL_V2}/service/${serviceConfigId}/chat`,
      {
        method: 'POST',
        headers: { ...CONTENT_TYPE_JSON_UTF8 },
        body: JSON.stringify(body),
      },
    );
  } catch (cause) {
    throw new AgentChatError('Failed to reach the agent chat', { cause });
  }

  const answerLabel = `${serviceConfigId} chat answer ${response.status}`;
  // Read once for both outcomes; a stream cut mid-body is still a chat error.
  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    throw new AgentChatError('Failed to read the agent chat answer', {
      status: response.status,
      cause,
    });
  }
  // A non-JSON body reads as undefined rather than throwing a raw SyntaxError.
  const answer = parseJson(text);
  if (!response.ok) {
    const message = errorMessageOf(
      answer,
      text,
      'Failed to chat with the agent',
    );
    const acted = actedOn(answerLabel, answer, message);
    if (acted) {
      // the agent acted although the request failed: electron.log must say so
      logErrorOnce(
        `acted:${serviceConfigId}:${body.client_id}`,
        `Connect acted on client_id ${body.client_id} but its ${answerLabel} failed:`,
        acted.kind,
      );
    }
    throw new AgentChatError(message, {
      status: response.status,
      outcome: acted && { kind: 'acted', acted },
    });
  }

  const reply = RawChatReplySchema.safeParse(answer);
  if (!reply.success) {
    // a proxy page or a cut stream says more than "expected object"
    const logged =
      answer === undefined
        ? `not JSON: ${text.slice(0, MAX_LOGGED_BODY_CHARS)}`
        : reply.error.issues;
    logErrorOnce(
      `reply:${answerLabel}:${JSON.stringify(logged)}`,
      `Unexpected ${answerLabel}:`,
      logged,
    );
    // A JSON 2xx comes from Connect once it saved both lines; a non-JSON one may be a proxy's.
    const launch = parseLaunch(answerLabel, get(answer, ['reply', 'launch']));
    throw new AgentChatError('Unexpected agent chat reply', {
      status: response.status,
      outcome:
        answer === undefined
          ? undefined
          : { kind: 'saved-unreadable', ...(launch && { launch }) },
    });
  }
  return {
    message: reply.data.message,
    reply: withLaunch(
      feedLineLabel(serviceConfigId, reply.data.reply.id),
      reply.data.reply,
    ),
  };
};

export const AgentChatService = {
  getAgentFeed,
  sendAgentChat,
};
