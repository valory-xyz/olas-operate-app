import { COLOR } from '@/constants';

type FireV1Props = {
  isActive?: boolean;
  /** 16 px flame without its tile, coloured like the other black button icons. */
  isBare?: boolean;
};

const TILE_PATH =
  'M1 7C1 3.68629 3.68629 1 7 1H17C20.3137 1 23 3.68629 23 7V17C23 20.3137 20.3137 23 17 23H7C3.68629 23 1 20.3137 1 17V7Z';

const getFlameColors = (isActive: boolean, isBare: boolean) => {
  if (isBare) {
    return isActive
      ? {
          inner: COLOR.ICON_COLOR.YELLOW,
          innerOpacity: 1,
          outer: COLOR.ICON_COLOR.ORANGE,
          outerOpacity: 0.9,
        }
      : {
          inner: COLOR.BLACK,
          innerOpacity: 0.2,
          outer: COLOR.BLACK,
          outerOpacity: 0.9,
        };
  }
  return isActive
    ? {
        inner: COLOR.ICON_COLOR.YELLOW,
        innerOpacity: 1,
        outer: COLOR.ICON_COLOR.ORANGE,
        outerOpacity: 1,
      }
    : {
        inner: COLOR.TEXT_NEUTRAL_TERTIARY,
        innerOpacity: 0.4,
        outer: COLOR.TEXT_NEUTRAL_TERTIARY,
        outerOpacity: 0.9,
      };
};

export const FireV1 = ({ isActive = false, isBare = false }: FireV1Props) => {
  const { inner, innerOpacity, outer, outerOpacity } = getFlameColors(
    isActive,
    isBare,
  );
  const size = isBare ? 16 : 24;

  return (
    <svg
      width={size}
      height={size}
      // The bare flame's box is cropped to the flame, which spans 14.5 units.
      viewBox={isBare ? '4.8 5 14.5 14.5' : '0 0 24 24'}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {!isBare &&
        (isActive ? (
          <path opacity="0.15" d={TILE_PATH} fill={COLOR.ICON_COLOR.ORANGE} />
        ) : (
          <path d={TILE_PATH} fill={COLOR.GRAY_3} />
        ))}
      <path
        opacity={innerOpacity}
        d="M11.9999 19.5001C10.4999 19.5001 9.3881 19.0021 9.3881 19.0021C8.45535 17.0605 8.95322 15.9466 9.66985 14.8983C10.4547 13.7503 10.6577 12.6146 10.6577 12.6146C10.6577 12.6146 11.2755 13.417 11.0278 14.6726C12.1181 13.459 12.3246 11.5243 12.1592 10.7832C14.6241 12.5061 15.6776 16.2362 14.2583 19.0012C14.2583 19.0012 13.4999 19.5001 11.9999 19.5001Z"
        fill={inner}
      />
      <path
        opacity={outerOpacity}
        d="M9.38904 19.0002C8.45629 17.0586 8.95329 15.9465 9.66992 14.8982C10.4548 13.7502 10.6578 12.6145 10.6578 12.6145C10.6578 12.6145 11.2755 13.4168 11.0279 14.6725C12.1182 13.4588 12.3247 11.5242 12.1593 10.7831C14.6242 12.506 15.6777 16.2361 14.2584 19.0011C21.8105 14.7285 16.137 8.33483 15.1492 7.6147C15.4782 8.33483 15.5412 9.5537 14.8753 10.1461C13.7492 5.87695 10.9658 5.00195 10.9658 5.00195C11.2948 7.20345 9.77229 9.61145 8.30404 11.4105C8.25242 10.5328 8.19729 9.92645 7.73617 9.08645C7.63292 10.6816 6.41404 11.9818 6.08329 13.5796C5.63617 15.7435 6.41842 17.3281 9.38817 19.002L9.38904 19.0002Z"
        fill={outer}
      />
    </svg>
  );
};
