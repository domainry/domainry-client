import {
  BooleanNumber,
  BorderStyleTypes,
  CellValueType,
  HorizontalAlign,
  LocaleType,
  TextDecoration,
  VerticalAlign,
  WrapStrategy,
  type IBorderStyleData,
  type ICellData,
  type IStyleData,
  type IWorkbookData,
} from '@univerjs/core';
import ExcelJS, { type Alignment, type Border, type Borders } from 'exceljs';
import { unzipSync } from 'fflate';
import * as XLSX from 'xlsx';

const DEFAULT_COLUMN_WIDTH = 88;
const DEFAULT_ROW_HEIGHT = 24;
const EXCEL_COLUMN_WIDTH_FACTOR = 7;
const POINT_TO_PIXEL = 96 / 72;
const MAX_XLSX_COMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_XLSX_EXPANDED_BYTES = 100 * 1024 * 1024;
const MAX_XLSX_ARCHIVE_ENTRIES = 10_000;

export type XlsxSaveMode = 'in-place' | 'copy-only';
export type XlsxLossyReason =
  | 'Charts or images'
  | 'Comments'
  | 'Conditional formatting'
  | 'Data validation'
  | 'Embedded objects'
  | 'Excel tables'
  | 'External links'
  | 'Filters'
  | 'Hidden sheets'
  | 'Hyperlinks'
  | 'Legacy XLS format'
  | 'Macros'
  | 'Named ranges'
  | 'Pivot tables'
  | 'Sheet protection'
  | 'Slicers'
  | 'Workbook metadata';

export interface XlsxDecodeResult {
  snapshot: IWorkbookData;
  saveMode: XlsxSaveMode;
  lossyReasons: XlsxLossyReason[];
  parseWarnings: string[];
}

export class UnsupportedXlsxError extends Error {}

interface SheetJsCell extends XLSX.CellObject {
  s?: {
    font?: {
      name?: string;
      sz?: number;
      bold?: boolean;
      italic?: boolean;
      underline?: boolean | string;
      color?: { rgb?: string };
    };
    fill?: { fgColor?: { rgb?: string }; patternType?: string };
    alignment?: { horizontal?: string; vertical?: string; wrapText?: boolean };
    border?: Record<string, { style?: string; color?: { rgb?: string } }>;
  };
}

function normalizeRgb(rgb?: string): string | undefined {
  if (!rgb) return undefined;
  return `#${rgb.replace('#', '').slice(-6).toUpperCase()}`;
}

function rgbToArgb(rgb?: string | null | void): string | undefined {
  if (!rgb) return undefined;
  return `FF${rgb.replace('#', '').slice(-6).toUpperCase()}`;
}

function sheetJsBorderStyleToUniver(style?: string): BorderStyleTypes {
  switch (style) {
    case 'hair':
      return BorderStyleTypes.HAIR;
    case 'dotted':
      return BorderStyleTypes.DOTTED;
    case 'dashed':
      return BorderStyleTypes.DASHED;
    case 'dashDot':
      return BorderStyleTypes.DASH_DOT;
    case 'dashDotDot':
      return BorderStyleTypes.DASH_DOT_DOT;
    case 'double':
      return BorderStyleTypes.DOUBLE;
    case 'medium':
      return BorderStyleTypes.MEDIUM;
    case 'mediumDashed':
      return BorderStyleTypes.MEDIUM_DASHED;
    case 'mediumDashDot':
      return BorderStyleTypes.MEDIUM_DASH_DOT;
    case 'mediumDashDotDot':
      return BorderStyleTypes.MEDIUM_DASH_DOT_DOT;
    case 'slantDashDot':
      return BorderStyleTypes.SLANT_DASH_DOT;
    case 'thick':
      return BorderStyleTypes.THICK;
    default:
      return BorderStyleTypes.THIN;
  }
}

function univerBorderStyleToExcel(style: BorderStyleTypes): Border['style'] {
  switch (style) {
    case BorderStyleTypes.HAIR:
      return 'hair';
    case BorderStyleTypes.DOTTED:
      return 'dotted';
    case BorderStyleTypes.DASHED:
      return 'dashed';
    case BorderStyleTypes.DASH_DOT:
      return 'dashDot';
    case BorderStyleTypes.DASH_DOT_DOT:
      return 'dashDotDot';
    case BorderStyleTypes.DOUBLE:
      return 'double';
    case BorderStyleTypes.MEDIUM:
      return 'medium';
    case BorderStyleTypes.MEDIUM_DASHED:
      return 'mediumDashed';
    case BorderStyleTypes.MEDIUM_DASH_DOT:
      return 'mediumDashDot';
    case BorderStyleTypes.MEDIUM_DASH_DOT_DOT:
      return 'mediumDashDotDot';
    case BorderStyleTypes.SLANT_DASH_DOT:
      return 'slantDashDot';
    case BorderStyleTypes.THICK:
      return 'thick';
    default:
      return 'thin';
  }
}

