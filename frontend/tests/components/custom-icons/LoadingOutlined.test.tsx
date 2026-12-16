import { render, screen } from '@testing-library/react';
import { Spin } from 'antd';

import { LoadingOutlined } from '../../../components/custom-icons/LoadingOutlined';

describe('LoadingOutlined', () => {
  it('keeps its 80 px size as a Spin indicator', () => {
    const { container } = render(
      <Spin indicator={<LoadingOutlined />} size="large" />,
    );

    const icon = container.querySelector('svg');
    expect(icon).not.toHaveClass('ant-spin-dot');
    expect(icon).toHaveAttribute('width', '80');
  });

  it('takes a status role and label (row 172a)', () => {
    render(<LoadingOutlined role="status" aria-label="Loading" />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });
});
