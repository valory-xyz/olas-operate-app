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

  it('sends unchanged bounds only once', () => {
    render(<AgentUiView />);
    fireResize();
    fireResize();
    expect(setBounds).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a modal', 'ant-modal-wrap', { x: 0, y: 0, width: 1320, height: 796 }],
    [
      'a dropdown',
      'ant-dropdown',
      { x: 1100, y: 100, width: 160, height: 200 },
    ],
    ['a toast', 'ant-message', { x: 400, y: 110, width: 500, height: 40 }],
  ])(
    'hides the view while %s overlaps the area',
    async (_case, className, rect) => {
      render(<AgentUiView />);

      const overlay = await openOverlay(className, rect);
      expect(setBounds).toHaveBeenLastCalledWith(null);

      await closeOverlay(overlay);
      expect(setBounds).toHaveBeenLastCalledWith(PROFILE_AREA);
    },
  );

  it('keeps the view shown when an overlay is elsewhere or closed', async () => {
    render(<AgentUiView />);

    await openOverlay('ant-tooltip', { x: 10, y: 10, width: 100, height: 30 });
    await openOverlay('ant-modal-wrap', { x: 0, y: 0, width: 0, height: 0 });

    expect(setBounds).toHaveBeenCalledTimes(1);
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

  it('does nothing outside Electron', () => {
    mockUseElectronApi.mockReturnValue({});
    expect(() => render(<AgentUiView />).unmount()).not.toThrow();
  });
});
