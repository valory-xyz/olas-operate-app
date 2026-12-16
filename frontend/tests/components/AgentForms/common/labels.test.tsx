import { render, screen } from '@testing-library/react';

import { XAccountApiTokensSubHeader } from '../../../../components/AgentForms/common/labels';

jest.mock('../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../helpers/alertMock').alertMock,
}));

describe('XAccountApiTokensSubHeader', () => {
  it('gives the titled paid-plan alert on the setup page the wide padding (row 44)', () => {
    render(<XAccountApiTokensSubHeader isSetupPage />);

    expect(screen.getByText('X API requires a paid plan')).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
