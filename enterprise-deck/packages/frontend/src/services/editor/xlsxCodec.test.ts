import {
  BooleanNumber,
  BorderStyleTypes,
  CellValueType,
  HorizontalAlign,
  LocaleType,
  type IWorkbookData,
} from '@univerjs/core';
import ExcelJS from 'exceljs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { decodeXlsx, encodeXlsx, UnsupportedXlsxError } from './xlsxCodec';

function createSnapshot(): IWorkbookData {
  return {
    id: 'workbook',
    name: 'Workbook',
    appVersion: '0.25.1',
    locale: LocaleType.ZH_CN,
    styles: {},
    sheetOrder: ['sheet-1', 'sheet-2'],
    sheets: {
      'sheet-1': {
        id: 'sheet-1',
        name: 'Summary',
        rowCount: 10,
        columnCount: 5,
        cellData: {
          0: {
            0: {
              v: '001234567890123456789',
              t: CellValueType.STRING,
              s: {
                ff: 'Arial',
                fs: 18,
                bl: BooleanNumber.TRUE,
                bg: { rgb: '#FFCC00' },
                cl: { rgb: '#112233' },
                ht: HorizontalAlign.CENTER,
                bd: {
                  b: {
                    s: BorderStyleTypes.DOUBLE,
                    cl: { rgb: '#445566' },
                  },
                },
              },
            },
          },
          1: {
            0: { v: 2, t: CellValueType.NUMBER },
            1: { v: 4, t: CellValueType.NUMBER, f: '=A2*2' },
          },
        },
        rowData: { 0: { h: 40 } },
        columnData: { 0: { w: 140 } },
        mergeData: [],
      },
      'sheet-2': {
        id: 'sheet-2',
        name: 'Details',
        rowCount: 10,
        columnCount: 5,
        cellData: { 0: { 0: { v: 'detail', t: CellValueType.STRING } } },
        mergeData: [],
      },
    },
  };
}

describe('xlsxCodec', () => {
  it('imports multiple sheets and formulas with SheetJS', async () => {
    const bytes = await encodeXlsx(createSnapshot());
    const decoded = await decodeXlsx(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );

    expect(decoded.saveMode).toBe('in-place');
    expect(decoded.snapshot.sheetOrder).toHaveLength(2);
    expect(decoded.snapshot.sheets['sheet-1']?.name).toBe('Summary');
    expect(decoded.snapshot.sheets['sheet-2']?.name).toBe('Details');
    expect(decoded.snapshot.sheets['sheet-1']?.cellData?.[0]?.[0]?.v).toBe(
      '001234567890123456789',
    );
    expect(decoded.snapshot.sheets['sheet-1']?.cellData?.[1]?.[1]?.f).toBe('=A2*2');
  });

  it('preserves Excel dates as numeric serials with their number format', async () => {
    const worksheet = XLSX.utils.aoa_to_sheet([[new Date('2026-08-03T00:00:00.000Z')]]);
    worksheet.A1.z = 'yyyy-mm-dd';
    const source = XLSX.write(
      { SheetNames: ['Dates'], Sheets: { Dates: worksheet } },
      { type: 'array', bookType: 'xlsx', cellDates: true },
    );

    const decoded = await decodeXlsx(source);
    const decodedCell = decoded.snapshot.sheets['sheet-1']?.cellData?.[0]?.[0];
    expect(decodedCell?.t).toBe(CellValueType.NUMBER);
    expect(decodedCell?.v).toBeTypeOf('number');
    expect(decodedCell?.s).toMatchObject({ n: { pattern: 'yyyy-mm-dd' } });

    const encoded = await encodeXlsx(decoded.snapshot);
    const roundTripped = XLSX.read(encoded, { type: 'array', cellDates: false, cellNF: true });
    expect(roundTripped.Sheets.Dates?.A1).toMatchObject({
      t: 'n',
      z: 'yyyy-mm-dd',
    });
  });

  it('exports Univer basic styles through ExcelJS', async () => {
    const bytes = await encodeXlsx(createSnapshot());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    const cell = workbook.getWorksheet('Summary')?.getCell('A1');

    expect(cell?.value).toBe('001234567890123456789');
    expect(cell?.font.name).toBe('Arial');
    expect(cell?.font.size).toBe(18);
    expect(cell?.font.bold).toBe(true);
    expect(cell?.font.color?.argb).toBe('FF112233');
    expect(cell?.fill).toMatchObject({
      type: 'pattern',
      fgColor: { argb: 'FFFFCC00' },
    });
    expect(cell?.border.bottom?.style).toBe('double');
  });

  it('marks chart packages as copy-only while keeping workbook data editable', async () => {
    const base = XLSX.write(
      {
        SheetNames: ['Summary'],
        Sheets: { Summary: XLSX.utils.aoa_to_sheet([['value'], [42]]) },
      },
      { type: 'array', bookType: 'xlsx' },
    );
    const archive = unzipSync(new Uint8Array(base));
    const complexBytes = zipSync({
      ...archive,
      'xl/charts/chart1.xml': strToU8('<chartSpace/>'),
      'xl/drawings/drawing1.xml': strToU8('<wsDr/>'),
    });

    const decoded = await decodeXlsx(
      complexBytes.buffer.slice(
        complexBytes.byteOffset,
        complexBytes.byteOffset + complexBytes.byteLength,
      ),
    );

    expect(decoded.saveMode).toBe('copy-only');
    expect(decoded.lossyReasons).toContain('Charts or images');
    expect(decoded.snapshot.sheets['sheet-1']?.cellData?.[1]?.[0]?.v).toBe(42);
  });

  it('imports legacy XLS workbooks as copy-only', async () => {
    const bytes = XLSX.write(
      {
        SheetNames: ['Legacy'],
        Sheets: { Legacy: XLSX.utils.aoa_to_sheet([['value'], [42]]) },
      },
      { type: 'array', bookType: 'xls' },
    );

    const decoded = await decodeXlsx(bytes);

    expect(decoded.saveMode).toBe('copy-only');
    expect(decoded.lossyReasons).toContain('Legacy XLS format');
    expect(decoded.snapshot.sheets['sheet-1']?.name).toBe('Legacy');
    expect(decoded.snapshot.sheets['sheet-1']?.cellData?.[1]?.[0]?.v).toBe(42);
  });

  it('treats XLSM files as copy-only even when no macro part is present', async () => {
    const bytes = XLSX.write(
      {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: XLSX.utils.aoa_to_sheet([['value']]) },
      },
      { type: 'array', bookType: 'xlsx' },
    );

    const decoded = await decodeXlsx(bytes, '.xlsm');

    expect(decoded.saveMode).toBe('copy-only');
    expect(decoded.lossyReasons).toContain('Macros');
  });

  it('rejects invalid packages so the UI can fall back to readonly preview', async () => {
    const invalid = strToU8('not an xlsx');
    await expect(
      decodeXlsx(invalid.buffer.slice(invalid.byteOffset, invalid.byteOffset + invalid.byteLength)),
    ).rejects.toBeInstanceOf(UnsupportedXlsxError);
  });
});