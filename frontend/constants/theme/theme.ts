import { ThemeConfig } from 'antd';

import { COLOR } from '@/constants/colors';

import { TOOLTIP_RADIUS } from './radius';
import { SHADOW } from './shadows';

export const mainTheme: ThemeConfig = {
  token: {
    colorLink: COLOR.PRIMARY,
    colorPrimary: COLOR.PRIMARY,
    colorWarning: COLOR.ICON_COLOR.WARNING,
    colorWarningText: COLOR.TEXT_COLOR.WARNING.DEFAULT,
    colorWarningBg: COLOR.BG.WARNING.DEFAULT,
    colorWarningBorder: COLOR.BORDER_COLOR.WARNING.DEFAULT,
    colorError: COLOR.ICON_COLOR.DANGER,
    colorErrorText: COLOR.TEXT_COLOR.ERROR.DEFAULT,
    colorErrorBg: COLOR.BG.ERROR.DEFAULT,
    colorErrorBorder: COLOR.BORDER_COLOR.ERROR.DEFAULT,
    colorSuccess: COLOR.SUCCESS,
    colorSuccessText: COLOR.TEXT_COLOR.SUCCESS.DEFAULT,
    colorSuccessBg: COLOR.BG.SUCCESS.DEFAULT,
    colorSuccessBorder: COLOR.BORDER_COLOR.SUCCESS.DEFAULT,
    colorInfo: COLOR.ICON_COLOR.INFO,
    colorInfoText: COLOR.TEXT_INFO,
    colorInfoBg: COLOR.BG.INFO.DEFAULT,
    colorInfoBorder: COLOR.BORDER_COLOR.INFO.DEFAULT,
    colorText: COLOR.TEXT_NEUTRAL_PRIMARY,
    colorTextPlaceholder: COLOR.NEUTRAL_4,
    colorBgMask: COLOR.SCRIM,
    boxShadowSecondary: SHADOW.POPOVER,
    colorTextSecondary: COLOR.TEXT_NEUTRAL_SECONDARY,
    colorFillSecondary: '#E4E4E4',
    fontSize: 16,
    fontFamily: 'Inter',
    colorBgContainer: '#FFFFFF',
    lineHeightSM: 20 / 14,
    lineHeightLG: 28 / 18,
    fontSizeHeading2: 32,
    lineHeightHeading2: 40 / 32,
    fontSizeHeading3: 24,
    lineHeightHeading3: 32 / 24,
    fontSizeHeading5: 18,
    lineHeightHeading5: 28 / 18,
    fontWeightStrong: 500,
  },
  components: {
    Alert: {
      fontSize: 16,
      colorIcon: COLOR.TEXT_NEUTRAL_PRIMARY,
      fontSizeIcon: 16,
      borderRadiusLG: 10,
    },
    Button: {
      controlHeight: 36,
      controlHeightLG: 40,
      controlHeightSM: 28,
      borderRadius: 10,
      borderRadiusLG: 12,
      borderRadiusSM: 8,
      paddingInline: 16,
      paddingInlineLG: 20,
      paddingInlineSM: 8,
      contentFontSize: 14,
      contentFontSizeLG: 16,
      contentFontSizeSM: 14,

      // For "primary" buttons
      colorPrimary: '#7e22ce',
      colorPrimaryHover: '#6a1cb1',
      colorPrimaryActive: '#5c1a9e',
      colorTextLightSolid: '#ffffff',
      colorTextDisabled: '#ffffff',

      dangerColor: COLOR.WHITE,

      // For "default" buttons
      colorText: '#000000',
      colorBorder: '#dfe6ec',
      colorBgBase: '#ffffff',
      defaultActiveColor: COLOR.TEXT_NEUTRAL_ACTIVE,

      // For "text" (ghost) buttons
      textTextColor: COLOR.TEXT_NEUTRAL_TERTIARY,
      textTextHoverColor: COLOR.TEXT_NEUTRAL_PRIMARY,
      textTextActiveColor: COLOR.TEXT_NEUTRAL_ACTIVE,
      textHoverBg: COLOR.GRAY_1,
      colorBgTextActive: COLOR.GRAY_3,

      // For "link" buttons
      colorLink: '#000000',
      colorLinkHover: '#000000',
      colorLinkActive: '#000000',
      linkHoverBg: COLOR.PURPLE_LIGHT_4,
    },
    Card: {
      colorBgContainer: '#FFFFFF',
      padding: 20,
      fontWeightStrong: 400,
      colorBorderSecondary: '#E4E4E4',
      borderRadiusLG: 16,
    },
    Form: {
      labelRequiredMarkColor: COLOR.TEXT_COLOR.ERROR.DEFAULT,
      verticalLabelPadding: '0 0 4px',
    },
    Input: {
      fontSize: 16,
      colorTextDisabled: COLOR.TEXT_NEUTRAL_DISABLED,
      borderRadius: 10,
      borderRadiusLG: 10,
      borderRadiusSM: 8,
      paddingBlock: 7,
      paddingInline: 11,
      inputFontSizeLG: 16,
      lineHeightLG: 24 / 16,
      paddingBlockLG: 7,
      colorBgContainer: COLOR.BACKGROUND,
      colorBorder: COLOR.GRAY_4,
      hoverBorderColor: COLOR.GRAY_3,
      activeShadow: `0 0 0 2px ${COLOR.PURPLE_LIGHT_3}`,
    },
    Menu: {
      activeBarBorderWidth: 0,
      itemSelectedBg: COLOR.GRAY_1,
      itemHoverBg: COLOR.GRAY_1,
      itemSelectedColor: COLOR.TEXT_NEUTRAL_PRIMARY,
      itemMarginInline: 0,
    },
    List: {
      colorBorder: COLOR.GRAY_3,
    },
    Message: {
      boxShadow: SHADOW.TOAST,
    },
    Modal: {
      boxShadow: SHADOW.MODAL_RING,
    },
    Layout: {
      bodyBg: COLOR.BACKGROUND,
    },
    Popover: {
      fontSize: 14,
      lineHeight: 20 / 14,
      // Keep popovers below Modal (default z-index: 1000)
      // so they don't overlap open dialogs.
      zIndexPopup: 950,
    },
    Result: {
      iconFontSize: 48,
    },
    Select: {
      colorBgContainer: COLOR.BACKGROUND,
      fontSizeLG: 16,
      optionPadding: 8,
    },
    Steps: {
      fontSize: 16,
      colorError: COLOR.ICON_COLOR.DANGER,
    },
    Segmented: {
      trackPadding: 0,
      trackBg: COLOR.GRAY_1,
      itemHoverBg: COLOR.GRAY_3,
      itemActiveBg: COLOR.GRAY_3,
      borderRadiusLG: 10,
      controlPaddingHorizontal: 16,
      fontSizeLG: 16,
    },
    Table: {
      padding: 12,
      headerColor: '#1F2229',
      headerBg: '#F2F4F9',
      borderColor: COLOR.GRAY_3,
    },
    Tag: {
      defaultBg: COLOR.GRAY_1,
      colorSuccess: COLOR.TEXT_COLOR.SUCCESS.DEFAULT,
      colorSuccessBg: COLOR.BG.SUCCESS.DEFAULT,
      colorError: COLOR.TEXT_COLOR.ERROR.DEFAULT,
      colorErrorBg: COLOR.BG.ERROR.DEFAULT,
      borderRadiusSM: 6,
    },
    Tooltip: {
      fontSize: 14,
      lineHeight: 20 / 14,
      borderRadius: TOOLTIP_RADIUS.DEFAULT,
      colorText: 'black',
      colorTextLightSolid: 'black',
      colorBgSpotlight: 'white',
    },
    Typography: {
      colorTextHeading: COLOR.TEXT_NEUTRAL_PRIMARY,
      colorTextDescription: COLOR.TEXT_NEUTRAL_SECONDARY,
      colorError: COLOR.TEXT_COLOR.ERROR.DEFAULT,
    },
  },
};
