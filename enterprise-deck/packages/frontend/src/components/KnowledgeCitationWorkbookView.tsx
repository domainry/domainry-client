import { t } from '@lingui/core/macro';
import { BooleanNumber, BorderStyleTypes, HorizontalAlign, VerticalAlign, WrapStrategy, type IBorderStyleData, type ICellData, type IStyleData, type IWorkbookData } from '@univerjs/core';
import type { KnowledgeCitationAnchor } from '@verdent/core/services/Application/KnowledgeAgentToolPort';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SSF, utils } from 'xlsx';

const ROWS_PER_PAGE = 100;

function borderStyle(border?: IBorderStyleData | null | void): string | undefined {
  if (!border || border.s === BorderStyleTypes.NONE) return undefined;
  const style = border.s === BorderStyleTypes.DOUBLE ? 'double' : border.s === BorderStyleTypes.DOTTED ? 'dotted'
    : border.s === BorderStyleTypes.DASHED ? 'dashed' : 'solid';
  const width = border.s === BorderStyleTypes.THICK || style === 'double' ? 3 : border.s === BorderStyleTypes.MEDIUM ? 2 : 1;
  return `${width}px ${style} ${border.cl.rgb ?? '#000000'}`;
}

function cellStyle(style: IStyleData | undefined): CSSProperties {
  const horizontal: Partial<Record<HorizontalAlign, CSSProperties['textAlign']>> = {
    [HorizontalAlign.LEFT]: 'left', [HorizontalAlign.CENTER]: 'center', [HorizontalAlign.RIGHT]: 'right',
  };
  const vertical: Partial<Record<VerticalAlign, CSSProperties['verticalAlign']>> = {
    [VerticalAlign.TOP]: 'top', [VerticalAlign.MIDDLE]: 'middle', [VerticalAlign.BOTTOM]: 'bottom',
  };
  return {
    fontFamily: style?.ff ?? undefined, fontSize: style?.fs ? `${style.fs}pt` : undefined,
    fontWeight: style?.bl === BooleanNumber.TRUE ? 'bold' : undefined,
    fontStyle: style?.it === BooleanNumber.TRUE ? 'italic' : undefined,
    textDecoration: style?.ul?.s === BooleanNumber.TRUE ? 'underline' : undefined,
    color: style?.cl?.rgb ?? undefined, backgroundColor: style?.bg?.rgb ?? undefined,
    textAlign: style?.ht == null ? undefined : horizontal[style.ht],
    verticalAlign: style?.vt == null ? undefined : vertical[style.vt],
    whiteSpace: style?.tb === WrapStrategy.WRAP ? 'pre-wrap' : 'pre',
    borderTop: borderStyle(style?.bd?.t), borderRight: borderStyle(style?.bd?.r),
    borderBottom: borderStyle(style?.bd?.b), borderLeft: borderStyle(style?.bd?.l),
  };
}

function displayedValue(cell: ICellData | undefined, style?: IStyleData): string {
  if (cell?.v == null) return cell?.f ?? '';
  if (style?.n?.pattern && typeof cell.v === 'number') {
    try { return SSF.format(style.n.pattern, cell.v); } catch { /* Preserve the stored value if the format is unsupported. */ }
  }
  return String(cell.v);
}

