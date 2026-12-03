import { CONTENT_TYPE_JSON_UTF8 } from '../../constants/headers';
import { BACKEND_URL_V2 } from '../../constants/urls';
import { AgentChatError, AgentChatService } from '../../service/AgentChat';
import { FeedPage } from '../../types/AgentChat';
import { resetLoggedErrors } from '../../utils/logOnce';
import {
  makeChatReply,
  makeChatReplyWithLaunch,
  makeConnectChatLaunch,
  makeFeedAgentMessage,
  makeFeedEvent,
  makeFeedUserMessage,
} from '../helpers/factories';

const SERVICE_CONFIG_ID = 'sc-123';
const FEED_URL = `${BACKEND_URL_V2}/service/${SERVICE_CONFIG_ID}/feed`;
const CHAT_URL = `${BACKEND_URL_V2}/service/${SERVICE_CONFIG_ID}/chat`;

const mockResponse = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);

const mockTextResponse = (text: string, status: number) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.reject(new SyntaxError('Unexpected token')),
    text: () => Promise.resolve(text),
  } as Response);

const FEED_PAGE: FeedPage = {
  entries: [
    makeFeedEvent(7, {
      fields: [{ label: 'Market', value: 'Will it rain?', url: 'https://x' }],
    }),
  ],
  has_more: true,
};

const CHAT_REPLY = makeChatReply();

const chatReplyWithLaunch = (launch: unknown) =>
  mockResponse(makeChatReplyWithLaunch(launch));

const sendHi = () =>
  AgentChatService.sendAgentChat(SERVICE_CONFIG_ID, {
    text: 'Hi',
    client_id: 'client-1',
  });

const actedOf = (error: unknown) => {
  const outcome = (error as AgentChatError).outcome;
  return outcome?.kind === 'acted' ? outcome.acted : undefined;
};

const launchOf = (error: unknown) => {
  const outcome = (error as AgentChatError).outcome;
  return outcome?.kind === 'saved-unreadable' ? outcome.launch : undefined;
};

