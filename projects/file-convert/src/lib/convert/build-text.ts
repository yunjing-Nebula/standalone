import type { DocBlock, DocModel, SheetTable } from './types';

function esc(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

/* ---------------- TXT ---------------- */

export function buildTxt(model: DocModel): Buffer {
  const text =
    model.blocks.length > 0
      ? model.blocks
          .map((b) => (b.kind === 'table' ? tableToText(b.table) : b.kind === 'heading' ? b.text : b.text))
          .join('\n\n')
      : model.text;
  return Buffer.from(`\ufeff${text.trim()}\n`, 'utf-8');
}

function tableToText(table: SheetTable): string {
  return table.rows.map((r) => r.filter(Boolean).join('\t')).join('\n');
}

/* ---------------- CSV ---------------- */

export function buildCsv(model: DocModel): Buffer {
  const table = model.tables[0];
  if (!table || table.rows.length === 0) return Buffer.from('', 'utf-8');
  const csv = table.rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  return Buffer.from(`\ufeff${csv}\r\n`, 'utf-8');
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/* ---------------- JSON ---------------- */

export function buildJson(model: DocModel): Buffer {
  const payload =
    model.tables.length > 1
      ? Object.fromEntries(model.tables.map((t) => [t.name, tableToRecords(t)]))
      : model.tables.length === 1
        ? tableToRecords(model.tables[0])
        : model.text
          ? { text: model.text }
          : {};
  return Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
}

function tableToRecords(table: SheetTable): Array<Record<string, string>> | string[][] {
  const [head, ...rest] = table.rows;
  const looksHeader =
    head &&
    head.length > 0 &&
    head.every((h) => h.trim().length > 0) &&
    new Set(head.map((h) => h.trim())).size === head.length;
  if (!looksHeader) return table.rows;
  return rest.map((row) => {
    const rec: Record<string, string> = {};
    head.forEach((h, i) => {
      rec[h.trim()] = esc(row[i]);
    });
    return rec;
  });
}

/* ---------------- HTML ---------------- */

export function buildHtml(model: DocModel, title = '转换结果'): Buffer {
  const body = blocksToHtml(model.blocks, model);
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body{font-family:"PingFang SC","Microsoft YaHei",Arial,sans-serif;max-width:960px;margin:40px auto;padding:0 24px;color:#1f2328;line-height:1.7}
h1,h2,h3{line-height:1.3}
table{border-collapse:collapse;width:100%;margin:16px 0;font-size:14px}
th,td{border:1px solid #d0d7de;padding:8px 12px;text-align:left;vertical-align:top}
th{background:#f6f8fa}
pre{white-space:pre-wrap}
</style>
</head>
<body>
${body}
</body>
</html>`;
  return Buffer.from(html, 'utf-8');
}

function blocksToHtml(blocks: DocBlock[], model: DocModel): string {
  if (blocks.length === 0) {
    return model.text
      .split(/\n{2,}/)
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('\n');
  }
  return blocks
    .map((block) => {
      if (block.kind === 'heading') return `<h${block.level}>${escapeHtml(block.text)}</h${block.level}>`;
      if (block.kind === 'table') return tableToHtml(block.table);
      return `<p>${escapeHtml(block.text).replace(/\n/g, '<br>')}</p>`;
    })
    .join('\n');
}

function tableToHtml(table: SheetTable): string {
  if (table.rows.length === 0) return '';
  const [head, ...rest] = table.rows;
  const th = head.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
  const trs = rest
    .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('');
  return `<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------------- Markdown ---------------- */

export function buildMarkdown(model: DocModel): Buffer {
  const parts: string[] = [];
  if (model.blocks.length === 0) {
    parts.push(model.text.trim());
  }
  for (const block of model.blocks) {
    if (block.kind === 'heading') {
      parts.push(`${'#'.repeat(block.level)} ${block.text}`);
    } else if (block.kind === 'paragraph') {
      parts.push(block.text);
    } else {
      parts.push(tableToMarkdown(block.table));
    }
  }
  return Buffer.from(`${parts.filter(Boolean).join('\n\n')}\n`, 'utf-8');
}

function tableToMarkdown(table: SheetTable): string {
  if (table.rows.length === 0) return '';
  const [head, ...rest] = table.rows;
  const width = Math.max(head.length, ...rest.map((r) => r.length));
  const pad = (cells: string[]) => {
    const row = Array.from({ length: width }, (_, i) => mdCell(cells[i] ?? ''));
    return `| ${row.join(' | ')} |`;
  };
  const header = pad(head);
  const sep = `| ${Array.from({ length: width }, () => '---').join(' | ')} |`;
  return [header, sep, ...rest.map(pad)].join('\n');
}

function mdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
}

/* ---------------- SQL ---------------- */

export function buildSql(model: DocModel, tableName = 'data'): Buffer {
  const table = model.tables[0];
  if (!table || table.rows.length === 0) {
    // 无表格数据时，直接输出原文（作为 SQL 脚本）
    return Buffer.from(`${model.text.trim()}\n`, 'utf-8');
  }

  const [head, ...rest] = table.rows;
  if (!head || head.length === 0) {
    return Buffer.from(`${model.text.trim()}\n`, 'utf-8');
  }

  // 生成列名（清理非法字符）
  const columns = head.map((h, i) => sanitizeColumnName(h.trim() || `col${i + 1}`));

  const lines: string[] = [];
  lines.push(`-- Generated by ForgeConvert`);
  lines.push(`-- Table: ${tableName}`);
  lines.push(`-- Rows: ${rest.length}`);
  lines.push('');
  lines.push(`CREATE TABLE IF NOT EXISTS "${tableName}" (`);
  lines.push(columns.map((c) => `  "${c}" TEXT`).join(',\n'));
  lines.push(');');
  lines.push('');

  // 生成 INSERT 语句
  for (const row of rest) {
    const values = columns.map((_, i) => sqlValue(row[i] ?? ''));
    lines.push(`INSERT INTO "${tableName}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${values.join(', ')});`);
  }

  return Buffer.from(`${lines.join('\n')}\n`, 'utf-8');
}

function sanitizeColumnName(name: string): string {
  // 移除非法字符，保留字母数字下划线中文
  let cleaned = name.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '_');
  // 确保不以数字开头
  if (/^[0-9]/.test(cleaned)) cleaned = `_${cleaned}`;
  // 确保非空
  if (!cleaned) cleaned = 'column';
  return cleaned;
}

function sqlValue(value: string): string {
  if (value === '' || value === null || value === undefined) return 'NULL';
  // 转义单引号
  const escaped = value.replace(/'/g, "''");
  return `'${escaped}'`;
}
