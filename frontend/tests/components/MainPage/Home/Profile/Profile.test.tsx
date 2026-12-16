import { render, screen } from '@testing-library/react';

import { Profile } from '../../../../../components/MainPage/Home/Profile/Profile';
import { useServices } from '../../../../../hooks';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

jest.mock('../../../../../hooks', () => ({
  useServices: jest.fn(),
}));

jest.mock(
  '../../../../../components/MainPage/Home/Profile/AgentUiView',
  () => ({ AgentUiView: () => <div data-testid="agent-ui-view" /> }),
);

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

const mockUseServices = useServices as jest.Mock;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Profile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Loading state', () => {
    it.each([
      ['undefined', undefined],
      ['null', null],
      ['without a healthcheck', { healthcheck: {} }],
    ])(
      'shows the loading text, not the agent UI, when deploymentDetails is %s',
      (_case, deploymentDetails) => {
        mockUseServices.mockReturnValue({ deploymentDetails });
        render(<Profile />);

        expect(
          screen.getByText(/loading the latest data/i),
        ).toBeInTheDocument();
        expect(screen.getByText(/This may take a moment/i)).toBeInTheDocument();
        expect(screen.queryByTestId('agent-ui-view')).not.toBeInTheDocument();
      },
    );
  });

  describe('Agent UI', () => {
    it('shows the agent UI view once the healthcheck has data', () => {
      mockUseServices.mockReturnValue({
        deploymentDetails: { healthcheck: { is_healthy: true } },
      });
      render(<Profile />);

      expect(screen.getByTestId('agent-ui-view')).toBeInTheDocument();
      expect(
        screen.queryByText(/loading the latest data/i),
      ).not.toBeInTheDocument();
    });

    it('renders the agent UI in no iframe', () => {
      mockUseServices.mockReturnValue({
        deploymentDetails: { healthcheck: { is_healthy: true } },
      });
      const { container } = render(<Profile />);

      expect(container.querySelector('iframe')).toBeNull();
    });
  });
});
