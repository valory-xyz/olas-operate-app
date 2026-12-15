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

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.width > 0 &&
  a.height > 0 &&
  a.left < b.right &&
  b.left < a.right &&
  a.top < b.bottom &&
  b.top < a.bottom;

const isCoveredByOverlay = (area: DOMRect) =>
  Array.from(document.querySelectorAll(OVERLAY_SELECTOR)).some((overlay) =>
    overlaps(overlay.getBoundingClientRect(), area),
  );

const CLIPPING_OVERFLOW = /auto|scroll|hidden|clip/;
/** Layout rounding can put the area a fraction of a pixel past its container. */
const CLIP_TOLERANCE_PX = 1;

const isInside = (area: DOMRect, clip: DOMRect) =>
  area.left >= clip.left - CLIP_TOLERANCE_PX &&
  area.top >= clip.top - CLIP_TOLERANCE_PX &&
  area.right <= clip.right + CLIP_TOLERANCE_PX &&
  area.bottom <= clip.bottom + CLIP_TOLERANCE_PX;

/** The native view can't be clipped, so any part scrolled out of a container hides it. */
const isClippedByAncestor = (element: HTMLElement, area: DOMRect) => {
  for (let el = element.parentElement; el; el = el.parentElement) {
    const { overflow, overflowX, overflowY } = getComputedStyle(el);
    if (!CLIPPING_OVERFLOW.test(`${overflow} ${overflowX} ${overflowY}`)) {
      continue;
    }
    if (!isInside(area, el.getBoundingClientRect())) return true;
  }
  return false;
};

const getAgentUiBounds = (element: HTMLElement): AgentUiBounds => {
  const area = element.getBoundingClientRect();
  if (area.width === 0 || area.height === 0) return null;
  if (isCoveredByOverlay(area)) return null;
  if (isClippedByAncestor(element, area)) return null;
  return { x: area.x, y: area.y, width: area.width, height: area.height };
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
