import { type ComponentPropsWithoutRef, useCallback, useRef } from 'react';
import type { Components } from 'react-markdown';
import { CopyButton } from './CopyButton';

type MarkdownElementProps<TagName extends keyof React.JSX.IntrinsicElements> =
  ComponentPropsWithoutRef<TagName> & { node?: unknown };

function mergeTableClassNames(
  baseClassName: string,
  className: string | undefined,
): string {
  return className ? `${baseClassName} ${className}` : baseClassName;
}

function getMarkdownCellText(cell: HTMLTableCellElement): string {
  return (cell.innerText ?? cell.textContent ?? '')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');
}

export function getTableClipboardText(table: HTMLTableElement): string {
  const rows = Array.from(table.rows, row =>
    Array.from(row.cells, getMarkdownCellText),
  );
  if (rows.length === 0) return '';

  const columnCount = Math.max(...rows.map(row => row.length));
  const formatRow = (row: string[]) =>
    `| ${Array.from({ length: columnCount }, (_, index) => row[index] ?? '').join(' | ')} |`;

  return [
    formatRow(rows[0]),
    formatRow(Array.from({ length: columnCount }, () => '---')),
    ...rows.slice(1).map(formatRow),
  ].join('\n');
}

function MarkdownTable({
  children,
  className,
  node: _node,
  ...props
}: MarkdownElementProps<'table'>) {
  const tableRef = useRef<HTMLTableElement>(null);

  const handleCopy = useCallback(async () => {
    if (!tableRef.current) return;
    await navigator.clipboard.writeText(getTableClipboardText(tableRef.current));
  }, []);

  return (
    <div className='group relative my-4'>
      <div className='overflow-x-auto'>
        <table
          {...props}
          ref={tableRef}
          className={mergeTableClassNames(
            'min-w-full border-collapse',
            className,
          )}
        >
          {children}
        </table>
      </div>
      <div className='pointer-events-none absolute right-0 top-1 z-10 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100'>
        <CopyButton
          size='sm'
          className='pointer-events-auto !rounded-[6px] !text-black-clear-45-v2 bg-background-feed-AI-background-v2'
          onCopy={handleCopy}
        />
      </div>
    </div>
  );
}

export const markdownTableComponents = {
  table: MarkdownTable,
  thead: ({
    children,
    className,
    node: _node,
    ...props
  }: MarkdownElementProps<'thead'>) => (
    <thead
      {...props}
      className={mergeTableClassNames(
        '[&>tr]:border-b [&>tr]:border-black-clear-10-v2',
        className,
      )}
    >
      {children}
    </thead>
  ),
  tbody: ({
    children,
    className,
    node: _node,
    ...props
  }: MarkdownElementProps<'tbody'>) => (
    <tbody
      {...props}
      className={mergeTableClassNames(
        '[&>tr+tr]:border-t-[0.5px] [&>tr+tr]:border-black-clear-10-v2',
        className,
      )}
    >
      {children}
    </tbody>
  ),
  th: ({
    children,
    className,
    node: _node,
    ...props
  }: MarkdownElementProps<'th'>) => (
    <th
      {...props}
      className={mergeTableClassNames(
        'px-3 py-2 text-left text-[14px] font-medium leading-5 first:pl-0',
        className,
      )}
    >
      {children}
    </th>
  ),
  td: ({
    children,
    className,
    node: _node,
    ...props
  }: MarkdownElementProps<'td'>) => (
    <td
      {...props}
      className={mergeTableClassNames(
        'px-3 py-2 text-sm first:pl-0',
        className,
      )}
    >
      {children}
    </td>
  ),
} satisfies Partial<Components>;
