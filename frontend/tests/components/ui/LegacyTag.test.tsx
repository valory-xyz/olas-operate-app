import { fireEvent, render, screen } from '@testing-library/react';

import { LegacyTag } from '../../../components/ui/LegacyTag';

describe('LegacyTag', () => {
  it('renders the Legacy label', () => {
    render(<LegacyTag />);
    expect(screen.getByText('Legacy')).toBeInTheDocument();
  });

  it('shows the maintenance copy on hover', async () => {
    render(<LegacyTag />);
    fireEvent.mouseEnter(screen.getByText('Legacy'));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(
      "This agent is still maintained.It's no longer actively developed.",
    );
  });
});