// A source-file viewer deliberately owns no editor, document-wide focus
// manager, keyboard shortcuts, portals, or commands outside this card.
export function KnowledgeCitationWorkbookView({ snapshot, anchor, onReady, onFailure }: {
  snapshot: IWorkbookData; anchor?: KnowledgeCitationAnchor; onReady(): void; onFailure(): void;
}) {
  const initialSheet = snapshot.sheetOrder.find(id => snapshot.sheets[id]?.name === anchor?.sheet)
    ?? snapshot.sheetOrder[0]!;
  const [sheetId, setSheetId] = useState(initialSheet);
  const [rowPage, setRowPage] = useState(Math.floor(((anchor?.row_range?.[0] ?? 1) - 1) / ROWS_PER_PAGE));
  const viewportRef = useRef<HTMLDivElement>(null);
  const sheet = snapshot.sheets[sheetId]!;
  const dimensions = useMemo(() => {
    const bounds = { rows: 1, columns: 1 };
    for (const [row, cells] of Object.entries(sheet.cellData ?? {})) {
      bounds.rows = Math.max(bounds.rows, Number(row) + 1);
      for (const col of Object.keys(cells ?? {})) bounds.columns = Math.max(bounds.columns, Number(col) + 1);
    }
    return bounds;
  }, [sheet]);
  const start = rowPage * ROWS_PER_PAGE;
  const end = Math.min(dimensions.rows, start + ROWS_PER_PAGE);
  useEffect(() => {
    const range = anchor?.row_range;
    if (anchor?.sheet && !snapshot.sheetOrder.some(id => snapshot.sheets[id]?.name === anchor.sheet) ||
      range && (range.length !== 2 || !range.every(Number.isSafeInteger) || range[0]! < 1 || range[1]! < range[0]! || range[0]! > dimensions.rows)) {
      onFailure(); return;
    }
    onReady();
  }, [snapshot, anchor, dimensions.rows, onReady, onFailure]);
  useEffect(() => { if (viewportRef.current) viewportRef.current.scrollTop = 0; }, [sheetId, rowPage]);
  return <div className='flex size-full flex-col overflow-hidden bg-white text-black' data-testid='citation-workbook-view'>
    <div className='min-h-0 flex-1 overflow-auto' ref={viewportRef}>
      <table className='border-collapse text-[12px]' style={{ tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: 40 }} />
          {Array.from({ length: dimensions.columns }, (_, col) => <col key={col} style={{ width: sheet.columnData?.[col]?.w ?? sheet.defaultColumnWidth ?? 88 }} />)}
        </colgroup>
        <thead className='sticky top-0 z-[1] bg-neutral-100'>
          <tr><th className='border border-neutral-200' />{Array.from({ length: dimensions.columns }, (_, col) =>
            <th key={col} className='border border-neutral-200 px-2 py-1 font-normal'>{utils.encode_col(col)}</th>)}</tr>
        </thead>
        <tbody>{Array.from({ length: Math.max(0, end - start) }, (_, offset) => {
          const row = start + offset;
          const matched = sheet.name === anchor?.sheet && row + 1 >= (anchor?.row_range?.[0] ?? Infinity) && row + 1 <= (anchor?.row_range?.[1] ?? -1);
          return <tr key={row} style={{ height: sheet.rowData?.[row]?.h ?? sheet.defaultRowHeight ?? 24,
            display: sheet.rowData?.[row]?.hd === BooleanNumber.TRUE ? 'none' : undefined }}>
            <th className='sticky left-0 border border-neutral-200 bg-neutral-100 px-2 font-normal'>{row + 1}</th>
            {Array.from({ length: dimensions.columns }, (_, col) => {
              const merge = sheet.mergeData?.find(range => row >= range.startRow && row <= range.endRow && col >= range.startColumn && col <= range.endColumn);
              if (merge && (col !== merge.startColumn || row !== Math.max(start, merge.startRow))) return null;
              const cell = sheet.cellData?.[merge?.startRow ?? row]?.[merge?.startColumn ?? col];
              const style = (typeof cell?.s === 'string' ? snapshot.styles[cell.s] : cell?.s) ?? undefined;
              const css = cellStyle(style);
              if (matched) css.boxShadow = 'inset 0 0 0 1px #8ab4ff';
              return <td key={col} className='border border-neutral-200 px-2 py-1' data-matched={matched || undefined}
                rowSpan={merge ? Math.min(end - 1, merge.endRow) - row + 1 : undefined}
                colSpan={merge ? merge.endColumn - merge.startColumn + 1 : undefined}
                style={{ ...css, minWidth: sheet.columnData?.[col]?.w ?? sheet.defaultColumnWidth ?? 88,
                  display: sheet.columnData?.[col]?.hd === BooleanNumber.TRUE ? 'none' : undefined }}>
                {displayedValue(cell, style)}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div>
    <div className='flex shrink-0 items-center gap-1 overflow-x-auto border-t border-neutral-200 bg-neutral-50 p-1.5' role='tablist' aria-label={t`Sheets`}>
      {snapshot.sheetOrder.map(id => <button key={id} type='button' role='tab' aria-selected={id === sheetId}
        className={`shrink-0 rounded px-3 py-1.5 text-xs ${id === sheetId ? 'bg-white font-medium text-blue-700 shadow-sm' : 'text-neutral-600'}`}
        onClick={() => { setSheetId(id); setRowPage(0); }}>{snapshot.sheets[id]?.name}</button>)}
      {dimensions.rows > ROWS_PER_PAGE ? <span className='ml-auto flex shrink-0 items-center gap-2 text-xs'>
        <button type='button' aria-label={t`Previous`} disabled={rowPage === 0} onClick={() => setRowPage(value => value - 1)}>‹</button>
        {start + 1}–{end} / {dimensions.rows}
        <button type='button' aria-label={t`Next`} disabled={end >= dimensions.rows} onClick={() => setRowPage(value => value + 1)}>›</button>
      </span> : null}
    </div>
  </div>;
}
