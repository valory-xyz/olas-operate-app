import { render } from '@testing-library/react';

import { Segmented } from '../../../components/ui/Segmented';

// Unlike Segmented.test.tsx, styled-components is not mocked here: the
// icon-only width is a style rule, so the real stylesheet must be injected.
const itemWidths = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.ant-segmented-item')).map(
    (item) => getComputedStyle(item).width,
  );

describe('Segmented iconOnly', () => {
  const options = ['Gnosis', 'Polygon', 'Base'];

  it('gives every item, selected or not, a fixed 52px width', () => {
    const { container } = render(
      <Segmented iconOnly options={options} value="Polygon" />,
    );

    expect(itemWidths(container)).toEqual(['52px', '52px', '52px']);
  });

  it('sets no fixed item width by default', () => {
    const { container } = render(
      <Segmented options={options} value="Polygon" />,
    );

    expect(itemWidths(container)).toEqual(['', '', '']);
  });
});