function borderToUniver(
  border?: { style?: string; color?: { rgb?: string } },
): IBorderStyleData | undefined {
  if (!border?.style) return undefined;
  return {
    s: sheetJsBorderStyleToUniver(border.style),
    cl: { rgb: normalizeRgb(border.color?.rgb) ?? '#000000' },
  };
}

function borderToExcel(border?: IBorderStyleData | null | void): Border | undefined {
  if (!border || border.s === BorderStyleTypes.NONE) return undefined;
  return {
    style: univerBorderStyleToExcel(border.s),
    color: { argb: rgbToArgb(border.cl.rgb) ?? 'FF000000' },
  };
}

function sheetJsStyleToUniver(cell: SheetJsCell): IStyleData | undefined {
  const style = cell.s;
  const font = style?.font;
  const horizontal: Record<string, HorizontalAlign> = {
    left: HorizontalAlign.LEFT,
    center: HorizontalAlign.CENTER,
    right: HorizontalAlign.RIGHT,
    justify: HorizontalAlign.JUSTIFIED,
    distributed: HorizontalAlign.DISTRIBUTED,
  };
  const vertical: Record<string, VerticalAlign> = {
    top: VerticalAlign.TOP,
    center: VerticalAlign.MIDDLE,
    middle: VerticalAlign.MIDDLE,
    bottom: VerticalAlign.BOTTOM,
  };
  const result: IStyleData = {
    ff: font?.name,
    fs: font?.sz,
    bl: font?.bold ? BooleanNumber.TRUE : undefined,
    it: font?.italic ? BooleanNumber.TRUE : undefined,
    ul: font?.underline
      ? {
          s: BooleanNumber.TRUE,
          t: font.underline === 'double' ? TextDecoration.DOUBLE : TextDecoration.SINGLE,
        }
      : undefined,
    cl: normalizeRgb(font?.color?.rgb) ? { rgb: normalizeRgb(font?.color?.rgb) } : undefined,
    bg: normalizeRgb(style?.fill?.fgColor?.rgb)
      ? { rgb: normalizeRgb(style?.fill?.fgColor?.rgb) }
      : undefined,
    ht: style?.alignment?.horizontal
      ? horizontal[style.alignment.horizontal]
      : undefined,
    vt: style?.alignment?.vertical ? vertical[style.alignment.vertical] : undefined,
    tb: style?.alignment?.wrapText ? WrapStrategy.WRAP : undefined,
    bd: style?.border
      ? {
          t: borderToUniver(style.border.top),
          r: borderToUniver(style.border.right),
          b: borderToUniver(style.border.bottom),
          l: borderToUniver(style.border.left),
        }
      : undefined,
    n: typeof cell.z === 'string' ? { pattern: cell.z } : undefined,
  };
  return Object.values(result).some(value => value !== undefined) ? result : undefined;
}

function sheetJsCellToUniver(cell: SheetJsCell): ICellData {
  const style = sheetJsStyleToUniver(cell);
  const formula = cell.f ? `=${cell.f}` : undefined;
  if (cell.t === 'b') return { v: Boolean(cell.v), t: CellValueType.BOOLEAN, f: formula, s: style };
  if (cell.t === 'n') return { v: Number(cell.v), t: CellValueType.NUMBER, f: formula, s: style };
  if (cell.t === 'd') {
    const value = cell.v instanceof Date ? cell.v.toISOString() : String(cell.v ?? '');
    return { v: value, t: CellValueType.STRING, f: formula, s: style };
  }
  if (cell.t === 'e') return { v: cell.w ?? String(cell.v ?? ''), t: CellValueType.STRING, s: style };
  return { v: cell.v == null ? '' : String(cell.v), t: CellValueType.STRING, f: formula, s: style };
}

