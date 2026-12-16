import { render, screen } from '@testing-library/react';

import { ContractDeprecatedAlert } from '../../../../../../../components/MainPage/Home/Overview/AgentInfo/AgentDisabledAlert/ContractDeprecatedAlert';

jest.mock('../../../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../../../helpers/alertMock').alertMock,
}));
jest.mock('../../../../../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
}));

describe('ContractDeprecatedAlert', () => {
  it('takes the roomier padding of an alert with a title (row 44)', () => {
    render(<ContractDeprecatedAlert stakingProgramName="Polystrat IV" />);
    expect(
      screen.getByText('Polystrat IV contract is deprecated'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });
});
