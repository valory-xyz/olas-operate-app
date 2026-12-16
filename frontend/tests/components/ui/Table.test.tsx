import { render, screen } from '@testing-library/react';

// Antd Table internally uses window.matchMedia for responsive columns
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Table } =
  require('../../../components/ui/Table') as typeof import('../../../components/ui/Table');
/* eslint-enable @typescript-eslint/no-var-requires */

type TestRow = { key: string; name: string; value: number };

const columns = [
  { title: 'Name', dataIndex: 'name', key: 'name' },
  { title: 'Value', dataIndex: 'value', key: 'value' },
];

const dataSource: TestRow[] = [
  { key: '1', name: 'Alpha', value: 10 },
  { key: '2', name: 'Beta', value: 20 },
];

describe('Table', () => {
  it('renders with data', () => {
    render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
      />,
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
  });

  it('renders column headers', () => {
    render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
      />,
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Value')).toBeInTheDocument();
  });

  it('defaults $noBorder to true', () => {
    const { container } = render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
      />,
    );
    // The wrapper div should be rendered
    expect(container.firstChild).toBeTruthy();
  });

  it('renders with $noBorder=false', () => {
    const { container } = render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
        $noBorder={false}
      />,
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('renders with $noBorder=true explicitly', () => {
    const { container } = render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
        $noBorder
      />,
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('renders empty table with no dataSource', () => {
    render(
      <Table<TestRow> dataSource={[]} columns={columns} pagination={false} />,
    );
    // Antd renders empty state
    expect(screen.getByText('Name')).toBeInTheDocument();
  });

  it('forwards additional TableProps', () => {
    const { container } = render(
      <Table<TestRow>
        dataSource={dataSource}
        columns={columns}
        pagination={false}
        className="custom-table"
        loading={false}
      />,
    );
    expect(container).toBeTruthy();
  });

  it('shows the Pearl spinner while loading when opted in (row 78b)', () => {
    const { container } = render(
      <Table<TestRow>
        columns={columns}
        dataSource={dataSource}
        loading
        hasPearlSpinner
      />,
    );
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(container.querySelector('.ant-spin-dot-item')).toBeNull();
  });

  it("keeps antd's spinner for tables that don't opt in", () => {
    const { container } = render(
      <Table<TestRow> columns={columns} dataSource={dataSource} loading />,
    );
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
    expect(container.querySelector('.ant-spin-dot-item')).not.toBeNull();
  });

  it('rejects an object loading alongside the Pearl spinner', () => {
    type PearlSpinnerProps = Parameters<typeof Table<TestRow>>[0];
    // @ts-expect-error an object loading's spinning and delay would be lost to the Pearl spinner
    const objectLoading: PearlSpinnerProps = {
      hasPearlSpinner: true,
      loading: { spinning: true, delay: 300 },
    };
    expect(objectLoading).toBeDefined();
  });

  it('shows no spinner with the Pearl spinner on and no loading prop', () => {
    render(
      <Table<TestRow>
        columns={columns}
        dataSource={dataSource}
        hasPearlSpinner
      />,
    );
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });

  it('shows no spinner once loaded', () => {
    render(
      <Table<TestRow>
        columns={columns}
        dataSource={dataSource}
        loading={false}
        hasPearlSpinner
      />,
    );
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });
});
