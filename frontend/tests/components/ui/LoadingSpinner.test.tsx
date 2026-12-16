import { render, screen } from '@testing-library/react';

import { LoadingSpinner } from '../../../components/ui/LoadingSpinner';
import { styledRulesOf } from '../../helpers/styledRules';

describe('LoadingSpinner', () => {
  it('centres the icon so it turns on its centre in a larger box', () => {
    render(<LoadingSpinner />);

    const rules = styledRulesOf(
      screen.getByRole('status', { name: 'Loading' }),
    );
    expect(rules).toContain('align-items:center');
    expect(rules).toContain('justify-content:center');
  });
});