function inspectPackage(bytes: Uint8Array): {
  lossyReasons: XlsxLossyReason[];
  hasEncryptedPackage: boolean;
} {
  if (bytes.byteLength > MAX_XLSX_COMPRESSED_BYTES) {
    throw new UnsupportedXlsxError('The workbook is too large to edit safely.');
  }
  const reasons = new Set<XlsxLossyReason>();
  let expandedBytes = 0;
  let entryCount = 0;
  const archive = unzipSync(bytes, {
    filter: file => {
      entryCount += 1;
      expandedBytes += file.originalSize;
      if (
        entryCount > MAX_XLSX_ARCHIVE_ENTRIES ||
        expandedBytes > MAX_XLSX_EXPANDED_BYTES
      ) {
        throw new UnsupportedXlsxError('The workbook expands beyond the safe editing limit.');
      }
      return true;
    },
  });
  const files = Object.keys(archive);
  const hasEncryptedPackage =
    files.some(file => file.toLowerCase().includes('encryptedpackage')) ||
    files.some(file => file.toLowerCase().includes('encryptioninfo'));
  const hasPrefix = (prefix: string) => files.some(file => file.startsWith(prefix));
  if (
    hasPrefix('xl/charts/') ||
    hasPrefix('xl/drawings/') ||
    hasPrefix('xl/media/') ||
    hasPrefix('xl/chartsheets/')
  ) {
    reasons.add('Charts or images');
  }
  if (hasPrefix('xl/pivotTables/') || hasPrefix('xl/pivotCache/')) reasons.add('Pivot tables');
  if (hasPrefix('xl/tables/')) reasons.add('Excel tables');
  if (hasPrefix('xl/externalLinks/')) reasons.add('External links');
  if (hasPrefix('xl/comments') || hasPrefix('xl/threadedComments/')) reasons.add('Comments');
  if (hasPrefix('xl/slicers/') || hasPrefix('xl/slicerCaches/')) reasons.add('Slicers');
  if (hasPrefix('xl/activeX/') || hasPrefix('xl/embeddings/')) reasons.add('Embedded objects');
  if (files.includes('xl/vbaProject.bin')) reasons.add('Macros');

  const decoder = new TextDecoder();
  for (const file of files.filter(
    path => path.startsWith('xl/worksheets/sheet') && path.endsWith('.xml'),
  )) {
    const xml = decoder.decode(archive[file]);
    if (xml.includes('<conditionalFormatting') || xml.includes(':conditionalFormatting')) {
      reasons.add('Conditional formatting');
    }
    if (xml.includes('<dataValidations') || xml.includes(':dataValidations')) {
      reasons.add('Data validation');
    }
    if (xml.includes('<hyperlink') || xml.includes(':hyperlink')) reasons.add('Hyperlinks');
    if (xml.includes('<sheetProtection') || xml.includes(':sheetProtection')) {
      reasons.add('Sheet protection');
    }
    if (xml.includes('<autoFilter') || xml.includes(':autoFilter')) reasons.add('Filters');
  }
  return { lossyReasons: [...reasons], hasEncryptedPackage };
}

function resolveStyle(
  snapshot: IWorkbookData,
  style?: IStyleData | string | null | void,
): IStyleData | undefined {
  if (!style) return undefined;
  return typeof style === 'string' ? snapshot.styles[style] ?? undefined : style;
}

function applyUniverStyle(cell: ExcelJS.Cell, style?: IStyleData): void {
  if (!style) return;
  cell.font = {
    name: style.ff ?? undefined,
    size: style.fs,
    bold: style.bl === BooleanNumber.TRUE,
    italic: style.it === BooleanNumber.TRUE,
    underline:
      style.ul?.s === BooleanNumber.TRUE
        ? style.ul.t === TextDecoration.DOUBLE
          ? 'double'
          : true
        : false,
    color: rgbToArgb(style.cl?.rgb) ? { argb: rgbToArgb(style.cl?.rgb) } : undefined,
  };
  if (style.bg?.rgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: rgbToArgb(style.bg.rgb) ?? 'FFFFFFFF' },
    };
  }
  const horizontal: Partial<Record<HorizontalAlign, Alignment['horizontal']>> = {
    [HorizontalAlign.LEFT]: 'left',
    [HorizontalAlign.CENTER]: 'center',
    [HorizontalAlign.RIGHT]: 'right',
    [HorizontalAlign.JUSTIFIED]: 'justify',
    [HorizontalAlign.DISTRIBUTED]: 'distributed',
  };
  const vertical: Partial<Record<VerticalAlign, Alignment['vertical']>> = {
    [VerticalAlign.TOP]: 'top',
    [VerticalAlign.MIDDLE]: 'middle',
    [VerticalAlign.BOTTOM]: 'bottom',
  };
  cell.alignment = {
    horizontal: style.ht ? horizontal[style.ht] : undefined,
    vertical: style.vt ? vertical[style.vt] : undefined,
    wrapText: style.tb === WrapStrategy.WRAP,
  };
  const border: Partial<Borders> = {
    top: borderToExcel(style.bd?.t),
    right: borderToExcel(style.bd?.r),
    bottom: borderToExcel(style.bd?.b),
    left: borderToExcel(style.bd?.l),
  };
  if (Object.values(border).some(Boolean)) cell.border = border;
  if (style.n?.pattern) cell.numFmt = style.n.pattern;
}

