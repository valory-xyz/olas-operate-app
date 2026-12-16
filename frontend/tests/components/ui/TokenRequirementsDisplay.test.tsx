import { render, screen } from '@testing-library/react';

import { TokenRequirements } from '../../../components/ui/TokenRequirementsDisplay';

jest.mock('../../../components/ui', () => ({
  Alert: jest.requireActual('../../helpers/alertMock').alertMock,
}));

describe('TokenRequirements', () => {
  it('gives the titled "no routes" alert the wide padding (row 44)', () => {
    render(<TokenRequirements isLoading={false} hasError fundType="bridge" />);

    expect(screen.getByText('Temporarily unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
