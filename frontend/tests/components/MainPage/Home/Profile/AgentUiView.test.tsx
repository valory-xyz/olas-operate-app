import { render } from '@testing-library/react';
import { act } from 'react';

import { AgentUiView } from '../../../../../components/MainPage/Home/Profile/AgentUiView';
import { useElectronApi } from '../../../../../hooks';

jest.mock('../../../../../hooks', () => ({
  useElectronApi: jest.fn(),
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

const mockUseElectronApi = useElectronApi as jest.Mock;

type Rect = { x: number; y: number; width: number; height: number };

const domRect = ({ x, y, width, height }: Rect) =>
  ({
    x,
    y,
    width,
    height,
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  }) as DOMRect;

const PROFILE_AREA: Rect = { x: 248, y: 120, width: 1040, height: 640 };

/** Gives `element` a layout box; jsdom lays nothing out. */
const placeAt = (element: Element, rect: Rect) => {
  element.getBoundingClientRect = () => domRect(rect);
};

let resizeCallbacks: ResizeObserverCallback[] = [];

/** Fires the area's ResizeObserver, as a layout change would. */
const fireResize = () =>
  act(() => {
    resizeCallbacks.forEach((callback) => callback([], {} as ResizeObserver));
  });

/** Adds an overlay at `rect`; MutationObserver callbacks run as microtasks. */
const openOverlay = async (className: string, rect: Rect) => {
  const overlay = document.createElement('div');
  overlay.className = className;
  placeAt(overlay, rect);
  await act(async () => {
    document.body.appendChild(overlay);
  });
  return overlay;
};

const closeOverlay = async (overlay: HTMLElement) => {
  await act(async () => {
    overlay.remove();
  });
};

describe('AgentUiView', () => {
  const setBounds = jest.fn();
  const close = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    resizeCallbacks = [];
    global.ResizeObserver = jest.fn((callback: ResizeObserverCallback) => {
      resizeCallbacks.push(callback);
      return {
        observe: jest.fn(),
        unobserve: jest.fn(),
        disconnect: jest.fn(),
      };
    }) as unknown as typeof ResizeObserver;
    mockUseElectronApi.mockReturnValue({ agentUi: { setBounds, close } });
    jest
      .spyOn(HTMLDivElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(domRect(PROFILE_AREA));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('shows the view over the Profile area when mounted', () => {
    render(<AgentUiView />);
    expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
  });

  it('updates the bounds when the area is resized or moved', () => {
    const { container } = render(<AgentUiView />);
    const resized = { x: 248, y: 96, width: 900, height: 600 };
    placeAt(container.firstElementChild!, resized);

    fireResize();

    expect(setBounds).toHaveBeenLastCalledWith(resized);
  });

  it('follows window resizes', () => {
    const { container } = render(<AgentUiView />);
    const resized = { x: 200, y: 120, width: 700, height: 500 };
    placeAt(container.firstElementChild!, resized);

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(setBounds).toHaveBeenLastCalledWith(resized);
  });

  describe('inside a scrolling container', () => {
    const renderInScroller = (
      overflow = 'auto',
      scrollerRect = PROFILE_AREA,
    ) => {
      const { container } = render(
        <div style={{ overflow }}>
          <AgentUiView />
        </div>,
      );
      const scroller = container.firstElementChild as HTMLElement;
      const area = scroller.firstElementChild as HTMLElement;
      placeAt(scroller, scrollerRect);
      const scroll = (to: Rect) => {
        placeAt(area, to);
        act(() => {
          // Scroll events don't bubble; the view listens in the capture phase.
          scroller.dispatchEvent(new Event('scroll'));
        });
      };
      return { scroll };
    };

    it('follows a scroll that moves the area without resizing it', () => {
      const { scroll } = renderInScroller('auto', {
        ...PROFILE_AREA,
        y: 0,
        height: 1000,
      });
      const moved = { ...PROFILE_AREA, y: PROFILE_AREA.y + 0.5 };
      scroll(moved);
      expect(setBounds).toHaveBeenLastCalledWith(moved);
    });

    it.each([
      [
        'top',
        { ...PROFILE_AREA, y: PROFILE_AREA.y - 80 },
        { ...PROFILE_AREA, height: PROFILE_AREA.height - 80 },
      ],
      [
        'bottom',
        { ...PROFILE_AREA, y: PROFILE_AREA.y + 80 },
        {
          ...PROFILE_AREA,
          y: PROFILE_AREA.y + 80,
          height: PROFILE_AREA.height - 80,
        },
      ],
      [
        'left',
        { ...PROFILE_AREA, x: PROFILE_AREA.x - 80 },
        { ...PROFILE_AREA, width: PROFILE_AREA.width - 80 },
      ],
      [
        'right',
        { ...PROFILE_AREA, x: PROFILE_AREA.x + 80 },
        {
          ...PROFILE_AREA,
          x: PROFILE_AREA.x + 80,
          width: PROFILE_AREA.width - 80,
        },
      ],
    ])(
      'shrinks the view to the visible part when the area passes the %s edge, and restores it',
      (_edge, scrolled, visible) => {
        const { scroll } = renderInScroller();
        scroll(scrolled);
        expect(setBounds).toHaveBeenLastCalledWith(visible);

        scroll(PROFILE_AREA);
        expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
      },
    );

    it.each(['auto', 'scroll', 'hidden', 'clip'])(
      'treats overflow: %s as clipping',
      (overflow) => {
        const { scroll } = renderInScroller(overflow);
        scroll({ ...PROFILE_AREA, y: PROFILE_AREA.y - 80 });
        expect(setBounds).toHaveBeenLastCalledWith({
          ...PROFILE_AREA,
          height: PROFILE_AREA.height - 80,
        });
      },
    );

    it('ignores an ancestor that does not clip', () => {
      const { scroll } = renderInScroller('visible');
      const moved = { ...PROFILE_AREA, y: PROFILE_AREA.y - 80 };
      scroll(moved);
      expect(setBounds).toHaveBeenLastCalledWith(moved);
    });

    it('shows the visible part of an area taller than its container', () => {
      const { scroll } = renderInScroller();
      scroll({ ...PROFILE_AREA, y: PROFILE_AREA.y - 100, height: 2000 });
      expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
    });

    it('hides the view when less than the minimum is visible, and shows it again', () => {
      const { scroll } = renderInScroller();
      scroll({ ...PROFILE_AREA, y: PROFILE_AREA.y - PROFILE_AREA.height + 47 });
      expect(setBounds).toHaveBeenLastCalledWith(null);

      scroll({ ...PROFILE_AREA, y: PROFILE_AREA.y - PROFILE_AREA.height + 48 });
      expect(setBounds).toHaveBeenLastCalledWith({
        ...PROFILE_AREA,
        height: 48,
      });
    });

    it('keeps the view when an overlay covers only the scrolled-out part', async () => {
      const { scroll } = renderInScroller();
      scroll({ ...PROFILE_AREA, y: PROFILE_AREA.y - 200 });
      await openOverlay('ant-dropdown', {
        x: PROFILE_AREA.x,
        y: PROFILE_AREA.y - 200,
        width: 200,
        height: 150,
      });
      expect(setBounds).toHaveBeenLastCalledWith({
        ...PROFILE_AREA,
        height: PROFILE_AREA.height - 200,
      });
    });
  });

  it('sends unchanged bounds only once', () => {
    render(<AgentUiView />);
    fireResize();
    fireResize();
    expect(setBounds).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ant-modal-wrap', { x: 0, y: 0, width: 1320, height: 796 }],
    ['ant-drawer', { x: 900, y: 0, width: 420, height: 796 }],
    ['ant-dropdown', { x: 1100, y: 100, width: 160, height: 200 }],
    ['ant-select-dropdown', { x: 300, y: 200, width: 200, height: 160 }],
    ['ant-picker-dropdown', { x: 300, y: 200, width: 280, height: 300 }],
    ['ant-popover', { x: 600, y: 300, width: 240, height: 120 }],
    ['ant-tooltip', { x: 600, y: 130, width: 120, height: 32 }],
    ['ant-message', { x: 400, y: 110, width: 500, height: 40 }],
    ['ant-notification', { x: 1000, y: 120, width: 300, height: 90 }],
  ])('hides the view while %s overlaps the area', async (className, rect) => {
    render(<AgentUiView />);

    const overlay = await openOverlay(className, rect);
    expect(setBounds).toHaveBeenLastCalledWith(null);

    await closeOverlay(overlay);
    expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
  });

  const { x, y, width, height } = PROFILE_AREA;
  it.each([
    ['elsewhere', { x: 10, y: 10, width: 100, height: 30 }],
    [
      'touching the left edge',
      { x: x - 100, y: y + 10, width: 100, height: 40 },
    ],
    [
      'touching the right edge',
      { x: x + width, y: y + 10, width: 100, height: 40 },
    ],
    ['touching the top edge', { x: x + 10, y: y - 40, width: 100, height: 40 }],
    [
      'touching the bottom edge',
      { x: x + 10, y: y + height, width: 100, height: 40 },
    ],
    [
      'inside but with no width',
      { x: x + 10, y: y + 10, width: 0, height: 40 },
    ],
    [
      'inside but with no height',
      { x: x + 10, y: y + 10, width: 40, height: 0 },
    ],
  ])('keeps the view shown for an overlay %s', async (_case, rect) => {
    render(<AgentUiView />);

    await openOverlay('ant-tooltip', rect);

    expect(setBounds).toHaveBeenCalledTimes(1);
    expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
  });

  it('shows the view again when an open modal is hidden rather than removed', async () => {
    render(<AgentUiView />);
    const modal = await openOverlay('ant-modal-wrap', {
      x: 0,
      y: 0,
      width: 1320,
      height: 796,
    });
    expect(setBounds).toHaveBeenLastCalledWith(null);

    // antd keeps a closed modal in the DOM with display: none, which has no box.
    placeAt(modal, { x: 0, y: 0, width: 0, height: 0 });
    await act(async () => {
      modal.style.display = 'none';
    });

    expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
  });

  it('hides the view while the area has no size', () => {
    const { container } = render(<AgentUiView />);
    placeAt(container.firstElementChild!, { x: 0, y: 0, width: 0, height: 0 });

    fireResize();

    expect(setBounds).toHaveBeenLastCalledWith(null);
  });

  it('closes the view when the Profile tab is left', () => {
    const { unmount } = render(<AgentUiView />);
    expect(close).not.toHaveBeenCalled();

    unmount();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('reports nothing once the Profile tab is left', async () => {
    const { container, unmount } = render(<AgentUiView />);
    const area = container.firstElementChild!;
    const observer = (global.ResizeObserver as unknown as jest.Mock).mock
      .results[0].value;
    unmount();
    setBounds.mockClear();
    placeAt(area, { x: 1, y: 1, width: 10, height: 10 });

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await openOverlay('ant-modal-wrap', {
      x: 0,
      y: 0,
      width: 1320,
      height: 796,
    });

    expect(setBounds).not.toHaveBeenCalled();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('does nothing outside Electron', () => {
    mockUseElectronApi.mockReturnValue({});
    expect(() => render(<AgentUiView />).unmount()).not.toThrow();
  });
});
