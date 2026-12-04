import { render } from '@testing-library/react';

import {
  ICON_ONLY_ITEM_WIDTH,
  Segmented,
} from '../../../components/ui/Segmented';

// styled-components unmocked (unlike Segmented.test.tsx): the width is a style rule.
const itemWidths = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.ant-segmented-item')).map(
    (item) => getComputedStyle(item).width,
  );

describe('Segmented iconOnly', () => {
  const options = ['Gnosis', 'Polygon', 'Base'];

  it('gives every item, selected or not, the same fixed width', () => {
    const { container } = render(
      <Segmented iconOnly options={options} value="Polygon" />,
    );

    expect(ICON_ONLY_ITEM_WIDTH).toBe(52);
    expect(itemWidths(container)).toEqual(['52px', '52px', '52px']);
  });

  it('pads the label content, not the label, so it fills the item', () => {
    const { container } = render(
      <Segmented
        iconOnly
        options={[{ value: 'gnosis', label: <span>icon</span> }]}
      />,
    );
    const label = container.querySelector('.ant-segmented-item-label')!;

    expect(getComputedStyle(label).paddingTop).toBe('0px');
    expect(getComputedStyle(label.firstElementChild!)).toMatchObject({
      width: '100%',
      paddingTop: '8px',
      paddingBottom: '8px',
      justifyContent: 'center',
    });
  });

  it('sets no fixed item width by default', () => {
    const { container } = render(
      <Segmented options={options} value="Polygon" />,
    );

    expect(itemWidths(container)).toEqual(['', '', '']);
  });

  it.each([
    { mode: 'icon-only', iconOnly: true },
    { mode: 'named', iconOnly: false },
  ])(
    'styles the selected $mode item label like an unselected one',
    ({ iconOnly }) => {
      const { container } = render(
        <Segmented iconOnly={iconOnly} options={options} value="Polygon" />,
      );
      const labelStyle = (item: Element) => {
        const style = getComputedStyle(
          item.querySelector('.ant-segmented-item-label')!,
        );
        return { padding: style.padding, fontWeight: style.fontWeight };
      };
      const [unselected, selected] = Array.from(
        container.querySelectorAll('.ant-segmented-item'),
      );

      expect(selected).toHaveClass('ant-segmented-item-selected');
      expect(labelStyle(selected)).toEqual(labelStyle(unselected));
    },
  );
});
