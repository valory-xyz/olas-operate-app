import { get, isNil, isObject } from 'lodash';
import { z } from 'zod';

import { BACKEND_URL_V2, CONTENT_TYPE_JSON_UTF8 } from '@/constants';
import {
  ChatReply,
  ChatRequest,
  FeedAgentMessageEntry,
  FeedEntry,
  FeedUserMessageEntry,
  LoadedFeedPage,
} from '@/types/AgentChat';
import { ConnectChatLaunch } from '@/types/ConnectSession';
import {
  LenientErrorSchema,
  LenientHarnessSchema,
  LenientLaunchReasonSchema,
  toRequested,
} from '@/utils/connectBridge';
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

const ConnectChatLaunchSchema: Schema<ConnectChatLaunch> = z
  .object({
    launched: z.boolean(),
    harness: LenientHarnessSchema,
    requested: z.unknown(),
    reason: LenientLaunchReasonSchema,
    error: LenientErrorSchema,
  })
  .transform(({ requested, ...launch }) => ({
    ...launch,
    requested: toRequested(requested),
  }));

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

/** The agent line as served, its `launch` not yet read. */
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

/**
 * What Connect did although its answer failed: ran a hand-off (whose launch
 * Pearl read, or could not), applied a change with no launch, or cancelled
 * the proposal. Either way the proposal is gone, so a resend would pay.
 */
export type ChatActed =
  | { kind: 'read'; launch: ConnectChatLaunch }
  | { kind: 'unreadable' }
  | { kind: 'applied' }
  | { kind: 'declined' };

/** A failed chat request: `status` if there was a response, `acted` if Connect acted on it. */
export class AgentChatError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly acted?: ChatActed,
  ) {
    super(message);
    this.name = 'AgentChatError';
  }
}

/**
 * Connect's `DECLINED_UNSAVED` words (connect `server/chat_routes.py`): its
 * 503 for a decline it could not save carries no other marker.
 */
export const CONNECT_DECLINED_UNSAVED =
  'Cancelled, but this answer could not be saved to the feed.';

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
          ? withLaunch(`${serviceConfigId} feed line ${line.id}`, line)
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
  } catch {
    throw new AgentChatError('Failed to reach the agent chat');
  }

  const answerLabel = `${serviceConfigId} chat answer ${response.status}`;
  if (!response.ok) {
    const text = await response.text();
    const failure = parseJson(text);
    const message = errorMessageOf(
      failure,
      text,
      'Failed to chat with the agent',
    );
    throw new AgentChatError(
      message,
      response.status,
      actedOn(answerLabel, failure, message),
    );
  }

  const answer: unknown = await response.json();
  const reply = RawChatReplySchema.safeParse(answer);
  if (!reply.success) {
    logErrorOnce(
      `reply:${answerLabel}:${JSON.stringify(reply.error.issues)}`,
      `Unexpected ${answerLabel}:`,
      reply.error.issues,
    );
    throw new AgentChatError(
      'Unexpected agent chat reply',
      response.status,
      handoffOn(answerLabel, get(answer, ['reply', 'launch'])),
    );
  }
  return {
    message: reply.data.message,
    reply: withLaunch(
      `${serviceConfigId} feed line ${reply.data.reply.id}`,
      reply.data.reply,
    ),
  };
};

export const AgentChatService = {
  getAgentFeed,
  sendAgentChat,
};
