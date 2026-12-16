import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { Feed } from '../../../../../../components/MainPage/Home/Overview/AgentChat/Feed';
import { COLOR } from '../../../../../../constants';
import { useServices } from '../../../../../../hooks';
import { FeedItem } from '../../../../../../utils/agentChat';
import { ONE_DAY_IN_S } from '../../../../../../utils/time';
import { beforeRule } from '../../../../../helpers/beforeRule';
import {
  makeFeedAgentMessage,
  makeFeedEvent,
  makeFeedUserMessage,
} from '../../../../../helpers/factories';

jest.mock('../../../../../../hooks', () => ({
  useServices: jest.fn(),
}));

const makeItemOnDay = (id: number, day: number): FeedItem => {
  const entry = makeFeedEvent(id, { title: `Skipped market ${id}` });
  return {
    key: `entry-${id}`,
    entry: { ...entry, ts: entry.ts + day * ONE_DAY_IN_S },
  };
};

const makeItem = (id: number): FeedItem => makeItemOnDay(id, 0);

const ITEMS: FeedItem[] = [1, 2].map(makeItem);

const dayGroups = () =>
  screen.getAllByText(/\d{4}/).map((tag) => tag.parentElement as HTMLElement);

const titlesIn = (group: HTMLElement) =>
  Array.from(group.textContent?.matchAll(/Skipped market (\d)/g) ?? []).map(
    ([, id]) => Number(id),
  );

// The design values themselves, so a slip in SHADOW or COLOR fails these tests.
const CARD_NEAR_SHADOW =
  '0 13px 8px 0 rgba(170, 193, 203, 0.05), 0 6px 6px 0 rgba(170, 193, 203, 0.09), 0 1px 3px 0 rgba(170, 193, 203, 0.1)';
const FLOATING_TAG_SHADOW = '0 4px 12px 0 rgba(170, 193, 203, 0.18)';
const FLOATING_TAG_BACKGROUND = 'rgba(255, 255, 255, 0.75)';

type FeedProps = React.ComponentProps<typeof Feed>;

const makeProps = (overrides: Partial<FeedProps>): FeedProps => ({
  items: ITEMS,
  isLoading: false,
  isError: false,
  isPollError: false,
  hasOlder: false,
  isFetchingOlder: false,
  isFetchOlderError: false,
  fetchOlder: jest.fn(),
  emptyState: <div>empty</div>,
  onRetry: jest.fn(),
  onDismiss: jest.fn(),
  hasLoaderRow: true,
  ...overrides,
});

const renderFeed = (overrides: Partial<FeedProps>) => {
  const props = makeProps(overrides);
  render(<Feed {...props} />);
  return props;
};

