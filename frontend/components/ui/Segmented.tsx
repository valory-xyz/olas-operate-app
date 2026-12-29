import { Segmented as AntdSegmented, SegmentedProps } from 'antd';
import styled, { css } from 'styled-components';

import { COLOR } from '@/constants';
import { ValueOf } from '@/types';

const ICON_ONLY_ITEM_WIDTH = 52;
const ICON_ONLY_PADDING_BLOCK = 8;
// The named labels' line, so icon-only items are as tall as named ones.
const ICON_ONLY_LINE_HEIGHT = 24;

const iconOnlyStyles = css`
  .ant-segmented-item {
    width: ${ICON_ONLY_ITEM_WIDTH}px;

    .ant-segmented-item-label {
      padding: 0;

      /* The label's content carries the padding, so a tooltip around it covers the whole item. */
      > * {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        width: 100%;
        height: ${ICON_ONLY_LINE_HEIGHT + 2 * ICON_ONLY_PADDING_BLOCK}px;
        padding: ${ICON_ONLY_PADDING_BLOCK}px 0;
      }
    }
  }
`;

const flatStyles = css`
  && .ant-segmented {
    background-color: ${COLOR.GRAY_1};
  }

  && .ant-segmented .ant-segmented-thumb,
  && .ant-segmented-item.ant-segmented-item-selected {
    background-color: ${COLOR.WHITE};
    box-shadow: none;
  }

  && .ant-segmented-item-label {
    justify-content: center;
  }
`;

const SegmentedWrapper = styled.div<{
  $activeIconColored?: boolean;
  $iconOnly?: boolean;
  $flat?: boolean;
}>`
  .ant-segmented {
    border-radius: 12px;
    background-color: ${COLOR.WHITE};
    overflow: hidden;
    border: 2px solid white;
    box-shadow:
      0 35px 10px 0 rgba(170, 193, 203, 0),
      0 23px 9px 0 rgba(170, 193, 203, 0.01),
      0 13px 8px 0 rgba(170, 193, 203, 0.05),
      0 6px 6px 0 rgba(170, 193, 203, 0.09),
      0 1px 3px 0 rgba(170, 193, 203, 0.1);

    .ant-segmented-thumb {
      background-color: ${COLOR.GRAY_1};
    }
  }

  && .ant-segmented-item,
  && .ant-segmented-thumb {
    border-radius: 10px;
  }

  .ant-segmented-item {
    background-color: transparent;

    &:hover:not(.ant-segmented-item-selected):not(.ant-segmented-item-disabled)
      .ant-segmented-item-label {
      color: ${COLOR.TEXT_NEUTRAL_PRIMARY};
    }

    .ant-segmented-item-label {
      display: flex;
      padding: 8px 16px;
      line-height: 1.5;
      color: ${COLOR.TEXT_NEUTRAL_TERTIARY};

      .ant-segmented-item-icon {
        align-items: center;
        display: flex;
      }
    }

    &.ant-segmented-item-selected {
      background-color: ${COLOR.GRAY_1};

      .ant-segmented-item-label {
        color: ${COLOR.TEXT_NEUTRAL_PRIMARY};

        .ant-segmented-item-icon {
          color: ${({ $activeIconColored }) =>
            $activeIconColored ? COLOR.PURPLE : 'inherit'};
        }
      }
    }
  }

  ${({ $iconOnly }) => $iconOnly && iconOnlyStyles}
  ${({ $flat }) => $flat && flatStyles}
`;

type SegmentedExtraProps = {
  activeIconColored?: boolean;
  /** Fixed-width icon-only items. */
  iconOnly?: boolean;
  /** Grey track with a white selected item. */
  flat?: boolean;
};

export function Segmented<
  T extends ValueOf<SegmentedProps<T>> & { className?: string },
>({
  className,
  activeIconColored,
  iconOnly,
  flat,
  ...rest
}: SegmentedProps<T> & SegmentedExtraProps) {
  return (
    <SegmentedWrapper
      className={className}
      $activeIconColored={activeIconColored}
      $iconOnly={iconOnly}
      $flat={flat}
    >
      <AntdSegmented<T> {...rest} />
    </SegmentedWrapper>
  );
}