export async function decodeXlsx(
  buffer: ArrayBuffer,
  sourceExtension?: string,
): Promise<XlsxDecodeResult> {
  const bytes = new Uint8Array(buffer);
  const isLegacyXls =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1;
  let lossyReasons: XlsxLossyReason[];
  if (isLegacyXls) {
    lossyReasons = ['Legacy XLS format'];
  } else {
    let inspection: ReturnType<typeof inspectPackage>;
    try {
      inspection = inspectPackage(bytes);
    } catch (error) {
      if (error instanceof UnsupportedXlsxError) throw error;
      throw new UnsupportedXlsxError('The file is not a valid Excel workbook.');
    }
    if (inspection.hasEncryptedPackage) {
      throw new UnsupportedXlsxError('Encrypted XLSX files cannot be edited.');
    }
    lossyReasons = inspection.lossyReasons;
  }
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(bytes, {
      type: 'array',
      cellDates: false,
      cellFormula: true,
      cellNF: true,
      cellStyles: true,
      sheetStubs: true,
    });
  } catch (error) {
    throw new UnsupportedXlsxError(
      error instanceof Error ? error.message : 'SheetJS could not parse the workbook.',
    );
  }
  if (workbook.SheetNames.length === 0) throw new Error('Workbook contains no worksheets.');

  if (workbook.Workbook?.Names?.length) lossyReasons.push('Named ranges');
  if (
    workbook.Workbook?.Sheets?.some(sheet => sheet.Hidden != null && sheet.Hidden !== 0)
  ) {
    lossyReasons.push('Hidden sheets');
  }
  if (workbook.Workbook?.WBProps?.CodeName) lossyReasons.push('Workbook metadata');
  const normalizedLossyReasons = [...new Set(lossyReasons)];
  if (sourceExtension?.toLowerCase() === '.xlsm' && !normalizedLossyReasons.includes('Macros')) {
    normalizedLossyReasons.push('Macros');
  }
  const sheets: IWorkbookData['sheets'] = {};
  const sheetOrder: string[] = [];
  workbook.SheetNames.forEach((name, sheetIndex) => {
    const worksheet = workbook.Sheets[name];
    if (!worksheet) return;
    const sheetId = `sheet-${sheetIndex + 1}`;
    sheetOrder.push(sheetId);
    const range = XLSX.utils.decode_range(worksheet['!ref'] ?? 'A1');
    const cellData: Record<number, Record<number, ICellData>> = {};
    for (let rowIndex = range.s.r; rowIndex <= range.e.r; rowIndex++) {
      for (let columnIndex = range.s.c; columnIndex <= range.e.c; columnIndex++) {
        const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })] as
          | SheetJsCell
          | undefined;
        if (!cell || (cell.v == null && !cell.f && !cell.s)) continue;
        cellData[rowIndex] ??= {};
        cellData[rowIndex][columnIndex] = sheetJsCellToUniver(cell);
      }
    }
    const rowData: Record<number, { h?: number; hd?: BooleanNumber }> = {};
    worksheet['!rows']?.forEach((row, index) => {
      if (!row) return;
      rowData[index] = {
        h: row.hpx ?? (row.hpt ? row.hpt * POINT_TO_PIXEL : undefined),
        hd: row.hidden ? BooleanNumber.TRUE : undefined,
      };
    });
    const columnData: Record<number, { w?: number; hd?: BooleanNumber }> = {};
    worksheet['!cols']?.forEach((column, index) => {
      if (!column) return;
      columnData[index] = {
        w: column.wpx ?? (column.width ? column.width * EXCEL_COLUMN_WIDTH_FACTOR : undefined),
        hd: column.hidden ? BooleanNumber.TRUE : undefined,
      };
    });
    sheets[sheetId] = {
      id: sheetId,
      name,
      rowCount: Math.max(range.e.r + 1, 100),
      columnCount: Math.max(range.e.c + 1, 26),
      defaultColumnWidth: DEFAULT_COLUMN_WIDTH,
      defaultRowHeight: DEFAULT_ROW_HEIGHT,
      cellData,
      rowData,
      columnData,
      mergeData: (worksheet['!merges'] ?? []).map(rangeValue => ({
        startRow: rangeValue.s.r,
        endRow: rangeValue.e.r,
        startColumn: rangeValue.s.c,
        endColumn: rangeValue.e.c,
      })),
    };
  });

  return {
    snapshot: {
      id: crypto.randomUUID(),
      name: workbook.Props?.Title || 'Workbook',
      appVersion: '0.25.1',
      locale: LocaleType.ZH_CN,
      styles: {},
      sheetOrder,
      sheets,
    },
    saveMode: normalizedLossyReasons.length > 0 ? 'copy-only' : 'in-place',
    lossyReasons: normalizedLossyReasons,
    parseWarnings: [],
  };
}

