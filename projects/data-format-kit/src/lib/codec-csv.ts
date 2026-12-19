import type { ConvertError } from './types';

/* ============================ JSON → CSV ============================ */

type CellMap = Map<string, string>;

function scalarToText(value: string | number | boolean): string {
  if (typeof value === 'string') return value;
  return String(value);
}

/** 把任意值展开为若干「路径 -> 标量」单元；对象数组触发多行复制 */
function expandValue(value: unknown, path: string): CellMap[] {
  if (value === null || value === undefined) {
    return [new Map([[path, '']])];
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return [new Map([[path, '']])];
    }
    if (value.every(item => item === null || typeof item !== 'object')) {
      const text = value
        .map(item => (item === null || item === undefined ? '' : scalarToText(item as string | number | boolean)))
        .join('; ');
      return [new Map([[path, text]])];
    }
    // 数组中含对象：逐条展开为多行（路径继续向下钻取）
    return value.flatMap(item => expandValue(item, path));
  }
  if (typeof value === 'object') {
    return expandObject(value as Record<string, unknown>, path);
  }
  return [new Map([[path, scalarToText(value as string | number | boolean)]] as const)];
}

function expandObject(obj: Record<string, unknown>, prefix: string): CellMap[] {
  let rows: CellMap[] = [new Map()];
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const branches = expandValue(obj[key], path);
    const next: CellMap[] = [];
    for (const row of rows) {
      for (const branch of branches) {
        const merged: CellMap = new Map(row);
        for (const [cellPath, cellValue] of branch) {
          merged.set(cellPath, cellValue);
        }
        next.push(merged);
      }
    }
    rows = next;
  }
  return rows;
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function stringifyCsv(data: unknown): string {
  const records: unknown[] = Array.isArray(data)
    ? data
    : [data];

  const expandedRows: CellMap[] = records.flatMap(record => {
    if (record !== null && typeof record === 'object') {
      return expandObject(record as Record<string, unknown>, '');
    }
    return new Map([['value', record === null || record === undefined ? '' : String(record)]]) as CellMap;
  });

  if (expandedRows.length === 0) {
    return '';
  }

  // 列顺序：按首次出现顺序收集
  const columns: string[] = [];
  for (const row of expandedRows) {
    for (const key of row.keys()) {
      if (!columns.includes(key)) columns.push(key);
    }
  }

  const lines: string[] = [columns.map(escapeCsvField).join(',')];
  for (const row of expandedRows) {
    lines.push(columns.map(col => escapeCsvField(row.get(col) ?? '')).join(','));
  }
  return lines.join('\r\n');
}

/* ============================ CSV → JSON ============================ */

type ParserState = 'start' | 'unquoted' | 'quoted' | 'quote_seen';

export interface ParsedCsv {
  rows: string[][];
}

function parseCsvRaw(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let state: ParserState = 'start';

  // 行列均为 1-based；line/col 指向当前正在读取的字符
  let line = 1;
  let col = 1;
  let fieldStartLine = 1;
  let fieldStartCol = 1;

  const pushField = (): void => {
    row.push(field);
    field = '';
  };
  const pushRow = (): void => {
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\n') {
      if (state === 'quoted') {
        field += ch;
        line += 1;
        col = 1;
        continue;
      }
      if (state === 'unquoted' && field.length > 0 && field.charCodeAt(field.length - 1) === 13) {
        // 裸 \r 已进 field 的容错（正常路径 \r\n 在下面统一处理，不会走到这）
      }
      pushField();
      pushRow();
      state = 'start';
      line += 1;
      col = 1;
      continue;
    }
    if (ch === '\r') {
      if (state === 'quoted') {
        field += ch;
        if (text[i + 1] === '\n') {
          field += '\n';
          i += 1;
        }
        line += 1;
        col = 1;
        continue;
      }
      pushField();
      pushRow();
      state = 'start';
      if (text[i + 1] === '\n') {
        i += 1;
      }
      line += 1;
      col = 1;
      continue;
    }

    switch (state) {
      case 'start':
        fieldStartLine = line;
        fieldStartCol = col;
        if (ch === '"') {
          state = 'quoted';
        } else if (ch === ',') {
          pushField();
          // 仍保持 start，开始下一字段
        } else {
          state = 'unquoted';
          field += ch;
        }
        break;
      case 'unquoted':
        if (ch === ',') {
          pushField();
          state = 'start';
        } else if (ch === '"') {
          throw {
            message: '未加引号的字段中出现了意外的双引号（如需包含引号，请用双引号包裹整个字段）',
            line,
            column: col,
          } satisfies ConvertError;
        } else {
          field += ch;
        }
        break;
      case 'quoted':
        if (ch === '"') {
          state = 'quote_seen';
        } else {
          field += ch;
        }
        break;
      case 'quote_seen':
        if (ch === '"') {
          field += '"';
          state = 'quoted';
        } else if (ch === ',') {
          pushField();
          state = 'start';
        } else if (ch === ' ' || ch === '\t') {
          // 容忍闭合引号后的空白
        } else {
          throw {
            message: `引号闭合后出现了意外字符 '${ch}'`,
            line,
            column: col,
          } satisfies ConvertError;
        }
        break;
    }
    col += 1;
  }

  // 文件结束收尾
  if (state === 'quoted') {
    throw {
      message: '字符串字段的引号未闭合（缺少结束的双引号）',
      line: fieldStartLine,
      column: fieldStartCol,
    } satisfies ConvertError;
  }
  if (state === 'quote_seen' || state === 'unquoted' || field.length > 0) {
    pushField();
    pushRow();
  } else if (row.length > 0) {
    // 文件以逗号结尾：保留最后一个空字段
    pushRow();
  }

  // 过滤完全空白的行（零字段，或单字段且为空）
  return rows.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''));
}

/** 尝试把字符串还原为 JSON 标量（数字 / true / false / null），失败则保留字符串 */
function coerceScalar(value: string): unknown {
  if (value === '') return '';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)) {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return value;
}

export function parseCsv(text: string): Record<string, unknown>[] {
  const rows = parseCsvRaw(text);
  if (rows.length === 0) return [];

  const header = rows[0].map((h, i) => (h === '' ? `column${i + 1}` : h));
  // 重复表头去重
  const seen = new Set<string>();
  header.forEach((h, i) => {
    let name = h;
    let n = 2;
    while (seen.has(name)) {
      name = `${h}_${n}`;
      n += 1;
    }
    seen.add(name);
    header[i] = name;
  });

  return rows.slice(1).map(r => {
    const obj: Record<string, unknown> = {};
    header.forEach((key, i) => {
      obj[key] = coerceScalar(r[i] ?? '');
    });
    return obj;
  });
}
