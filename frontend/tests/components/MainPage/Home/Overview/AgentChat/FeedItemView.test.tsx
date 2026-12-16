import { render, screen } from '@testing-library/react';
import React from 'react';

import { CHAT_COPY } from '../../../../../../components/MainPage/Home/Overview/AgentChat/constants';
import {
  FeedItemNext,
  FeedItemView,
} from '../../../../../../components/MainPage/Home/Overview/AgentChat/FeedItemView';
import { useServices } from '../../../../../../hooks';
import { FeedItem, formatFeedTime } from '../../../../../../utils/agentChat';
import { beforeRule } from '../../../../../helpers/beforeRule';
import {
  makeFeedAgentMessage,
  makeFeedEvent,
  makeFeedUserMessage,
} from '../../../../../helpers/factories';

jest.mock('../../../../../../hooks', () => ({
  useServices: jest.fn(),
}));

const renderItem = (
  item: FeedItem,
  next?: FeedItemNext,
  hasConnector?: boolean,
) =>
  render(
    <FeedItemView
      item={item}
      next={next}
      hasConnector={hasConnector}
      onRetry={jest.fn()}
      onDismiss={jest.fn()}
    />,
  );

const renderAgentReply = (text: string) =>
  renderItem({ key: 'entry-1', entry: makeFeedAgentMessage(1, { text }) });

describe('FeedItemView agent reply', () => {
  beforeEach(() => {
    (useServices as jest.Mock).mockReturnValue({
      selectedAgentType: 'trader',
    });
  });

  it('renders the markdown the agent writes', () => {
    renderAgentReply('Your **risk** is:\n\n- low\n- capped at `5%`');

    expect(screen.getByText('risk').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('5%').tagName).toBe('CODE');
    expect(screen.queryByText(/\*\*/)).toBeNull();
  });

  it('renders GitHub-flavoured tables', () => {
    renderAgentReply('| Setting | Value |\n| --- | --- |\n| Risk | Low |');

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Low' })).toBeInTheDocument();
  });

  it('opens web links outside the app', () => {
    renderAgentReply('See [the market](https://polymarket.com/event/x).');

    const link = screen.getByRole('link', { name: 'the market' });
    expect(link).toHaveAttribute('href', 'https://polymarket.com/event/x');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows a non-web link as plain text', () => {
    renderAgentReply('Open [settings](file:///etc/passwd).');

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/settings/)).toBeInTheDocument();
  });

  it('renders the HTML formatting agents reply with', () => {
    const { container } = renderAgentReply(
      'Mechs:<br><ul><li><b>0xabc</b></li><li><i>0xdef</i></li></ul>',
    );

    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('br')).not.toBeNull();
    expect(screen.getByText('0xabc').tagName).toBe('B');
    expect(screen.getByText('0xdef').tagName).toBe('I');
    expect(screen.queryByText(/<li>/)).toBeNull();
  });

  it('strips scripts and event handlers from agent HTML', () => {
    const { container } = renderAgentReply(
      '<b onclick="alert(1)">bold</b><script>alert(2)</script><img src=x onerror="alert(3)">',
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('[onclick], [onerror]')).toBeNull();
    expect(screen.getByText('bold').tagName).toBe('B');
  });

  it('keeps the link guard on HTML links', () => {
    renderAgentReply(
      '<a href="javascript:alert(1)">bad</a> <a href="https://olas.network">ok</a>',
    );

    expect(screen.getByRole('link', { name: 'ok' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
  });

  it('shows an image as its alt text without loading it', () => {
    const { container } = renderAgentReply(
      '![market chart](https://example.com/chart.png)',
    );

    expect(container.querySelector('img[src*="chart.png"]')).toBeNull();
    expect(screen.getByText('market chart')).toBeInTheDocument();
  });
});

describe('FeedItemView text selection', () => {
  const ts = 1_760_000_001;

  beforeEach(() => {
    (useServices as jest.Mock).mockReturnValue({
      selectedAgentType: 'trader',
    });
  });

  it('lets the user message be selected but not its time', () => {
    renderItem({
      key: 'entry-1',
      entry: makeFeedUserMessage(1, { text: 'What is my address?' }),
    });

    expect(screen.getByText('What is my address?')).toHaveClass(
      'can-select-text',
    );
    expect(
      screen.getByText(formatFeedTime(ts)).closest('.can-select-text'),
    ).toBeNull();
  });

  it('keeps the failure notice and its buttons non-selectable', () => {
    renderItem({
      key: 'entry-1',
      entry: makeFeedUserMessage(1),
      failure: 'failed',
    });

    expect(screen.getByText('message 1')).toHaveClass('can-select-text');
    [
      screen.getByText(CHAT_COPY.failed),
      screen.getByRole('button', { name: CHAT_COPY.tryAgain }),
      screen.getByRole('button', { name: CHAT_COPY.dismiss }),
    ].forEach((node) => expect(node.closest('.can-select-text')).toBeNull());
  });

  it.each([
    ['unsaved', CHAT_COPY.unsaved],
    ['cancelled-unsaved', CHAT_COPY.cancelledUnsaved],
    ['still-acting', CHAT_COPY.stillActing],
  ] as const)(
    'offers Dismiss but no Try again on a %s message',
    (failure, copy) => {
      renderItem({
        key: 'entry-1',
        entry: makeFeedUserMessage(1),
        failure,
      });

      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: CHAT_COPY.tryAgain }),
      ).toBeNull();
      expect(
        screen.getByRole('button', { name: CHAT_COPY.dismiss }),
      ).toBeInTheDocument();
    },
  );

  it('lets the reply be selected, including its markdown, but not its time', () => {
    renderAgentReply('Send to `0xabc`');

    expect(
      screen.getByText('0xabc').closest('.can-select-text'),
    ).not.toBeNull();
    expect(
      screen.getByText(formatFeedTime(ts)).closest('.can-select-text'),
    ).toBeNull();
  });

  it('lets the event title and every field row be selected but not the time', () => {
    renderItem({
      key: 'entry-1',
      entry: makeFeedEvent(1, {
        title: 'Placed a trade',
        fields: [
          { label: 'Market', value: 'Will it rain?', url: 'https://x.y/m' },
          { label: 'Amount', value: '5 pUSD' },
        ],
      }),
    });

    expect(screen.getByText('Placed a trade')).toHaveClass('can-select-text');
    ['Market:', 'Amount:'].forEach((label) =>
      expect(screen.getByText(label).parentElement).toHaveClass(
        'can-select-text',
      ),
    );
    expect(
      screen.getByRole('link', { name: /Will it rain\?/ }),
    ).toHaveAttribute('href', 'https://x.y/m');
    expect(
      screen.getByText(formatFeedTime(ts)).closest('.can-select-text'),
    ).toBeNull();
  });
});

