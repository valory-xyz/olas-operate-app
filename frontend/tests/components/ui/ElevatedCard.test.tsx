import { render } from '@testing-library/react';

import { ElevatedCard } from '../../../components/ui/ElevatedCard';
import { SHADOW } from '../../../constants/theme/shadows';
import { styledRulesOf } from '../../helpers/styledRules';

describe('ElevatedCard', () => {
  it('raises the card with the large card shadow (rows 117a, 204a)', () => {
    const { container } = render(<ElevatedCard>Content</ElevatedCard>);

    // styled-components drops the space after the commas between shadow layers.
    expect(
      styledRulesOf(container.querySelector('.ant-card') as Element),
    ).toContain(`box-shadow:${SHADOW.CARD_LARGE.replace(/\), /g, '),')}`);
  });
});
