// Most antd component styles apply only in context, so these tests pin the theme tokens.

import { mainTheme } from '../../../constants/theme/theme';

const { token = {}, components = {} } = mainTheme;

describe('mainTheme global tokens', () => {
  it('row 13: body text is black', () => {
    expect(token.colorText).toBe('#000000');
  });

  it('row 15a: warning set', () => {
    expect(token).toMatchObject({
      colorWarning: '#9E9E00',
      colorWarningText: '#676709',
      colorWarningBg: '#FCFCE3',
      colorWarningBorder: '#ECEC93',
    });
  });

  it('row 21a: small antd components set 14 px text on a 20 px line', () => {
    expect(14 * (token.lineHeightSM ?? 0)).toBeCloseTo(20);
  });

  it('row 21b: 18 px text has a 28 px line', () => {
    expect(18 * (token.lineHeightLG ?? 0)).toBeCloseTo(28);
  });

  it('row 21c: heading level 3 is 24 / 32', () => {
    expect(token.fontSizeHeading3).toBe(24);
    expect(24 * (token.lineHeightHeading3 ?? 0)).toBeCloseTo(32);
  });

  it('row 21d: heading level 5 is 18 / 28', () => {
    expect(token.fontSizeHeading5).toBe(18);
    expect(18 * (token.lineHeightHeading5 ?? 0)).toBeCloseTo(28);
  });

  it('row 46b: heading level 2 is 32 / 40', () => {
    expect(token.fontSizeHeading2).toBe(32);
    expect(32 * (token.lineHeightHeading2 ?? 0)).toBeCloseTo(40);
  });

  it('row 22a: modal scrim', () => {
    expect(token.colorBgMask).toBe('rgba(15, 22, 36, 0.2)');
  });

  it('row 25a: input placeholder', () => {
    expect(token.colorTextPlaceholder).toBe('#A3AEBB');
  });

  it('row 30a: error set, icons apart from text', () => {
    expect(token).toMatchObject({
      colorError: '#FF4D5B',
      colorErrorText: '#F00014',
      colorErrorBg: '#FFEBEC',
      colorErrorBorder: '#FFD6DA',
    });
    expect(components.Form?.labelRequiredMarkColor).toBe('#F00014');
  });

  it('row 30b: success set', () => {
    expect(token).toMatchObject({
      colorSuccess: '#28B858',
      colorSuccessText: '#176932',
      colorSuccessBg: '#DEF8E7',
      colorSuccessBorder: '#C4F2D4',
    });
  });

  it('row 30c: info set', () => {
    expect(token).toMatchObject({
      colorInfo: '#4D63FF',
      colorInfoText: '#0016B2',
      colorInfoBg: '#EBEDFF',
      colorInfoBorder: '#DBE0FF',
    });
  });

  it('row 33: dropdowns and popovers take the popover elevation', () => {
    expect(token.boxShadowSecondary).toBe(
      '0 36px 14px 0 rgba(115, 132, 156, 0.01), 0 20px 12px 0 rgba(115, 132, 156, 0.05), 0 9px 9px 0 rgba(115, 132, 156, 0.09), 0 2px 5px 0 rgba(115, 132, 156, 0.1)',
    );
  });
});