const timeOf = (ts: number) => screen.getByText(formatFeedTime(ts));

describe('FeedItemView layout', () => {
  beforeEach(() => {
    (useServices as jest.Mock).mockReturnValue({
      selectedAgentType: 'trader',
    });
  });

  describe('agent reply', () => {
    const renderReply = (next?: FeedItemNext, hasConnector?: boolean) =>
      renderItem(
        { key: 'entry-1', entry: makeFeedAgentMessage(1) },
        next,
        hasConnector,
      );
    const rowOf = () => screen.getByAltText('trader').parentElement as Element;

    it('sets the reply at 14/20 (row 134a)', () => {
      renderReply();

      expect(screen.getByText('reply 1').parentElement).toHaveClass('text-sm');
    });

    it('keeps 40 px between the reply and its time, 2 px lower (rows 134b, 134c)', () => {
      renderReply();

      const time = timeOf(1_760_000_001);
      expect(time.parentElement).toHaveStyle({ gap: '40px' });
      expect(getComputedStyle(time).paddingTop).toBe('2px');
    });

    it('keeps 16 px between the avatar and the reply (row 136a)', () => {
      renderReply();

      expect(rowOf()).toHaveStyle({ gap: '16px' });
    });

    it('draws the connector from under the avatar to 8 px above the next event (row 136b)', () => {
      renderReply('event', true);

      const rule = beforeRule(rowOf());
      expect(rule).toContain('top:26px');
      expect(rule).toContain('bottom:-16px');
      expect(rule).toContain('left:9.5px');
      expect(rule).toContain('background:#C3CFDF');
    });

    it('draws no connector on the last item of a day (row 136b)', () => {
      renderReply();

      expect(beforeRule(rowOf())).toBeUndefined();
    });

    it('leaves 16 px under the reply, then the 24 px gap (row 136c)', () => {
      renderReply('event');

      const style = getComputedStyle(rowOf());
      expect(style.paddingBottom).toBe('16px');
      expect(style.marginBottom).toBe('24px');
    });
  });

  describe('user message', () => {
    const renderMessage = (failure?: 'failed', next?: FeedItemNext) =>
      renderItem(
        {
          key: 'entry-1',
          entry: makeFeedUserMessage(1),
          ...(failure && { failure }),
        },
        next,
      );
    const bubbleOf = () =>
      screen.getByText('message 1').parentElement?.parentElement as Element;

    it('pads the bubble 12/16/10 (row 135a)', () => {
      renderMessage();

      expect(getComputedStyle(bubbleOf()).padding).toBe('12px 16px 10px');
    });

    it('sets the message at 14/20 (row 135b)', () => {
      renderMessage();

      expect(screen.getByText('message 1')).toHaveClass('text-sm');
    });

    it('sets the time at 12/16 (row 135c)', () => {
      renderMessage();

      const style = getComputedStyle(timeOf(1_760_000_001));
      expect(style.fontSize).toBe('12px');
      expect(style.lineHeight).toBe('16px');
    });

    it('wraps a long message to a 516 px bubble with the time 2 px under it, at the right (row 135d)', () => {
      renderMessage();

      expect(getComputedStyle(bubbleOf()).maxWidth).toBe('516px');
      const line = getComputedStyle(
        screen.getByText('message 1').parentElement as Element,
      );
      expect(line.flexWrap).toBe('wrap');
      expect(line.columnGap).toBe('12px');
      expect(getComputedStyle(screen.getByText('message 1')).marginBottom).toBe(
        '2px',
      );
      expect(getComputedStyle(timeOf(1_760_000_001)).marginLeft).toBe('auto');
    });

    it.each([
      ['an item follows', 'event' as const, '24px'],
      ['it ends the feed', undefined, '0px'],
    ])(
      'spaces the message 24 px from the next item when %s',
      (_, next, gap) => {
        renderMessage(undefined, next);

        expect(
          getComputedStyle(bubbleOf().parentElement as Element).marginBottom,
        ).toBe(gap);
      },
    );

    it('keeps 8 px between a failed bubble and its note (row 135e)', () => {
      renderMessage('failed');

      expect(bubbleOf().parentElement).toHaveStyle({ gap: '8px' });
    });

    it('sets the failure note and its links at 12/16 (rows 135f, 135g)', () => {
      renderMessage('failed');

      expect(screen.getByText(CHAT_COPY.failed)).toHaveClass('text-xs');
      [CHAT_COPY.tryAgain, CHAT_COPY.dismiss].forEach((name) =>
        expect(screen.getByRole('button', { name })).toHaveClass(
          'btn-text-link',
          'text-xs',
        ),
      );
    });
  });

  describe('event', () => {
    const renderEvent = (next?: FeedItemNext, hasConnector?: boolean) =>
      renderItem(
        {
          key: 'entry-1',
          entry: makeFeedEvent(1, {
            fields: [{ label: 'Amount', value: '5 pUSD' }],
          }),
        },
        next,
        hasConnector,
      );
    const titleRowOf = () =>
      screen.getByText('Placed a trade').parentElement as Element;
    const rowOf = () => titleRowOf().parentElement?.parentElement as Element;
    const fieldsOf = () =>
      screen.getByText('Amount:').parentElement?.parentElement as Element;

    it('centres the dot in a 20 px column, 16 px from the title (row 137a)', () => {
      renderEvent();

      expect(rowOf()).toHaveStyle({ gap: '16px' });
      expect(getComputedStyle(rowOf().firstElementChild as Element).width).toBe(
        '20px',
      );
    });

    it('sets the title at 14/20 (row 137b)', () => {
      renderEvent();

      expect(screen.getByText('Placed a trade')).toHaveClass('text-sm');
    });

    it('sets the title and time on one baseline, 16 px apart, without the dot (row 137c)', () => {
      renderEvent();

      expect(titleRowOf()).toHaveClass('ant-flex-align-baseline');
      expect(titleRowOf()).toHaveStyle({ gap: '16px' });
      expect(titleRowOf()).toContainElement(timeOf(1_760_000_001));
      expect(titleRowOf().children).toHaveLength(2);
    });

    it('runs the connector from the dot through the gap to the next message (row 137d)', () => {
      renderEvent('user', true);

      const rule = beforeRule(rowOf());
      expect(rule).toContain('top:12px');
      expect(rule).toContain('bottom:-24px');
      expect(rule).toContain('background:#C3CFDF');
    });

    it('draws no connector on the last item of a day (row 137d)', () => {
      renderEvent();

      expect(beforeRule(rowOf())).toBeUndefined();
    });

    it('insets the details 24 px from the title, without the side line (row 137e)', () => {
      renderEvent();

      const style = getComputedStyle(fieldsOf());
      expect(style.paddingLeft).toBe('24px');
      expect(style.marginLeft).toBe('0px');
      expect(style.borderLeftStyle).toBe('');
    });

    it('sets the field label and value at 14/20, the value at 500 (rows 137f, 137g)', () => {
      renderEvent();

      expect(screen.getByText('Amount:')).toHaveClass('text-sm');
      expect(screen.getByText('5 pUSD')).toHaveClass(
        'text-sm',
        'font-weight-500',
      );
    });

    it('leaves 20 px to the next event, with no feed gap (row 137h)', () => {
      renderEvent('event');

      const style = getComputedStyle(rowOf());
      expect(style.paddingBottom).toBe('20px');
      expect(style.marginBottom).toBe('0px');
    });

    it('adds the 24 px feed gap after the last event before a message (row 137h)', () => {
      renderEvent('user');

      const style = getComputedStyle(rowOf());
      expect(style.paddingBottom).toBe('8px');
      expect(style.marginBottom).toBe('24px');
    });
  });
});