export async function encodeXlsx(snapshot: IWorkbookData): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.title = snapshot.name;
  for (const sheetId of snapshot.sheetOrder) {
    const sheet = snapshot.sheets[sheetId];
    if (!sheet) continue;
    const worksheet = workbook.addWorksheet(sheet.name || 'Sheet');
    Object.entries(sheet.cellData ?? {}).forEach(([rowIndex, row]) => {
      Object.entries(row ?? {}).forEach(([columnIndex, rawData]) => {
        const data = rawData as ICellData | undefined;
        if (!data) return;
        const cell = worksheet.getCell(Number(rowIndex) + 1, Number(columnIndex) + 1);
        cell.value = data.f
          ? { formula: data.f.replace(/^=/, ''), result: data.v ?? undefined }
          : (data.v ?? null);
        applyUniverStyle(cell, resolveStyle(snapshot, data.s));
      });
    });
    Object.entries(sheet.rowData ?? {}).forEach(([rowIndex, row]) => {
      const excelRow = worksheet.getRow(Number(rowIndex) + 1);
      if (row?.h) excelRow.height = row.h / POINT_TO_PIXEL;
      excelRow.hidden = row?.hd === BooleanNumber.TRUE;
    });
    Object.entries(sheet.columnData ?? {}).forEach(([columnIndex, column]) => {
      const excelColumn = worksheet.getColumn(Number(columnIndex) + 1);
      if (column?.w) excelColumn.width = column.w / EXCEL_COLUMN_WIDTH_FACTOR;
      excelColumn.hidden = column?.hd === BooleanNumber.TRUE;
    });
    for (const merge of sheet.mergeData ?? []) {
      worksheet.mergeCells(
        merge.startRow + 1,
        merge.startColumn + 1,
        merge.endRow + 1,
        merge.endColumn + 1,
      );
    }
  }
  const output = await workbook.xlsx.writeBuffer();
  return new Uint8Array(output);
}

export function workbookFingerprint(snapshot: IWorkbookData): string {
  return JSON.stringify({
    styles: snapshot.styles,
    sheetOrder: snapshot.sheetOrder,
    sheets: snapshot.sheetOrder.map(sheetId => {
      const sheet = snapshot.sheets[sheetId];
      return {
        id: sheetId,
        name: sheet?.name,
        cellData: sheet?.cellData,
        rowData: sheet?.rowData,
        columnData: sheet?.columnData,
        mergeData: sheet?.mergeData,
      };
    }),
  });
}

export function workbookStyleFingerprint(snapshot: IWorkbookData): string {
  return JSON.stringify({
    styles: snapshot.styles,
    sheets: snapshot.sheetOrder.map(sheetId => {
      const sheet = snapshot.sheets[sheetId];
      return {
        cellStyles: Object.entries(sheet?.cellData ?? {}).map(([rowIndex, row]) => [
          rowIndex,
          Object.entries(row ?? {}).map(([columnIndex, rawCell]) => {
            const cell = rawCell as ICellData | undefined;
            return [columnIndex, cell?.s ?? null];
          }),
        ]),
        rowData: sheet?.rowData,
        columnData: sheet?.columnData,
      };
    }),
  });
}

export function workbookRows(snapshot: IWorkbookData): string[][] {
  const sheet = snapshot.sheets[snapshot.sheetOrder[0]];
  let lastRow = 0;
  let lastColumn = 0;
  for (const [rowKey, row] of Object.entries(sheet?.cellData ?? {})) {
    lastRow = Math.max(lastRow, Number(rowKey));
    for (const columnKey of Object.keys(row ?? {})) {
      lastColumn = Math.max(lastColumn, Number(columnKey));
    }
  }
  return Array.from({ length: lastRow + 1 }, (_, rowIndex) =>
    Array.from({ length: lastColumn + 1 }, (_, columnIndex) => {
      const cell = sheet?.cellData?.[rowIndex]?.[columnIndex] as ICellData | undefined;
      return String(cell?.v ?? '');
    }),
  );
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}