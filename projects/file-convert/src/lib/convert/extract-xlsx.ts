import * as XLSX from 'xlsx';
import type { DocBlock, DocModel, SheetTable } from './types';

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function trimEmptyEdges(rows: string[][]): string[][] {
  let result = rows.map((r) => [...r]);
  while (result.length && result[result.length - 1].every((c) => !c.trim())) result.pop();
  let maxCols = 0;
  for (const row of result) maxCols = Math.max(maxCols, row.length);
  let lastCol = maxCols - 1;
  const colAllEmpty = (idx: number) => result.every((r) => !(r[idx] ?? '').trim());
  while (lastCol >= 0 && colAllEmpty(lastCol)) lastCol -= 1;
  if (lastCol < maxCols - 1) result = result.map((r) => r.slice(0, lastCol + 1));
  return result;
}

export function extractWorkbook(buffer: Buffer, inputType: 'buffer' | 'string' = 'buffer'): DocModel {
  const wb = XLSX.read(buffer, {
    type: inputType,
    cellDates: true,
    raw: false,
  });
  const tables: SheetTable[] = [];
  const blocks: DocBlock[] = [];
  const lines: string[] = [];

  wb.SheetNames.forEach((sheetName, idx) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });
    const rows = trimEmptyEdges(aoa.map((row) => (Array.isArray(row) ? row : [row]).map(cellToString)));
    if (rows.length === 0) return;
    const table = { name: sheetName || `Sheet${idx + 1}`, rows };
    tables.push(table);
    if (wb.SheetNames.length > 1) {
      blocks.push({ kind: 'heading', text: sheetName || `Sheet${idx + 1}`, level: 2 });
      lines.push(sheetName);
    }
    blocks.push({ kind: 'table', table });
    for (const row of rows) lines.push(row.join('\t'));
  });

  return {
    text: lines.join('\n'),
    tables,
    blocks,
    meta: { sheets: tables.length, rows: tables.reduce((s, t) => s + t.rows.length, 0) },
  };
}
