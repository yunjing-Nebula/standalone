import { marked } from 'marked';
import * as XLSX from 'xlsx';
import { decodeText } from './detect';
import { htmlToModel } from './html-utils';
import type { DocModel, SheetTable } from './types';

export function extractCsv(buffer: Buffer, encoding: string): DocModel {
  const text = decodeText(buffer, encoding);
  const wb = XLSX.read(text, { type: 'string', raw: false });
  const firstSheet = wb.SheetNames[0] ? wb.Sheets[wb.SheetNames[0]] : undefined;
  const aoa = firstSheet
    ? (XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
        header: 1,
        defval: '',
        blankrows: false,
        raw: false,
      }) as unknown[][])
    : [];
  const rows = aoa
    .map((row) => (Array.isArray(row) ? row : [row]).map((c) => (c === null || c === undefined ? '' : String(c))))
    .filter((r) => r.some((c) => c.trim()));
  const table: SheetTable = { name: 'CSV', rows };
  return {
    text: rows.map((r) => r.join('\t')).join('\n'),
    tables: rows.length ? [table] : [],
    blocks: rows.length ? [{ kind: 'table', table }] : [],
    meta: { rows: rows.length, columns: rows[0]?.length ?? 0 },
  };
}

function flatten(value: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === 'object') {
        Object.assign(out, flatten(v, key));
      } else {
        out[key] = v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v);
      }
    }
  } else {
    out[prefix || 'value'] = value === null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  }
  return out;
}

export function extractJson(buffer: Buffer, encoding: string): DocModel {
  const text = decodeText(buffer, encoding);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`JSON 解析失败：${(err as Error).message}`);
  }

  let rows: string[][];
  if (Array.isArray(data)) {
    if (data.length === 0) {
      rows = [];
    } else if (data.every((v) => v !== null && typeof v === 'object')) {
      const records = data.map((v) => flatten(v));
      const headers = Array.from(new Set(records.flatMap((r) => Object.keys(r))));
      rows = [headers, ...records.map((r) => headers.map((h) => r[h] ?? ''))];
    } else {
      rows = [['value'], ...data.map((v) => [v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v)])];
    }
  } else if (data !== null && typeof data === 'object') {
    const flat = flatten(data);
    rows = [['key', 'value'], ...Object.entries(flat)];
  } else {
    rows = [['value'], [data === null ? '' : String(data)]];
  }

  const table: SheetTable = { name: 'JSON', rows };
  return {
    text: rows.map((r) => r.join('\t')).join('\n'),
    tables: rows.length > 1 ? [table] : [],
    blocks: rows.length > 1 ? [{ kind: 'table', table }] : [{ kind: 'paragraph', text: text.trim() }],
    meta: { rows: Math.max(0, rows.length - 1) },
  };
}

export function extractTxt(buffer: Buffer, encoding: string): DocModel {
  const text = decodeText(buffer, encoding).replace(/\r\n/g, '\n').trim();
  return {
    text,
    tables: [],
    blocks: text ? [{ kind: 'paragraph', text }] : [],
    meta: { chars: text.length },
  };
}

/** SQL 作为源格式时当纯文本处理 */
export function extractSql(buffer: Buffer, encoding: string): DocModel {
  const text = decodeText(buffer, encoding).replace(/\r\n/g, '\n').trim();
  return {
    text,
    tables: [],
    blocks: text ? [{ kind: 'paragraph', text }] : [],
    meta: { chars: text.length },
  };
}

export function extractHtml(buffer: Buffer, encoding: string): DocModel {
  const html = decodeText(buffer, encoding);
  const model = htmlToModel(html, { tableNamePrefix: 'html_table_' });
  model.meta = { tables: model.tables.length, blocks: model.blocks.length };
  return model;
}

export async function extractMarkdown(buffer: Buffer, encoding: string): Promise<DocModel> {
  const md = decodeText(buffer, encoding);
  const html = await marked.parse(md, { async: false, gfm: true });
  const model = htmlToModel(String(html), { tableNamePrefix: 'md_table_' });
  // 无任何结构（标题/表格）时，退回纯文本，保留换行
  if (model.blocks.length === 0) {
    const text = md.trim();
    return { text, tables: [], blocks: text ? [{ kind: 'paragraph', text }] : [], meta: { chars: text.length } };
  }
  model.meta = { tables: model.tables.length, blocks: model.blocks.length };
  return model;
}
