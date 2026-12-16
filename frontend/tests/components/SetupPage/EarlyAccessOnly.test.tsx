import { render } from '@testing-library/react';

import { EarlyAccessOnly } from '../../../components/SetupPage/EarlyAccessOnly';

jest.mock('../../../hooks/useSetup', () => ({
  useSetup: () => ({ goto: jest.fn() }),
}));

describe('EarlyAccessOnly', () => {
  it('pads the card body 44px 48px (row 187i)', () => {
    const { container } = render(<EarlyAccessOnly />);
    expect(container.querySelector('.ant-card-body')).toHaveStyle({
      padding: '44px 48px',
    });
  });
});
