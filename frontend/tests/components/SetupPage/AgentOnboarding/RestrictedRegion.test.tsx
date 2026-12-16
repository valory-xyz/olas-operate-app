import { render, screen } from '@testing-library/react';

import { RestrictedRegion } from '../../../../components/SetupPage/AgentOnboarding/RestrictedRegion';

describe('RestrictedRegion', () => {
  it('titles the empty state with a level 5 heading (rows 46e-46v)', () => {
    render(<RestrictedRegion />);

    expect(
      screen.getByRole('heading', { level: 5, name: 'Agent Unavailable' }),
    ).toBeInTheDocument();
  });

  it('draws the globe on the neutral empty-state tile (rows 83a-83c)', () => {
    const { container } = render(<RestrictedRegion />);
    const tile = container.querySelector('svg')?.parentElement as HTMLElement;

    expect(getComputedStyle(tile)).toMatchObject({
      borderColor: '#dfe6ec',
      width: '64px',
      height: '64px',
      borderRadius: '12px',
    });
    expect(getComputedStyle(tile).backgroundImage).toContain(
      'empty-icon-background-neutral.svg',
    );
  });
});
