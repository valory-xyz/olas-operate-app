import { isEqual } from 'lodash';
import { useEffect, useRef } from 'react';
import styled from 'styled-components';

import { useElectronApi } from '@/hooks';
import { AgentUiBounds } from '@/types/ElectronApi';

/** A hidden overlay has no size, so only open ones can cover the agent UI. */
const OVERLAY_SELECTOR = [
  '.ant-modal-wrap',
  '.ant-drawer',
  '.ant-dropdown',
  '.ant-select-dropdown',
  '.ant-picker-dropdown',
  '.ant-popover',
  '.ant-tooltip',
  '.ant-message',
  '.ant-notification',
].join(',');

type Box = NonNullable<AgentUiBounds>;

const overlaps = (overlay: DOMRect, area: Box) =>
  overlay.width > 0 &&
  overlay.height > 0 &&
  overlay.left < area.x + area.width &&
  area.x < overlay.right &&
  overlay.top < area.y + area.height &&
  area.y < overlay.bottom;

const isCoveredByOverlay = (area: Box) =>
  Array.from(document.querySelectorAll(OVERLAY_SELECTOR)).some((overlay) =>
    overlaps(overlay.getBoundingClientRect(), area),
  );

const CLIPPING_OVERFLOW = /auto|scroll|hidden|clip/;
/** Below this, the agent page reflowed into the visible part shows nothing usable. */
const MIN_VISIBLE_PX = 48;

type Edges = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const intersect = (a: Edges, b: Edges): Edges => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/** The native view can't be clipped, so it covers only the part its scrolling ancestors show. */
const visiblePart = (element: HTMLElement, area: DOMRect): Edges => {
  let visible: Edges = area;
  for (let el = element.parentElement; el; el = el.parentElement) {
    const { overflow, overflowX, overflowY } = getComputedStyle(el);
    if (CLIPPING_OVERFLOW.test(`${overflow} ${overflowX} ${overflowY}`)) {
      visible = intersect(visible, el.getBoundingClientRect());
    }
  }
  return visible;
};

const getAgentUiBounds = (element: HTMLElement): AgentUiBounds => {
  const visible = visiblePart(element, element.getBoundingClientRect());
  const width = visible.right - visible.left;
  const height = visible.bottom - visible.top;
  if (width < MIN_VISIBLE_PX || height < MIN_VISIBLE_PX) return null;
  const bounds = { x: visible.left, y: visible.top, width, height };
  if (isCoveredByOverlay(bounds)) return null;
  return bounds;
};

const Area = styled.div`
  width: 100%;
  height: 100%;
  border-radius: 8px;
`;

/** Placeholder: Electron draws the agent UI in its own view over this area. */
export const AgentUiView = () => {
  const areaRef = useRef<HTMLDivElement>(null);
  const { agentUi } = useElectronApi();
  const setBounds = agentUi?.setBounds;
  const close = agentUi?.close;

  useEffect(() => {
    const area = areaRef.current;
    if (!area || !setBounds) return;

    let lastSent: AgentUiBounds | undefined;
    const report = () => {
      const bounds = getAgentUiBounds(area);
      if (lastSent !== undefined && isEqual(bounds, lastSent)) return;
      lastSent = bounds;
      setBounds(bounds);
    };

    const resizeObserver = new ResizeObserver(report);
    resizeObserver.observe(area);
    const mutationObserver = new MutationObserver(report);
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
    window.addEventListener('resize', report);
    // A scroll moves the area without resizing it; capture sees every container's scroll.
    window.addEventListener('scroll', report, true);
    report();

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', report);
      window.removeEventListener('scroll', report, true);
      close?.();
    };
  }, [setBounds, close]);

  return <Area ref={areaRef} id="agent-ui" />;
};
