import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { DataTableProps } from '../catalog';

import { useFontColorStyle } from './shared';

const ALIGN_CLASS: Record<string, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const RICH_CELL_TEXT_CLASS: Record<string, string> = {
  success: 'text-status-success-success-v2',
  warning: 'text-status-warning-warning-v2',
  error: 'text-status-error-error-v2',
  info: 'text-status-info-info-v2',
  muted: 'text-black-clear-45-v2',
};

export function DataTable({ element }: ComponentRenderProps<DataTableProps>) {
  const {
    columns = [],
    rows = [],
    caption,
    compact,
    columnWidth,
    emptyMessage = 'No data',
    style: customStyle,
    className: customClassName,
  } = element.props ?? { columns: [], rows: [] };
  const fontColorStyle = useFontColorStyle();

  if (columns.length === 0) return null;

  const cellPadding = compact ? 'px-[8px] py-[4px]' : 'px-[12px] py-[6px]';
  const renderCell = (
    value:
      | string
      | number
      | {
          text: string;
          variant?: 'success' | 'warning' | 'error' | 'info' | 'muted';
        }
      | undefined,
  ) => {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      const richClassName =
        RICH_CELL_TEXT_CLASS[value.variant ?? 'muted'] ?? RICH_CELL_TEXT_CLASS.muted;
      return <span className={richClassName}>{value.text}</span>;
    }
    return value;
  };

  return (
    <div
      className={`flex flex-col gap-2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {caption && (
        <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>{caption}</span>
      )}
      <div className='overflow-x-auto overflow-y-hidden rounded-[6px] bg-background-manger-modal-v2'>
        <table className='w-full border-collapse text-[13px] font-medium leading-[20px]'>
          <thead>
            <tr className='bg-[var(--color-black-clear-4-v2)] border-[0.5px] border-[var(--color-black-clear-4-v2)]'>
              {columns.map(col => (
                <th
                  key={col.key}
                  className={`${cellPadding} font-medium text-black-clear-85-v2 ${ALIGN_CLASS[col.align ?? 'left']}`}
                  style={columnWidth?.[col.key] ? { width: columnWidth[col.key] } : undefined}
                >
                  <span className='block truncate whitespace-nowrap'>{col.label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className={`${cellPadding} text-center text-black-clear-45-v2`}
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className='border-b-[0.5px] border-l-[0.5px] border-r-[0.5px] border-[var(--color-black-clear-4-v2)] transition-colors duration-100 hover:bg-[var(--color-black-clear-4-v2)]'
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      className={`${cellPadding} text-black-clear-85-v2 ${ALIGN_CLASS[col.align ?? 'left']}`}
                      style={columnWidth?.[col.key] ? { width: columnWidth[col.key] } : undefined}
                    >
                      <span className='block truncate whitespace-nowrap'>
                        {renderCell(row[col.key])}
                      </span>
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
