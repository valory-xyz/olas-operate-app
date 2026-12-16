import { render, screen } from '@testing-library/react';

import { PasswordStrength } from '../../../../components/ui/forms/PasswordForm';
import { COLOR } from '../../../../constants/colors';
import { styledRulesOf } from '../../../helpers/styledRules';

describe('PasswordStrength', () => {
  it('keeps the caption in GRAY_2 by default (row 209c)', () => {
    render(<PasswordStrength score={1} />);

    expect(styledRulesOf(screen.getByText(/Password strength:/))).toContain(
      `color:${COLOR.GRAY_2}`,
    );
  });

  it('sets the caption in a given colour, keeping the word its own (row 209c)', () => {
    render(<PasswordStrength score={4} color={COLOR.TEXT_NEUTRAL_SECONDARY} />);

    const caption = screen.getByText(/Password strength:/);
    expect(styledRulesOf(caption)).toContain(
      `color:${COLOR.TEXT_NEUTRAL_SECONDARY}`,
    );
    expect(caption.querySelector('span')).toHaveStyle({ color: COLOR.PURPLE });
  });
});
