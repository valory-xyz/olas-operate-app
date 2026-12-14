import { isEqual } from 'lodash';
import { useEffect, useRef } from 'react';
import styled from 'styled-components';

import { useElectronApi } from '@/hooks';
import { AgentUiBounds } from '@/types/ElectronApi';

/**
 * Pearl's overlays: modals, drawers, dropdowns, popovers, tooltips and toasts.
 * A hidden one has no size, so only the open ones can cover the agent UI.
 */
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

/** The area's bounds, or `null` while it has no size or an overlay covers it. */
export const getAgentUiBounds = (element: HTMLElement): AgentUiBounds => {
  const area = element.getBoundingClientRect();
  if (area.width === 0 || area.height === 0) return null;
  if (isCoveredByOverlay(area)) return null;
  return { x: area.x, y: area.y, width: area.width, height: area.height };
};

const Area = styled.div`
  width: 100%;
  height: 100%;
  border-radius: 8px;
`;

/**
 * Holds the place of the agent UI, which Electron draws in its own view over
 * this area. Reports the area's bounds as they change, `null` while a Pearl
 * overlay covers it, and closes the view on unmount.
 */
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
    report();

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', report);
      close?.();
    };
  }, [setBounds, close]);

  return <Area ref={areaRef} id="agent-ui" />;
};
