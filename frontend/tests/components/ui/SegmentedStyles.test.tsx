import { render } from '@testing-library/react';

import { Segmented } from '../../../components/ui/Segmented';

// Real styled-components: the width comes from a style rule.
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

    expect(itemWidths(container)).toEqual(['52px', '52px', '52px']);
  });

  it('pads the label content, not the label, so it fills a 40 px item with the content centred', () => {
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
      boxSizing: 'border-box',
      height: '40px',
      paddingTop: '8px',
      paddingBottom: '8px',
      alignItems: 'center',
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

describe('Segmented flat', () => {
  it('draws a grey track with a flat white selected item', () => {
    const { container } = render(
      <Segmented flat options={['Current', 'Legacy']} value="Current" />,
    );
    const styleOf = (selector: string) =>
      getComputedStyle(container.querySelector(selector)!);

    expect(styleOf('.ant-segmented')).toHaveProperty(
      'backgroundColor',
      'rgb(237, 242, 247)',
    );
    expect(styleOf('.ant-segmented-item-selected')).toMatchObject({
      backgroundColor: 'rgb(255, 255, 255)',
      boxShadow: 'none',
    });
  });
});
