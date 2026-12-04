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

  it('sets no fixed item width by default', () => {
    const { container } = render(
      <Segmented options={options} value="Polygon" />,
    );

    expect(itemWidths(container)).toEqual(['', '', '']);
  });
});
