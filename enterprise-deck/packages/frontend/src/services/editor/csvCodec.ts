import Papa from 'papaparse';

export const CSV_EDIT_MAX_BYTES = 10 * 1024 * 1024;
export const CSV_EDIT_MAX_ROWS = 100_000;

export interface CsvDialect {
  delimiter: string;
  lineEnding: '\n' | '\r\n';
  hasBom: boolean;
  hasTrailingNewline: boolean;
}

export interface CsvDocument {
  rows: string[][];
  dialect: CsvDialect;
  byteLength: number;
  rowCount: number;
  columnCount: number;
  hasHeader: boolean;
  readonly: boolean;
}

export function parseCsv(content: string): CsvDocument {
  const hasBom = content.charCodeAt(0) === 0xfeff;
  const source = hasBom ? content.slice(1) : content;
  const hasTrailingNewline = source.endsWith('\n');
  const result = Papa.parse<string[]>(source, {
    delimiter: '',
    skipEmptyLines: false,
  });
  const rows = normalizeRows(result.data, hasTrailingNewline);
  const byteLength = new TextEncoder().encode(content).byteLength;
  const columnCount = rows.reduce((maximum, row) => Math.max(maximum, row.length), 0);

  return {
    rows,
    dialect: {
      delimiter: result.meta.delimiter || ',',
      lineEnding: source.includes('\r\n') ? '\r\n' : '\n',
      hasBom,
      hasTrailingNewline,
    },
    byteLength,
    rowCount: rows.length,
    columnCount,
    hasHeader: detectHeader(rows),
    readonly: byteLength > CSV_EDIT_MAX_BYTES || rows.length > CSV_EDIT_MAX_ROWS,
  };
}

export function serializeCsv(rows: string[][], dialect: CsvDialect): string {
  let content = Papa.unparse(trimTrailingEmptyRows(rows), {
    delimiter: dialect.delimiter,
    newline: dialect.lineEnding,
    quotes: false,
    skipEmptyLines: false,
  });

  if (dialect.hasTrailingNewline && !content.endsWith(dialect.lineEnding)) {
    content += dialect.lineEnding;
  }

  return dialect.hasBom ? `\uFEFF${content}` : content;
}

function normalizeRows(rows: string[][], hasTrailingNewline: boolean): string[][] {
  const normalized = rows.map(row => row.map(value => String(value ?? '')));
  const trailingRow = normalized[normalized.length - 1];
  if (hasTrailingNewline && trailingRow?.length === 1 && trailingRow[0] === '') {
    normalized.pop();
  }
  return normalized.length > 0 ? normalized : [[]];
}

function trimTrailingEmptyRows(rows: string[][]): string[][] {
  const result = rows.map(row => [...row]);
  while (result.length > 1 && result[result.length - 1]?.every(value => value === '')) {
    result.pop();
  }
  return result;
}

function detectHeader(rows: string[][]): boolean {
  const firstRow = rows[0];
  const sampleRows = rows.slice(1, 6);
  if (!firstRow || firstRow.length < 2 || sampleRows.length === 0) return false;

  const nonEmptyHeaders = firstRow.filter(value => value.trim().length > 0);
  const uniqueHeaders = new Set(nonEmptyHeaders.map(value => value.trim().toLocaleLowerCase()));
  if (nonEmptyHeaders.length / firstRow.length < 0.75 || uniqueHeaders.size !== nonEmptyHeaders.length) {
    return false;
  }

  let typeDifferences = 0;
  for (let column = 0; column < firstRow.length; column++) {
    const headerType = valueType(firstRow[column] ?? '');
    const dataTypes = sampleRows
      .map(row => valueType(row[column] ?? ''))
      .filter(type => type !== 'empty');
    if (dataTypes.length > 0 && dataTypes.some(type => type !== headerType)) {
      typeDifferences++;
    }
  }

  return typeDifferences >= Math.ceil(firstRow.length / 3);
}

function valueType(value: string): 'empty' | 'number' | 'boolean' | 'text' {
  const normalized = value.trim();
  if (!normalized) return 'empty';
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return 'number';
  if (/^(true|false)$/i.test(normalized)) return 'boolean';
  return 'text';
}