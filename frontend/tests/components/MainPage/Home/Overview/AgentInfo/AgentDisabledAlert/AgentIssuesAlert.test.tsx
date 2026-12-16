import { render, screen } from '@testing-library/react';
import React from 'react';

import { AgentIssuesAlert } from '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/AgentIssuesAlert';
import { makeAgentIssue } from '../../../../../../helpers/factories';

jest.mock('../../../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../../../helpers/alertMock').alertMock,
}));

describe('AgentIssuesAlert', () => {
  it('shows each issue as the agent wrote it, in one warning', () => {
    render(
      <AgentIssuesAlert
        issues={[
          makeAgentIssue({ description: 'First text.' }),
          makeAgentIssue({
            code: 'another',
            title: 'Another problem',
            description: 'Second text.',
          }),
        ]}
      />,
    );

    expect(screen.getAllByTestId('alert')).toHaveLength(1);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-type', 'warning');
    expect(screen.getByText("Can't reach Polymarket")).toBeInTheDocument();
    expect(screen.getByText('First text.')).toBeInTheDocument();
    expect(screen.getByText('Another problem')).toBeInTheDocument();
    expect(screen.getByText('Second text.')).toBeInTheDocument();
  });
  it('takes the roomier padding of an alert with a title (row 44)', () => {
    render(<AgentIssuesAlert issues={[makeAgentIssue()]} />);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
