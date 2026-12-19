import * as XLSX from 'xlsx';
import type { DocModel, SheetTable } from './types';

const MAX_SHEET_NAME = 31;

function safeSheetName(name: string, used: Set<string>): string {
  let base = (name || 'Sheet').replace(/[\\/?*[\]:]/g, '_').slice(0, MAX_SHEET_NAME) || 'Sheet';
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    const suffix = `_${n}`;
    candidate = base.slice(0, MAX_SHEET_NAME - suffix.length) + suffix;
    n += 1;
  }
  used.add(candidate);
  return candidate;
}

/** 依据列内容估算列宽（字符数） */
function colWidths(table: SheetTable): number[] {
  const width = table.rows[0]?.length ?? 0;
  const widths = Array.from({ length: width }, () => 8);
  for (const row of table.rows.slice(0, 200)) {
    row.forEach((cell, i) => {
      const len = [...cell].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
      widths[i] = Math.max(widths[i], Math.min(60, len + 2));
    });
  }
  return widths;
}

export function buildXlsx(model: DocModel): Buffer {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();

  if (model.tables.length === 0) {
    const rows = model.text
      .split('\n')
      .map((line) => [line])
      .filter((r) => r[0].trim());
    const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['']]);
    ws['!cols'] = [{ wch: 100 }];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName('文本', used));
  } else {
    for (const table of model.tables) {
      const ws = XLSX.utils.aoa_to_sheet(table.rows.length ? table.rows : [['']]);
      ws['!cols'] = colWidths(table).map((wch) => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName(table.name, used));
    }
  }

  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true });
  return Buffer.from(out);
}
