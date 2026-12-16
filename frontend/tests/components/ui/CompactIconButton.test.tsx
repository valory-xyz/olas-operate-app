import { render, screen } from '@testing-library/react';

import { CompactIconButton } from '../../../components/ui/CompactIconButton';
import { styledRulesOf } from '../../helpers/styledRules';

describe('CompactIconButton', () => {
  it('is the small neutral button with 6 px padding and radius 8 (rows 133c-133e)', () => {
    render(<CompactIconButton>icon</CompactIconButton>);

    const button = screen.getByRole('button', { name: 'icon' });
    expect(button).toHaveClass('ant-btn-default', 'ant-btn-sm');
    const rules = styledRulesOf(button);
    expect(rules).toMatch(/\.([\w-]+)\.\1\.\1\{[^}]*padding:6px/);
    expect(rules).toContain('border-radius:8px');
  });

  it('sizes its icon to 16 px', () => {
    render(<CompactIconButton>icon</CompactIconButton>);

    expect(styledRulesOf(screen.getByRole('button', { name: 'icon' }))).toMatch(
      /\.anticon\{font-size:16px/,
    );
  });
});