describe('mainTheme component tokens', () => {
  it('row 17a: button radius L / M / S is 12 / 10 / 8', () => {
    expect(components.Button).toMatchObject({
      borderRadiusLG: 12,
      borderRadius: 10,
      borderRadiusSM: 8,
    });
  });

  it('row 17b: input radius is 10, 8 when small', () => {
    expect(components.Input).toMatchObject({
      borderRadiusLG: 10,
      borderRadius: 10,
      borderRadiusSM: 8,
    });
  });

  it('row 17c: alert radius is 10', () => {
    expect(components.Alert?.borderRadiusLG).toBe(10);
  });

  it('row 17d: tooltip radius is 12', () => {
    expect(components.Tooltip?.borderRadius).toBe(12);
  });

  it('row 17e: tag radius is 6', () => {
    expect(components.Tag?.borderRadiusSM).toBe(6);
  });

  it('row 18a: button height L / M / S is 40 / 36 / 28', () => {
    expect(components.Button).toMatchObject({
      controlHeightLG: 40,
      controlHeight: 36,
      controlHeightSM: 28,
    });
  });

  it('row 18b: button side padding L / M / S is 20 / 16 / 8', () => {
    expect(components.Button).toMatchObject({
      paddingInlineLG: 20,
      paddingInline: 16,
      paddingInlineSM: 8,
    });
  });

  it('row 18c: button label L / M / S is 16 / 14 / 14', () => {
    expect(components.Button).toMatchObject({
      contentFontSizeLG: 16,
      contentFontSize: 14,
      contentFontSizeSM: 14,
    });
  });

  it('row 30e: error tags use the error text and background', () => {
    expect(components.Tag).toMatchObject({
      colorError: '#F00014',
      colorErrorBg: '#FFEBEC',
    });
  });

  it('row 21a: 14 px tooltip and popover text has a 20 px line', () => {
    expect(14 * (components.Tooltip?.lineHeight ?? 0)).toBeCloseTo(20);
    expect(14 * (components.Popover?.lineHeight ?? 0)).toBeCloseTo(20);
  });

  it('row 25b: disabled input text', () => {
    expect(components.Input?.colorTextDisabled).toBe('#C3CFDF');
  });

  it('row 26: neutral button label when pressed', () => {
    expect(components.Button?.defaultActiveColor).toBe('rgba(0, 0, 0, 0.8)');
  });

  it('row 27a: ghost button label', () => {
    expect(components.Button?.textTextColor).toBe('#617084');
  });

  it('row 27b: ghost button label and fill on hover', () => {
    expect(components.Button).toMatchObject({
      textTextHoverColor: '#000000',
      textHoverBg: '#EDF2F7',
    });
  });

  it('row 27c: ghost button label and fill when pressed', () => {
    expect(components.Button).toMatchObject({
      textTextActiveColor: 'rgba(0, 0, 0, 0.8)',
      colorBgTextActive: '#DFE6EC',
    });
  });

  it('row 28b: link button hover fill', () => {
    expect(components.Button?.linkHoverBg).toBe('#ECDCF9');
  });

  it('row 23a: list and table borders', () => {
    expect(components.List?.colorBorder).toBe('#DFE6EC');
    expect(components.Table?.borderColor).toBe('#DFE6EC');
  });

  it('row 34: toasts take the toast elevation', () => {
    expect(components.Message?.boxShadow).toBe(
      '0 46px 19px 0 rgba(115, 132, 156, 0.02), 0 26px 16px 0 rgba(115, 132, 156, 0.08), 0 12px 12px 0 rgba(115, 132, 156, 0.13), 0 3px 6px 0 rgba(115, 132, 156, 0.15)',
    );
  });

  it('row 69a: message text is 14 / 20', () => {
    expect(components.Message?.fontSize).toBe(14);
    expect(14 * (components.Message?.lineHeight ?? 0)).toBeCloseTo(20);
  });

  it('row 69b: message box padding', () => {
    expect(components.Message?.contentPadding).toBe('9px 12px');
  });

  it('row 69c: message status icon is 16', () => {
    expect(components.Message?.fontSizeLG).toBe(16);
  });

  it('row 37: modals have a white ring instead of a drop shadow', () => {
    expect(components.Modal?.boxShadow).toBe(
      '0 0 0 3px rgba(255, 255, 255, 0.25)',
    );
  });

  it('row 151a: modal content radius is 12', () => {
    expect(components.Modal?.borderRadiusLG).toBe(12);
  });

  it('row 40c: error step icon', () => {
    expect(components.Steps?.colorError).toBe('#FF4D5B');
  });

  it('row 43a: default input is 40 high with text 12 px from the edge', () => {
    expect(components.Input).toMatchObject({
      paddingBlock: 7,
      paddingInline: 11,
    });
  });

  it('row 45: plain card radius is 16', () => {
    expect(components.Card?.borderRadiusLG).toBe(16);
  });

  it('row 60c: solid danger button label is white', () => {
    expect(components.Button?.dangerColor).toBe('#ffffff');
  });

  it('row 61a: large input text is 16 / 24 in a 40 px field', () => {
    expect(components.Input).toMatchObject({
      inputFontSizeLG: 16,
      paddingBlockLG: 7,
    });
    expect(16 * (components.Input?.lineHeightLG ?? 0)).toBeCloseTo(24);
  });

  it('row 61b: 4 px between a form label and its field', () => {
    expect(components.Form?.verticalLabelPadding).toBe('0 0 4px');
  });

  it('row 61c: focused input ring', () => {
    expect(components.Input?.activeShadow).toBe('0 0 0 2px #F5EDFC');
    expect(components.Select?.activeOutlineColor).toBe('#F5EDFC');
  });

  it('row 62a: select border', () => {
    expect(components.Select?.colorBorder).toBe('#EAEDF1');
  });

  it('row 62b: large select field radius is 10', () => {
    expect(components.Select?.borderRadiusLG).toBe(10);
  });

  it('row 62e: open select list has the white rim in front of the popover shadow', () => {
    expect(components.Select?.boxShadowSecondary).toBe(
      `0 0 0 3px rgba(255, 255, 255, 0.4), ${token.boxShadowSecondary}`,
    );
  });

  it('row 62f: select options are 14 / 20 and 36 high', () => {
    expect(components.Select).toMatchObject({
      optionFontSize: 14,
      optionHeight: 36,
      optionPadding: 8,
    });
    expect(14 * (components.Select?.optionLineHeight as number)).toBeCloseTo(
      20,
    );
  });

  it('row 62g: select option radius is 8', () => {
    expect(components.Select?.borderRadiusSM).toBe(8);
  });

  it('row 62h: disabled select option text', () => {
    expect(components.Select?.colorTextDisabled).toBe('#C3CFDF');
  });

  it('row 62i: highlighted and chosen select options', () => {
    expect(components.Select).toMatchObject({
      optionActiveBg: '#EDF2F7',
      optionSelectedColor: '#000000',
    });
  });

  it('row 62j: select hover border', () => {
    expect(components.Select?.hoverBorderColor).toBe('#974BDA');
  });

  it('row 63a: unchecked checkbox border is 1.5 px', () => {
    expect(components.Checkbox).toMatchObject({
      colorBorder: '#C3CFDF',
      lineWidth: 1.5,
    });
  });

  it('row 63d: checked checkbox hover fill', () => {
    expect(components.Checkbox?.colorPrimaryHover).toBe('#974BDA');
  });

  it('row 65a: switch off track, at rest and on hover', () => {
    expect(components.Switch).toMatchObject({
      colorTextQuaternary: '#DFE6EC',
      colorTextTertiary: '#DFE6EC',
    });
  });

  it('row 68a: tooltips have the white rim in front of the popover shadow', () => {
    expect(components.Tooltip?.boxShadowSecondary).toBe(
      `0 0 0 3px rgba(255, 255, 255, 0.4), ${token.boxShadowSecondary}`,
    );
  });

  it('row 67a: neutral tag text', () => {
    expect(components.Tag?.defaultColor).toBe('#363F49');
  });

  it('row 65b: switch knob shadow', () => {
    expect(components.Switch?.handleShadow).toBe(
      '0 6px 2px 0 rgba(53, 0, 82, 0), 0 4px 2px 0 rgba(53, 0, 82, 0.01), 0 2px 1px 0 rgba(53, 0, 82, 0.05), 0 1px 1px 0 rgba(53, 0, 82, 0.09), 0 0 1px 0 rgba(53, 0, 82, 0.1)',
    );
  });

  it('row 72a: hovered tab has no fill', () => {
    expect(components.Segmented?.itemHoverBg).toBe('transparent');
  });

  it('row 73a: context menu radius is 12', () => {
    expect(components.Dropdown?.borderRadiusLG).toBe(12);
  });

  it('row 73b: context menu has the white rim in front of the popover shadow', () => {
    expect(components.Dropdown?.boxShadowSecondary).toBe(
      `0 0 0 3px rgba(255, 255, 255, 0.4), ${token.boxShadowSecondary}`,
    );
  });

  it('row 74a: context menu items are 14 / 20', () => {
    expect(components.Dropdown?.fontSize).toBe(14);
    expect(14 * (components.Dropdown?.lineHeight ?? 0)).toBeCloseTo(20);
  });

  it('row 74b: context menu items have 8 px padding and are 36 high', () => {
    const { paddingBlock = 0, controlPaddingHorizontal } =
      components.Dropdown ?? {};
    expect(controlPaddingHorizontal).toBe(8);
    expect(Number(paddingBlock) * 2 + 20).toBe(36);
  });

  it('row 74c: context menu item radius is 8', () => {
    expect(components.Dropdown?.borderRadiusSM).toBe(8);
  });

  it('row 74d: context menu item text at rest', () => {
    expect(components.Dropdown?.colorText).toBe('#363F49');
  });

  it('row 74e: hovered context menu item fill', () => {
    expect(components.Dropdown?.controlItemBgHover).toBe('#EDF2F7');
  });

  it('row 75b: modal close button is 28 x 28', () => {
    expect(components.Modal?.controlHeight).toBe(28);
  });

  it('row 75d: modal close icon is 16 px', () => {
    expect(components.Modal?.fontSizeLG).toBe(16);
  });

  it('row 75e: modal close icon is black', () => {
    expect(components.Modal?.colorIcon).toBe('#000000');
  });

  it('row 75f: modal close button radius is 8', () => {
    expect(components.Modal?.borderRadiusSM).toBe(8);
  });

  it('row 77a: skeleton bar colour', () => {
    expect(components.Skeleton?.gradientFromColor).toBe('#DFE6EC');
  });

  it('row 94a: sidebar menu items are 36 high', () => {
    expect(components.Menu?.itemHeight).toBe(36);
  });

  it('row 94b: sidebar menu labels are 14 px', () => {
    expect(components.Menu?.fontSize).toBe(14);
  });

  it('row 94c: sidebar menu icon-to-label gap is 12', () => {
    expect(components.Menu?.iconMarginInlineEnd).toBe(12);
  });

  it('row 94d: sidebar menu items are stacked with no margin', () => {
    expect(components.Menu?.itemMarginBlock).toBe(0);
  });
});
