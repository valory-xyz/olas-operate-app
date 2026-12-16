const POPOVER =
  '0 36px 14px 0 rgba(115, 132, 156, 0.01), 0 20px 12px 0 rgba(115, 132, 156, 0.05), 0 9px 9px 0 rgba(115, 132, 156, 0.09), 0 2px 5px 0 rgba(115, 132, 156, 0.1)';

/** Elevation shadows of the Pearl design library; multi-layer ones list layers far to near. */
export const SHADOW = {
  CARD: '0 23px 9px 0 rgba(170, 193, 203, 0.01), 0 13px 8px 0 rgba(170, 193, 203, 0.05), 0 6px 6px 0 rgba(170, 193, 203, 0.09), 0 1px 3px 0 rgba(170, 193, 203, 0.1)',
  /** Elevation/Card without its faintest, farthest layer. */
  CARD_NEAR:
    '0 13px 8px 0 rgba(170, 193, 203, 0.05), 0 6px 6px 0 rgba(170, 193, 203, 0.09), 0 1px 3px 0 rgba(170, 193, 203, 0.1)',
  CARD_LARGE:
    '0 74px 21px 0 rgba(170, 193, 203, 0), 0 47px 19px 0 rgba(170, 193, 203, 0.01), 0 26px 16px 0 rgba(170, 193, 203, 0.05), 0 12px 12px 0 rgba(170, 193, 203, 0.09), 0 3px 6px 0 rgba(170, 193, 203, 0.1)',
  POPOVER,
  /** The popover elevation with the translucent white rim in front of it. */
  POPOVER_EDGED: `0 0 0 3px rgba(255, 255, 255, 0.4), ${POPOVER}`,
  TOAST:
    '0 46px 19px 0 rgba(115, 132, 156, 0.02), 0 26px 16px 0 rgba(115, 132, 156, 0.08), 0 12px 12px 0 rgba(115, 132, 156, 0.13), 0 3px 6px 0 rgba(115, 132, 156, 0.15)',
  FLOATING_BUTTON:
    '0 27px 7px 0 rgba(170, 193, 203, 0.01), 0 17px 7px 0 rgba(170, 193, 203, 0.04), 0 10px 6px 0 rgba(170, 193, 203, 0.15), 0 4px 4px 0 rgba(170, 193, 203, 0.26), 0 1px 2px 0 rgba(170, 193, 203, 0.29)',
  SWITCH_HANDLE:
    '0 6px 2px 0 rgba(53, 0, 82, 0), 0 4px 2px 0 rgba(53, 0, 82, 0.01), 0 2px 1px 0 rgba(53, 0, 82, 0.05), 0 1px 1px 0 rgba(53, 0, 82, 0.09), 0 0 1px 0 rgba(53, 0, 82, 0.1)',
  FLOATING_TAG: '0 4px 12px 0 rgba(170, 193, 203, 0.18)',
  MODAL_RING: '0 0 0 3px rgba(255, 255, 255, 0.25)',
} as const;

/** Body style of the app's elevated popovers. */
export const POPOVER_BODY_STYLE = {
  borderRadius: 12,
  boxShadow: SHADOW.POPOVER_EDGED,
};
