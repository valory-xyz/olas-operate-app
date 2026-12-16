import { Table as AntdTable, TableProps } from 'antd';
import styled from 'styled-components';

import { COLOR } from '@/constants';

import { LoadingSpinner } from './LoadingSpinner';

const TableWrapper = styled.div<{ $noBorder?: boolean }>`
  .ant-table-container {
    border-bottom-left-radius: ${({ $noBorder }) =>
      $noBorder ? undefined : '8px'};
  }

  .ant-table-thead {
    .ant-table-cell {
      padding: 10px 16px;
      border-bottom: ${({ $noBorder }) => ($noBorder ? 'none' : undefined)};
      font-weight: 400;
      font-size: 14px;
      line-height: 20px;
      color: ${COLOR.TEXT_NEUTRAL_TERTIARY};
      background-color: ${COLOR.GRAY_1};

      &:first-child {
        border-top-left-radius: 8px;
        border-bottom-left-radius: ${({ $noBorder }) =>
          $noBorder ? '8px' : '0px'};
      }

      &:last-child {
        border-top-right-radius: 8px;
        border-bottom-right-radius: ${({ $noBorder }) =>
          $noBorder ? '8px' : '0px'};
      }

      &:before {
        display: none;
      }
    }
  }

  .ant-table-tbody {
    .ant-table-cell {
      // The 1px divider takes its height from the bottom padding.
      padding: 12px 16px 11px;
      border-color: ${COLOR.GRAY_3};
    }
    .ant-table-row:last-child {
      .ant-table-cell {
        border-bottom: ${({ $noBorder }) => ($noBorder ? 'none' : undefined)};
        padding-bottom: ${({ $noBorder }) => ($noBorder ? '12px' : undefined)};

        &:first-child {
          border-bottom-left-radius: ${({ $noBorder }) =>
            $noBorder ? undefined : '8px'};
        }

        &:last-child {
          border-bottom-right-radius: ${({ $noBorder }) =>
            $noBorder ? undefined : '8px'};
        }
      }
    }
    .ant-table-placeholder {
      .ant-table-cell {
        border-bottom: ${({ $noBorder }) => ($noBorder ? 'none' : undefined)};
      }
    }
  }
`;

/** The Pearl spinner replaces antd's dots, so it pairs only with a boolean `loading`. */
type LoadingProps<T> =
  | { hasPearlSpinner: true; loading?: boolean }
  | { hasPearlSpinner?: false; loading?: TableProps<T>['loading'] };

type CustomTableProps<T> = Omit<TableProps<T>, 'loading'> &
  LoadingProps<T> & {
    $noBorder?: boolean;
  };

export function Table<T extends Record<string, unknown>>({
  $noBorder = true,
  hasPearlSpinner,
  loading,
  ...props
}: CustomTableProps<T>) {
  return (
    <TableWrapper $noBorder={$noBorder}>
      <AntdTable<T>
        loading={
          hasPearlSpinner
            ? { spinning: !!loading, indicator: <LoadingSpinner /> }
            : loading
        }
        {...props}
      />
    </TableWrapper>
  );
}