describe('AgentChatService', () => {
  const mockFetch = jest.fn();

  beforeEach(() => {
    resetLoggedErrors();
    mockFetch.mockReset();
    global.fetch = mockFetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getAgentFeed', () => {
    it('requests the newest page when no cursor is given', async () => {
      mockFetch.mockReturnValue(mockResponse(FEED_PAGE));

      const page = await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {
        limit: 20,
      });

      expect(mockFetch).toHaveBeenCalledWith(`${FEED_URL}?limit=20`, {
        method: 'GET',
        headers: { ...CONTENT_TYPE_JSON_UTF8 },
      });
      expect(page).toEqual({ ...FEED_PAGE, oldestId: 7, newestId: 7 });
    });

    it('passes the before cursor for older pages', async () => {
      mockFetch.mockReturnValue(mockResponse(FEED_PAGE));

      await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {
        before: 42,
        limit: 20,
      });

      expect(mockFetch.mock.calls[0][0]).toBe(`${FEED_URL}?before=42&limit=20`);
    });

    it("reads an agent line's launch, and keeps the line when its launch is unreadable", async () => {
      const launch = makeConnectChatLaunch();
      mockFetch.mockReturnValue(
        mockResponse({
          entries: [
            { ...makeFeedAgentMessage(8), launch },
            { ...makeFeedAgentMessage(9), launch: { requested: 'codex_cli' } },
          ],
          has_more: false,
        }),
      );

      const page = await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {});

      expect(page.entries).toEqual([
        {
          ...makeFeedAgentMessage(8),
          launch: { ...launch, reason: undefined, error: undefined },
        },
        makeFeedAgentMessage(9),
      ]);
      expect(console.error).toHaveBeenCalledWith(
        `Dropped the launch on ${SERVICE_CONFIG_ID} feed line 9:`,
        expect.any(Array),
      );
    });

    describe('lines that do not match the feed entry contract', () => {
      const validMessage = makeFeedUserMessage(5);
      const DROPPED_LINES = [
        { id: 1, ts: 1, kind: 'event', title: 'No fields' },
        { id: 2, ts: 2, kind: 'message', role: 'system', text: 'x' },
        { id: 3, kind: 'message', role: 'user', text: 'no ts' },
        { id: 4, ts: 4, kind: 'message', role: 'user', text: 'no client_id' },
      ];

      beforeEach(() => {
        mockFetch.mockReturnValue(
          mockResponse({
            entries: [...DROPPED_LINES, validMessage],
            has_more: true,
          }),
        );
      });

      it('are dropped', async () => {
        const page = await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {});

        expect(page.entries).toEqual([validMessage]);
      });

      it('are logged with their id and what did not match', async () => {
        await AgentChatService.getAgentFeed('sc-logged', {});

        expect(console.error).toHaveBeenCalledTimes(DROPPED_LINES.length);
        expect(console.error).toHaveBeenCalledWith(
          'Dropped agent feed line 4:',
          [expect.objectContaining({ code: 'invalid_union' })],
        );
      });

      it('are logged once, not on every poll that returns them again', async () => {
        await AgentChatService.getAgentFeed('sc-polled', {});
        await AgentChatService.getAgentFeed('sc-polled', {});

        expect(console.error).toHaveBeenCalledTimes(DROPPED_LINES.length);
      });

      it("are logged again for another agent's feed with the same ids", async () => {
        await AgentChatService.getAgentFeed('sc-agent-a', {});
        await AgentChatService.getAgentFeed('sc-agent-b', {});

        expect(console.error).toHaveBeenCalledTimes(2 * DROPPED_LINES.length);
      });

      it('still count for the cursor of the next older page', async () => {
        const page = await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {});

        expect(page.oldestId).toBe(1);
      });
    });

    it('keeps the cursors when every line on the page was dropped', async () => {
      mockFetch.mockReturnValue(
        mockResponse({
          entries: [{ id: 40, ts: 40, kind: 'unknown' }],
          has_more: true,
        }),
      );

      const page = await AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {});

      expect(page).toEqual({
        entries: [],
        has_more: true,
        oldestId: 40,
        newestId: 40,
      });
    });

    it.each([
      ['no has_more', { entries: [] }],
      ['no entries', { has_more: false }],
      [
        'an entry without an integer id',
        { entries: [{ id: 'x' }], has_more: false },
      ],
      ['not an object', 'oops'],
    ])('throws on a page with %s', async (_, body) => {
      mockFetch.mockReturnValue(mockResponse(body));

      await expect(
        AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {}),
      ).rejects.toThrow('Unexpected agent feed page');
    });

    it('throws on a non-2xx response', async () => {
      mockFetch.mockReturnValue(mockResponse({ error: 'not found' }, 404));

      await expect(
        AgentChatService.getAgentFeed(SERVICE_CONFIG_ID, {}),
      ).rejects.toThrow('not found');
    });
  });

  describe('sendAgentChat, a body cut mid-stream', () => {
    it.each([200, 503])(
      'is an AgentChatError with the status (%i) and the cut as its cause',
      async (status) => {
        const cut = new TypeError('network error');
        mockFetch.mockReturnValue(
          Promise.resolve({
            ok: status < 300,
            status,
            text: () => Promise.reject(cut),
          } as Response),
        );

        const error = await sendHi().catch((e: unknown) => e);

        expect(error).toBeInstanceOf(AgentChatError);
        expect((error as AgentChatError).status).toBe(status);
        expect((error as AgentChatError).cause).toBe(cut);
      },
    );
  });

  describe('sendAgentChat', () => {
    it('posts the text and client_id and returns the written lines', async () => {
      mockFetch.mockReturnValue(mockResponse(CHAT_REPLY));

      const reply = await sendHi();

      expect(mockFetch).toHaveBeenCalledWith(CHAT_URL, {
        method: 'POST',
        headers: { ...CONTENT_TYPE_JSON_UTF8 },
        body: JSON.stringify({ text: 'Hi', client_id: 'client-1' }),
      });
      expect(reply).toEqual(CHAT_REPLY);
    });

    it("keeps Connect's launch on the reply line", async () => {
      const launch = {
        launched: false,
        harness: 'claude_code_cli',
        requested: 'claude_code_cli',
        reason: 'not_installed',
        error: 'Claude Code is not installed',
      };
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));

      const reply = await sendHi();

      expect(reply.reply.launch).toEqual(launch);
    });

    it.each([
      [
        'harness',
        { harness: 'new_tool', requested: 'claude_code_cli' },
        undefined,
      ],
      [
        'requested',
        { harness: 'claude_code_cli', requested: 'new_tool' },
        'unknown',
      ],
      [
        'reason',
        { harness: 'claude_code_cli', reason: 'new_reason' },
        'unknown',
      ],
      ['error', { harness: 'claude_code_cli', error: 42 }, undefined],
    ])(
      'keeps the launch and reads only an unknown %s as absent or unknown',
      async (field, extra, readAs) => {
        const launch = {
          launched: false,
          requested: 'claude_code_cli',
          error: 'nope',
          ...extra,
        };
        mockFetch.mockReturnValue(chatReplyWithLaunch(launch));

        const reply = await sendHi();

        expect(reply.reply.launch).toEqual({ ...launch, [field]: readAs });
      },
    );

    it('keeps a launch that names no tool, with `requested` undefined', async () => {
      const launch = { launched: false, error: 'workspace not ready' };
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));

      const reply = await sendHi();

      expect(reply.reply.launch).toEqual({
        ...launch,
        harness: undefined,
        requested: undefined,
        reason: undefined,
      });
    });

    it('carries the launch on a 503 whose answer could not be saved', async () => {
      const launch = {
        launched: false,
        requested: 'claude_code_cli',
        reason: 'not_installed',
        error: 'Claude Code is not installed',
      };
      mockFetch.mockReturnValue(
        mockResponse(
          {
            error: 'Done, but this answer could not be saved to the feed.',
            launch,
          },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(error).toBeInstanceOf(AgentChatError);
      expect(error.status).toBe(503);
      expect(error.message).toBe(
        'Done, but this answer could not be saved to the feed.',
      );
      expect(actedOf(error)).toEqual({
        kind: 'read',
        launch: { ...launch, harness: undefined },
      });
    });

    const droppedLaunchLogs = () =>
      (console.error as jest.Mock).mock.calls.filter(([message]) =>
        String(message).startsWith('Dropped the launch'),
      );

    it('marks an applied change, logging no drop, on a 503 whose launch is null', async () => {
      // Connect's APPLIED_UNSAVED for a confirmed change with no hand-off.
      mockFetch.mockReturnValue(
        mockResponse(
          {
            error: 'Done, but this answer could not be saved to the feed.',
            launch: null,
          },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toEqual({ kind: 'applied' });
      expect(droppedLaunchLogs()).toEqual([]);
    });

    it("marks a decline on Connect's 503 for a decline it could not save", async () => {
      mockFetch.mockReturnValue(
        mockResponse(
          {
            error: 'Cancelled, but this answer could not be saved to the feed.',
          },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toEqual({ kind: 'declined' });
    });

    it("marks Connect's still-acting 503 apart from an applied one, though both send launch null", async () => {
      mockFetch.mockReturnValue(
        mockResponse(
          {
            error:
              'Started, but it is taking a while. Check your coding tool before asking again.',
            launch: null,
          },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toEqual({ kind: 'still-acting' });
    });

    it('reads a launch key before the decline words: Connect acted', async () => {
      mockFetch.mockReturnValue(
        mockResponse(
          {
            error: 'Cancelled, but this answer could not be saved to the feed.',
            launch: null,
          },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toEqual({ kind: 'applied' });
    });

    describe('in Electron', () => {
      const logEvent = jest.fn();

      beforeEach(() => {
        logEvent.mockClear();
        Object.assign(window, { electronAPI: { logEvent } });
      });

      afterEach(() => Reflect.deleteProperty(window, 'electronAPI'));

      it('logs a failed answer Connect acted on to electron.log once, naming the client_id and what it did', async () => {
        mockFetch.mockReturnValue(
          mockResponse({ error: 'not saved', launch: null }, 503),
        );

        await sendHi().catch(() => undefined);
        await sendHi().catch(() => undefined);

        expect(logEvent).toHaveBeenCalledTimes(1);
        expect(logEvent).toHaveBeenCalledWith(
          expect.stringMatching(
            /^Connect acted on client_id client-1 but its .* 503 failed: applied$/,
          ),
        );
      });
    });

    it('marks nothing acted on a 503 with neither a launch key nor the decline words', async () => {
      mockFetch.mockReturnValue(
        mockResponse(
          { error: 'The answer could not be saved. Try again.' },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toBeUndefined();
    });

    it('logs no drop for a reply whose launch is null', async () => {
      mockFetch.mockReturnValue(chatReplyWithLaunch(null));

      const reply = await sendHi();

      expect(reply.reply.launch).toBeUndefined();
      expect(droppedLaunchLogs()).toEqual([]);
    });

    it('marks a 503 acted on when its launch cannot be read', async () => {
      mockFetch.mockReturnValue(
        mockResponse(
          { error: 'not saved', launch: { harness: 'codex_cli' } },
          503,
        ),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(actedOf(error)).toEqual({ kind: 'unreadable' });
    });

    it('logs a dropped launch once, not on every feed poll', async () => {
      const launch = { launched: 'twice' };
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));
      await sendHi();
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));
      await sendHi();

      expect(droppedLaunchLogs()).toHaveLength(1);
    });

    it("logs another instance's identical drop, naming its instance", async () => {
      const launch = { launched: 'per instance' };
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));
      await sendHi();
      mockFetch.mockReturnValue(chatReplyWithLaunch(launch));
      await AgentChatService.sendAgentChat('sc-other', {
        text: 'Hi',
        client_id: 'client-1',
      });

      expect(droppedLaunchLogs().map(([message]) => message)).toEqual([
        `Dropped the launch on ${SERVICE_CONFIG_ID} feed line ${CHAT_REPLY.reply.id}:`,
        `Dropped the launch on sc-other feed line ${CHAT_REPLY.reply.id}:`,
      ]);
    });

    it('keeps the reply and drops a launch without a readable `launched`', async () => {
      mockFetch.mockReturnValue(chatReplyWithLaunch({ launched: 'yes' }));

      const reply = await sendHi();

      expect(reply.reply.text).toBe(CHAT_REPLY.reply.text);
      expect(reply.reply.launch).toBeUndefined();
      expect(console.error).toHaveBeenCalledWith(
        `Dropped the launch on ${SERVICE_CONFIG_ID} feed line ${CHAT_REPLY.reply.id}:`,
        expect.any(Array),
      );
    });

    it.each([402, 409, 503, 504, 500])(
      'throws an AgentChatError carrying the %s status',
      async (status) => {
        mockFetch.mockReturnValue(mockResponse({ error: 'nope' }, status));

        const error = await sendHi().catch((e: unknown) => e);

        expect(error).toBeInstanceOf(AgentChatError);
        expect((error as AgentChatError).status).toBe(status);
      },
    );

    it('throws an AgentChatError without a status, caused by the failed request', async () => {
      const failure = new TypeError('Failed to fetch');
      mockFetch.mockRejectedValue(failure);

      const error = await sendHi().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AgentChatError);
      expect((error as AgentChatError).status).toBeUndefined();
      expect((error as AgentChatError).cause).toBe(failure);
    });

    describe('a 200 it cannot read', () => {
      const logEvent = jest.fn();

      beforeEach(() => {
        logEvent.mockClear();
        Object.assign(window, { electronAPI: { logEvent } });
      });

      afterEach(() => Reflect.deleteProperty(window, 'electronAPI'));

      it('is a failure, logged once to electron.log', async () => {
        mockFetch.mockImplementation(() =>
          mockResponse({ reasoning: 'old agent' }),
        );

        const first = await sendHi().catch((e: unknown) => e);
        await sendHi().catch((e: unknown) => e);

        expect(first).toBeInstanceOf(AgentChatError);
        expect(actedOf(first)).toBeUndefined();
        expect(logEvent).toHaveBeenCalledTimes(1);
        expect(logEvent).toHaveBeenCalledWith(
          expect.stringMatching(
            new RegExp(
              `^Unexpected ${SERVICE_CONFIG_ID} chat answer 200 for client_id client-1: `,
            ),
          ),
        );
      });

      it('logs the same unreadable answer again for another message', async () => {
        mockFetch.mockImplementation(() =>
          mockResponse({ reasoning: 'old agent' }),
        );

        await sendHi().catch((e: unknown) => e);
        await AgentChatService.sendAgentChat(SERVICE_CONFIG_ID, {
          text: 'Hi',
          client_id: 'client-2',
        }).catch((e: unknown) => e);

        expect(logEvent).toHaveBeenCalledTimes(2);
        expect(logEvent).toHaveBeenLastCalledWith(
          expect.stringMatching(/ for client_id client-2: /),
        );
      });

      it('is an AgentChatError, logged, when it is not JSON', async () => {
        mockFetch.mockReturnValue(mockTextResponse('<html>oops</html>', 200));

        const error = await sendHi().catch((e: unknown) => e);

        expect(error).toBeInstanceOf(AgentChatError);
        expect((error as AgentChatError).status).toBe(200);
        expect(logEvent).toHaveBeenCalledWith(
          expect.stringMatching(
            /^Unexpected .* chat answer 200 for client_id client-1: not JSON: <html>oops<\/html>$/,
          ),
        );
      });

      it('logs each different non-JSON body, cut to its first 200 characters', async () => {
        const long = 'x'.repeat(200) + 'y';
        mockFetch
          .mockReturnValueOnce(mockTextResponse('<html>oops</html>', 200))
          .mockReturnValueOnce(mockTextResponse(long, 200));

        await sendHi().catch(() => undefined);
        await sendHi().catch(() => undefined);

        expect(logEvent).toHaveBeenCalledTimes(2);
        expect(logEvent).toHaveBeenLastCalledWith(
          expect.stringMatching(new RegExp(`not JSON: ${'x'.repeat(200)}$`)),
        );
      });
    });

    it('carries the readable launch of a 200 it cannot read, which Connect saved', async () => {
      const launch = makeConnectChatLaunch();
      mockFetch.mockReturnValue(
        mockResponse({
          message: { unexpected: true },
          reply: { ...CHAT_REPLY.reply, launch },
        }),
      );

      const error = await sendHi().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AgentChatError);
      expect(actedOf(error)).toBeUndefined();
      expect(launchOf(error)).toEqual({
        ...launch,
        reason: undefined,
        error: undefined,
      });
    });

    it('marks a JSON 200 it cannot read as saved, with no launch when that cannot be read either', async () => {
      mockFetch.mockReturnValue(
        mockResponse({
          message: { unexpected: true },
          reply: { ...CHAT_REPLY.reply, launch: { launched: 'yes' } },
        }),
      );

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(error.outcome).toEqual({ kind: 'saved-unreadable' });
    });

    it('marks nothing as saved for a non-JSON 200, which may not be from Connect', async () => {
      mockFetch.mockReturnValue(mockTextResponse('<html>oops</html>', 200));

      const error = (await sendHi().catch((e: unknown) => e)) as AgentChatError;

      expect(error.outcome).toBeUndefined();
    });

    describe('error message', () => {
      it('uses the error text the middleware sent', async () => {
        mockFetch.mockReturnValue(
          mockResponse({ error: 'The agent did not reply in time.' }, 504),
        );

        await expect(sendHi()).rejects.toThrow(
          'The agent did not reply in time.',
        );
      });

      it('falls back to the raw body when error is not a string', async () => {
        mockFetch.mockReturnValue(
          mockResponse({ error: { detail: 'bad' } }, 500),
        );

        await expect(sendHi()).rejects.toThrow('{"error":{"detail":"bad"}}');
      });

      it('falls back to the raw body when it is not JSON', async () => {
        mockFetch.mockReturnValue(mockTextResponse('Bad Gateway', 502));

        await expect(sendHi()).rejects.toThrow('Bad Gateway');
      });

      it('falls back to a generic message when the body is empty', async () => {
        mockFetch.mockReturnValue(mockTextResponse('', 502));

        await expect(sendHi()).rejects.toThrow('Failed to chat with the agent');
      });
    });
  });
});
