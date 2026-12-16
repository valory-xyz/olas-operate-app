import { render, screen } from '@testing-library/react';

import { AgentGeoBlockedAlert } from '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentGeoBlockedAlert';

jest.mock('../../../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../../../helpers/alertMock').alertMock,
}));
jest.mock('../../../../../../../hooks', () => ({
  useServices: () => ({
    selectedAgentConfig: { displayName: 'Polystrat' },
  }),
}));

describe('AgentGeoBlockedAlert', () => {
  it('takes the roomier padding of an alert with a title (row 44)', () => {
    render(<AgentGeoBlockedAlert />);
    expect(screen.getByText('Agent Unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
