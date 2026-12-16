import { render } from '@testing-library/react';

import { ElevatedCard } from '../../../components/ui/ElevatedCard';
import { boxShadowsOf, CARD_LARGE_SHADOW } from '../../helpers/styledRules';

describe('ElevatedCard', () => {
  it('raises the card with the large card shadow (rows 117a, 204a)', () => {
    const { container } = render(<ElevatedCard>Content</ElevatedCard>);

    expect(
      boxShadowsOf(container.querySelector('.ant-card') as Element),
    ).toContain(CARD_LARGE_SHADOW);
  });
});
