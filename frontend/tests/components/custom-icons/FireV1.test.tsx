import { render } from '@testing-library/react';

import { FireV1 } from '../../../components/custom-icons/FireV1';
import { COLOR } from '../../../constants/colors';

const renderPaths = (ui: React.ReactElement) =>
  Array.from(render(ui).container.querySelectorAll('path'));

describe('FireV1', () => {
  it('renders a 24 px SVG', () => {
    const { container } = render(<FireV1 />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('width', '24');
    expect(svg).toHaveAttribute('height', '24');
  });

  it.each([undefined, false])(
    'draws the not-earned flame on a solid grey tile when isActive is %s (rows 86b, 86c)',
    (isActive) => {
      const [tile, inner, outer] = renderPaths(<FireV1 isActive={isActive} />);
      expect(tile).toHaveAttribute('fill', '#DFE6EC');
      expect(tile).not.toHaveAttribute('opacity');
      expect(inner).toHaveAttribute('fill', COLOR.TEXT_NEUTRAL_TERTIARY);
      expect(inner).toHaveAttribute('opacity', '0.4');
      expect(outer).toHaveAttribute('fill', COLOR.TEXT_NEUTRAL_TERTIARY);
      expect(outer).toHaveAttribute('opacity', '0.9');
    },
  );

  it('draws the earned flame with a solid inner flame (row 86a)', () => {
    const [tile, inner, outer] = renderPaths(<FireV1 isActive />);
    expect(tile).toHaveAttribute('fill', COLOR.ICON_COLOR.ORANGE);
    expect(tile).toHaveAttribute('opacity', '0.15');
    expect(inner).toHaveAttribute('fill', COLOR.ICON_COLOR.YELLOW);
    expect(inner).toHaveAttribute('opacity', '1');
    expect(outer).toHaveAttribute('fill', COLOR.ICON_COLOR.ORANGE);
    expect(outer).toHaveAttribute('opacity', '1');
  });

  describe('bare (row 87a)', () => {
    it('is a 16 px flame without the tile', () => {
      const { container } = render(<FireV1 isBare />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('width', '16');
      expect(svg).toHaveAttribute('height', '16');
      expect(svg).toHaveAttribute('viewBox', '4.8 5 14.5 14.5');
      expect(container.querySelectorAll('path')).toHaveLength(2);
    });

    it('is black when no streak is earned (row 87b)', () => {
      const [inner, outer] = renderPaths(<FireV1 isBare />);
      expect(inner).toHaveAttribute('fill', '#000000');
      expect(inner).toHaveAttribute('opacity', '0.2');
      expect(outer).toHaveAttribute('fill', '#000000');
      expect(outer).toHaveAttribute('opacity', '0.9');
    });

    it('keeps the outer flame at 90% when earned (row 87c)', () => {
      const [inner, outer] = renderPaths(<FireV1 isBare isActive />);
      expect(inner).toHaveAttribute('fill', COLOR.ICON_COLOR.YELLOW);
      expect(inner).toHaveAttribute('opacity', '1');
      expect(outer).toHaveAttribute('fill', COLOR.ICON_COLOR.ORANGE);
      expect(outer).toHaveAttribute('opacity', '0.9');
    });
  });
});
