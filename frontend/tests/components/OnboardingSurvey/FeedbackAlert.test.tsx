import { render, screen } from '@testing-library/react';

import { FeedbackAlert } from '../../../components/OnboardingSurvey/FeedbackAlert';

jest.mock('../../../components/ui', () => ({
  Alert: jest.requireActual('../../helpers/alertMock').alertMock,
}));
jest.mock('../../../hooks', () => ({
  useOnboardingSurvey: () => ({ showFeedbackAlert: true, open: jest.fn() }),
}));

describe('FeedbackAlert', () => {
  it('takes the roomier padding of an alert with a stacked button (row 44)', () => {
    render(<FeedbackAlert />);
    expect(
      screen.getByRole('button', { name: 'Give feedback' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