describe('Feed', () => {
  beforeEach(() => {
    (useServices as jest.Mock).mockReturnValue({
      selectedAgentType: 'trader',
    });
  });

  it('shows a day tag above the first entry of each day', () => {
    renderFeed({});

    expect(screen.getAllByText(/Today|Yesterday|\d{4}/)).toHaveLength(1);
  });

  it("groups each day tag with only that day's entries", () => {
    renderFeed({
      items: [
        makeItemOnDay(1, 0),
        makeItemOnDay(2, 0),
        makeItemOnDay(3, 1),
        makeItemOnDay(4, 2),
        makeItemOnDay(5, 2),
      ],
    });

    expect(dayGroups().map(titlesIn)).toEqual([[1, 2], [3], [4, 5]]);
  });

  it('keeps a day group in place when older entries of that day load above', () => {
    const props = makeProps({
      items: [makeItemOnDay(2, 0), makeItemOnDay(3, 0)],
    });
    const { rerender } = render(<Feed {...props} />);
    const [groupBefore] = dayGroups();

    rerender(<Feed {...props} items={[makeItemOnDay(1, 0), ...props.items]} />);

    expect(dayGroups()).toEqual([groupBefore]);
    expect(titlesIn(groupBefore)).toEqual([1, 2, 3]);
  });

  it('gives each run of the same day its own group when days are out of order', () => {
    // React only warns on duplicate sibling keys, so a shared group key would
    // otherwise go unnoticed.
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    try {
      renderFeed({
        items: [makeItemOnDay(1, 0), makeItemOnDay(2, 1), makeItemOnDay(3, 0)],
      });

      expect(dayGroups().map(titlesIn)).toEqual([[1], [2], [3]]);
      const keyWarnings = consoleError.mock.calls.filter((args) =>
        args.join(' ').includes('same key'),
      );
      expect(keyWarnings).toEqual([]);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('joins the events of a day and ends the day without a connector (rows 137d, 137h)', () => {
    renderFeed({ items: [makeItem(1), makeItem(2)] });

    const rowOf = (id: number) =>
      screen.getByText(`Skipped market ${id}`).parentElement?.parentElement
        ?.parentElement as Element;
    expect(beforeRule(rowOf(1))).toContain('bottom:0px');
    expect(beforeRule(rowOf(2))).toBeUndefined();
  });

  it('ends each day without a connector into the next day (rows 136b, 137d)', () => {
    renderFeed({ items: [makeItemOnDay(1, 0), makeItemOnDay(2, 1)] });

    const row = screen.getByText('Skipped market 1').parentElement
      ?.parentElement?.parentElement as Element;
    expect(beforeRule(row)).toBeUndefined();
  });

  it('runs the connector through the gap to 8 px above a reply (row 137h)', () => {
    renderFeed({
      items: [makeItem(1), { key: 'entry-2', entry: makeFeedAgentMessage(2) }],
    });

    const eventRow = screen.getByText('Skipped market 1').parentElement
      ?.parentElement?.parentElement as Element;
    expect(beforeRule(eventRow)).toContain('bottom:-16px');
    expect(getComputedStyle(eventRow).marginBottom).toBe('24px');
  });

  describe('connector beside a user message (rows 136b, 137d)', () => {
    const question = { key: 'entry-2', entry: makeFeedUserMessage(2) };
    const reply = { key: 'entry-3', entry: makeFeedAgentMessage(3) };
    const eventRow = () =>
      screen.getByText('Skipped market 1').parentElement?.parentElement
        ?.parentElement as Element;
    const userRow = () =>
      screen.getByText('message 2').parentElement?.parentElement
        ?.parentElement as Element;

    it('runs on past the message to the reply', () => {
      renderFeed({ items: [makeItem(1), question, reply] });

      expect(beforeRule(eventRow())).toContain('bottom:-24px');
      expect(beforeRule(userRow())).toContain('top:0px');
      expect(beforeRule(userRow())).toContain('bottom:-16px');
    });

    it('stops at the last event while the message has no reply', () => {
      renderFeed({ items: [makeItem(1), question] });

      expect(beforeRule(eventRow())).toBeUndefined();
      expect(beforeRule(userRow())).toBeUndefined();
    });

    it('starts at the first reply of the day', () => {
      renderFeed({ items: [question, reply, makeItem(4)] });

      const replyRow = screen.getByAltText('trader').parentElement as Element;
      expect(beforeRule(userRow())).toBeUndefined();
      expect(beforeRule(replyRow)).toContain('top:26px');
      expect(beforeRule(replyRow)).toContain('bottom:-16px');
    });

    it('runs through two messages in a row to the next event', () => {
      const followUp = { key: 'entry-3', entry: makeFeedUserMessage(3) };
      renderFeed({ items: [makeItem(1), question, followUp, makeItem(4)] });

      const followUpRow = screen.getByText('message 3').parentElement
        ?.parentElement?.parentElement as Element;
      expect(beforeRule(userRow())).toContain('bottom:-24px');
      expect(beforeRule(followUpRow)).toContain('bottom:-16px');
    });
  });

  it('shows the 20 px spinner while the feed loads (row 78b)', () => {
    renderFeed({ isLoading: true });
    expect(
      screen.getByRole('status', { name: 'Loading' }).querySelector('svg'),
    ).toHaveAttribute('width', '20');
  });

  it('shows the 16 px spinner while older entries load (row 78a)', () => {
    renderFeed({ isFetchingOlder: true });
    expect(
      screen.getByRole('status', { name: 'Loading' }).querySelector('svg'),
    ).toHaveAttribute('width', '16');
  });

  it('loads older entries when the loaded ones do not fill the view', () => {
    const { fetchOlder } = renderFeed({ hasOlder: true });

    expect(fetchOlder).toHaveBeenCalledTimes(1);
  });

  it('stops loading older entries after that load failed', () => {
    const { fetchOlder } = renderFeed({
      hasOlder: true,
      isFetchOlderError: true,
    });

    expect(fetchOlder).not.toHaveBeenCalled();
  });

  it('offers to try again when loading older entries failed', () => {
    const { fetchOlder } = renderFeed({
      hasOlder: true,
      isFetchOlderError: true,
    });

    expect(
      screen.getByText("Couldn't load earlier activity."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(fetchOlder).toHaveBeenCalledTimes(1);
  });

  it('shows no load error while older entries load fine', () => {
    renderFeed({ hasOlder: true });

    expect(
      screen.queryByText("Couldn't load earlier activity."),
    ).not.toBeInTheDocument();
  });

  it('shows the load error, not the empty state, when the first load failed', () => {
    renderFeed({ items: [], isError: true });

    expect(
      screen.getByText("Couldn't load the agent's activity."),
    ).toBeInTheDocument();
    expect(screen.queryByText('empty')).toBeNull();
  });

  it('shows the empty state when there is nothing to show', () => {
    renderFeed({ items: [] });

    expect(screen.getByText('empty')).toBeInTheDocument();
  });

  it('flags a failed poll under the empty state', () => {
    renderFeed({ items: [], isPollError: true });

    expect(screen.getByText('empty')).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't load the agent's activity."),
    ).toBeInTheDocument();
  });

  it('flags a failed poll while still showing the loaded entries', () => {
    renderFeed({ isPollError: true });

    expect(
      screen.getByText("Couldn't load the agent's activity."),
    ).toBeInTheDocument();
    expect(screen.getByText('Skipped market 1')).toBeInTheDocument();
  });

  it('centres the empty state vertically, padded 32/0/16 (row 145b)', () => {
    renderFeed({ items: [] });

    const area = screen.getByText('empty').parentElement as HTMLElement;
    expect(getComputedStyle(area).padding).toBe('32px 0px 16px');
    expect(area).toHaveClass('ant-flex-justify-center');
  });

  it('pads the feed 24/24/0/24 above the loader row (row 150a)', () => {
    renderFeed({ hasLoaderRow: true });

    expect(getComputedStyle(screen.getByTestId('feed')).padding).toBe(
      '24px 24px 0px 24px',
    );
  });

  it('keeps 16 px under the feed when no loader row follows', () => {
    renderFeed({ hasLoaderRow: false });

    expect(getComputedStyle(screen.getByTestId('feed')).padding).toBe(
      '24px 24px 16px 24px',
    );
  });

  it('gives the history spinner a 20 px row (row 147a)', () => {
    renderFeed({ isFetchingOlder: true });

    expect(
      screen.getByRole('status', { name: 'Loading' }).parentElement,
    ).toHaveClass('py-2');
  });

  it('draws the day tag in the feed padded 4/10 at radius 8, 12/16 (rows 142a-142c)', () => {
    renderFeed({});

    const style = getComputedStyle(screen.getByText(/\d{4}/));
    expect(style.padding).toBe('4px 10px');
    expect(style.borderRadius).toBe('8px');
    expect(style.lineHeight).toBe('16px');
    expect(style.border).toContain(COLOR.GRAY_3.toLowerCase());
    expect(style.boxShadow).toBe('');
  });

  describe('when Messages only hides every loaded entry', () => {
    it('keeps loading older entries instead of showing the empty state', () => {
      const { fetchOlder } = renderFeed({ items: [], hasOlder: true });

      expect(fetchOlder).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('empty')).toBeNull();
    });

    it('waits for the older entries already loading', () => {
      const { fetchOlder } = renderFeed({
        items: [],
        hasOlder: true,
        isFetchingOlder: true,
      });

      expect(fetchOlder).not.toHaveBeenCalled();
      expect(screen.queryByText('empty')).toBeNull();
    });

    it('offers to try again, not the empty state, when an older load failed', () => {
      const { fetchOlder } = renderFeed({
        items: [],
        hasOlder: true,
        isFetchOlderError: true,
      });

      expect(fetchOlder).not.toHaveBeenCalled();
      expect(screen.queryByText('empty')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(fetchOlder).toHaveBeenCalledTimes(1);
    });

    it('shows the empty state once there are no older entries', () => {
      const { fetchOlder } = renderFeed({ items: [], hasOlder: false });

      expect(fetchOlder).not.toHaveBeenCalled();
      expect(screen.getByText('empty')).toBeInTheDocument();
    });
  });
});

/**
 * jsdom does no layout: scroll sizes are always 0 and scrollTop is not kept.
 * Give the feed's scroll area a fixed layout the tests can change.
 */
describe('Feed scroll position', () => {
  const layout = { scrollHeight: 1000, clientHeight: 400 };
  const scrollTops = new WeakMap<Element, number>();
  const scrollTo = jest.fn();
  const isFeed = (element: HTMLElement) => element.dataset.testid === 'feed';

  beforeAll(() => {
    Object.defineProperties(HTMLElement.prototype, {
      scrollHeight: {
        configurable: true,
        get(this: HTMLElement) {
          return isFeed(this) ? layout.scrollHeight : 0;
        },
      },
      clientHeight: {
        configurable: true,
        get(this: HTMLElement) {
          return isFeed(this) ? layout.clientHeight : 0;
        },
      },
      scrollTop: {
        configurable: true,
        get(this: HTMLElement) {
          return scrollTops.get(this) ?? 0;
        },
        set(this: HTMLElement, value: number) {
          scrollTops.set(this, value);
        },
      },
      scrollTo: { configurable: true, value: scrollTo },
    });
  });

  afterAll(() => {
    ['scrollHeight', 'clientHeight', 'scrollTop', 'scrollTo'].forEach(
      (property) =>
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[
          property
        ],
    );
  });

  beforeEach(() => {
    layout.scrollHeight = 1000;
    layout.clientHeight = 400;
    scrollTo.mockClear();
    (useServices as jest.Mock).mockReturnValue({
      selectedAgentType: 'trader',
    });
  });

  const feedElement = () => screen.getByTestId('feed');

  const scrollFeedTo = (scrollTop: number) => {
    feedElement().scrollTop = scrollTop;
    fireEvent.scroll(feedElement());
  };

  it('opens at the latest entry', () => {
    renderFeed({});

    expect(feedElement().scrollTop).toBe(1000);
  });

  it('follows new entries while at the latest', () => {
    const { rerender } = render(<Feed {...makeProps({})} />);

    layout.scrollHeight = 1200;
    rerender(<Feed {...makeProps({ items: [...ITEMS, makeItem(3)] })} />);

    expect(feedElement().scrollTop).toBe(1200);
    expect(screen.queryByRole('button', { name: 'Jump to latest' })).toBeNull();
  });

  it('stays put on new entries once scrolled up, and offers to jump to the latest', () => {
    const { rerender } = render(<Feed {...makeProps({})} />);
    scrollFeedTo(200);

    layout.scrollHeight = 1200;
    rerender(<Feed {...makeProps({ items: [...ITEMS, makeItem(3)] })} />);

    expect(feedElement().scrollTop).toBe(200);
    fireEvent.click(screen.getByRole('button', { name: 'Jump to latest' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' });
  });

  it('keeps the reader in place when older entries load above', () => {
    const items = [makeItem(5), makeItem(6)];
    const { rerender } = render(<Feed {...makeProps({ items })} />);
    scrollFeedTo(500);

    layout.scrollHeight = 1300;
    rerender(
      <Feed {...makeProps({ items: [makeItem(3), makeItem(4), ...items] })} />,
    );

    expect(feedElement().scrollTop).toBe(800);
  });

  it('draws the jump button as a 32 px square, not a circle, with a 20 px chevron and the card shadow (rows 146a-146c)', () => {
    render(<Feed {...makeProps({})} />);
    scrollFeedTo(200);

    const button = screen.getByRole('button', { name: 'Jump to latest' });
    expect(button).not.toHaveClass('ant-btn-circle');
    const style = getComputedStyle(button);
    expect(style.width).toBe('32px');
    expect(style.height).toBe('32px');
    const strip = (value: string) => value.replace(/\s/g, '');
    expect(strip(style.boxShadow)).toBe(
      strip(`var(--bevel-neutral-default), ${CARD_NEAR_SHADOW}`),
    );
    expect(button.querySelector('svg')).toHaveAttribute('width', '20');
  });

  describe('day tag', () => {
    const tag = () => screen.getByText(/\d{4}/);
    const placeTag = (tagTop: number) => {
      jest
        .spyOn(tag(), 'getBoundingClientRect')
        .mockReturnValue({ top: tagTop } as DOMRect);
      jest
        .spyOn(tag().parentElement as HTMLElement, 'getBoundingClientRect')
        .mockReturnValue({ top: -100 } as DOMRect);
    };

    it('turns translucent white with a blur, a shadow and dark text while it floats (rows 143a-143c)', () => {
      render(<Feed {...makeProps({})} />);
      placeTag(0);
      scrollFeedTo(300);

      const style = getComputedStyle(tag());
      expect(style.background).toBe(FLOATING_TAG_BACKGROUND);
      expect(style.boxShadow).toBe(FLOATING_TAG_SHADOW);
      expect(tag()).toHaveStyle({ color: COLOR.TEXT_NEUTRAL_SECONDARY });
    });

    it('keeps the feed look while it sits at the top of its day (rows 142a, 143a)', () => {
      render(<Feed {...makeProps({})} />);
      placeTag(-100);
      scrollFeedTo(300);

      const style = getComputedStyle(tag());
      expect(tag()).toHaveStyle({
        background: COLOR.BACKGROUND,
        color: COLOR.TEXT_NEUTRAL_TERTIARY,
      });
      expect(style.boxShadow).toBe('');
    });

    it.each([
      ['keeps the feed look', 0.3, ''],
      ['floats', 1, FLOATING_TAG_SHADOW],
    ])('%s %s px below the top of its day', (_, offset, shadow) => {
      render(<Feed {...makeProps({})} />);
      placeTag(-100 + offset);
      scrollFeedTo(300);

      expect(getComputedStyle(tag()).boxShadow).toBe(shadow);
    });

    it('returns to the feed look once it is back at the top of its day (row 143a)', () => {
      render(<Feed {...makeProps({})} />);
      placeTag(0);
      scrollFeedTo(300);
      placeTag(-100);
      scrollFeedTo(100);

      expect(tag()).toHaveStyle({ background: COLOR.BACKGROUND });
      expect(getComputedStyle(tag()).boxShadow).toBe('');
    });

    it('floats only the tag stuck at the top, not one pushed to the bottom of a day above (row 143c)', () => {
      render(
        <Feed
          {...makeProps({
            items: [makeItemOnDay(1, 0), makeItemOnDay(2, 1)],
          })}
        />,
      );
      const [pastTag, stuckTag] = screen.getAllByText(/\d{4}/);
      const place = (element: HTMLElement, top: number) =>
        jest
          .spyOn(element, 'getBoundingClientRect')
          .mockReturnValue({ top } as DOMRect);
      place(pastTag, -200);
      place(pastTag.parentElement as HTMLElement, -400);
      place(stuckTag, 0);
      place(stuckTag.parentElement as HTMLElement, -100);
      scrollFeedTo(300);

      expect(getComputedStyle(stuckTag).boxShadow).toBe(FLOATING_TAG_SHADOW);
      expect(getComputedStyle(pastTag).boxShadow).toBe('');
    });
  });

  it('loads older entries when scrolled near the top', () => {
    const fetchOlder = jest.fn();
    render(<Feed {...makeProps({ hasOlder: true, fetchOlder })} />);

    scrollFeedTo(40);

    expect(fetchOlder).toHaveBeenCalledTimes(1);
  });

  it('leaves loading older entries to Try again after that load failed', () => {
    const fetchOlder = jest.fn();
    render(
      <Feed
        {...makeProps({ hasOlder: true, isFetchOlderError: true, fetchOlder })}
      />,
    );

    scrollFeedTo(40);
    scrollFeedTo(20);

    expect(fetchOlder).not.toHaveBeenCalled();
  });
});
