import { parse, HTMLElement, TextNode } from 'node-html-parser';
import type { DocBlock, DocModel, SheetTable } from './types';

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const BLOCK_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'blockquote', 'pre',
  'div', 'section', 'article', 'header', 'footer', 'main', 'aside',
  'table', 'tr', 'ul', 'ol', 'figure', 'figcaption', 'hr', 'br',
]);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'head', 'title', 'meta', 'link']);

function normalize(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function tableFromEl(tableEl: HTMLElement, namePrefix: string, index: number): SheetTable {
  const rows: string[][] = [];
  for (const tr of tableEl.querySelectorAll('tr')) {
    const cells = tr.querySelectorAll('td,th').map((cell) => normalize(cell.text));
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }
  return { name: `${namePrefix}${index}`, rows };
}

function hasBlockDescendant(el: HTMLElement): boolean {
  for (const child of el.childNodes) {
    if (child instanceof HTMLElement) {
      if (BLOCK_TAGS.has(child.tagName.toLowerCase()) || hasBlockDescendant(child)) return true;
    }
  }
  return false;
}

/** 从任意 HTML 提取有序内容块、表格与纯文本 */
export function htmlToModel(
  html: string,
  opts: { tableNamePrefix?: string } = {},
): DocModel {
  const root = parse(wrapFragment(html));
  const prefix = opts.tableNamePrefix ?? 'table_';
  const blocks: DocBlock[] = [];
  const tables: SheetTable[] = [];
  const textLines: string[] = [];
  let tableIndex = 0;

  const walk = (el: HTMLElement): void => {
    const tag = el.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag)) return;

    if (tag === 'table') {
      tableIndex += 1;
      const table = tableFromEl(el, prefix, tableIndex);
      if (table.rows.length > 0) {
        tables.push(table);
        blocks.push({ kind: 'table', table });
        for (const row of table.rows) textLines.push(row.join('\t'));
      }
      return;
    }
    if (tag === 'br') return;
    if (HEADING_TAGS.has(tag)) {
      const text = normalize(el.text);
      if (text) {
        const level = (Math.min(3, Number(tag[1])) || 3) as 1 | 2 | 3;
        blocks.push({ kind: 'heading', text, level });
        textLines.push(text);
      }
      return;
    }
    if (tag === 'li' || tag === 'p' || tag === 'blockquote' || tag === 'pre' || tag === 'figcaption') {
      const text = normalize(tag === 'li' ? `• ${el.text}` : el.text);
      if (text) {
        blocks.push({ kind: 'paragraph', text });
        textLines.push(...text.split('\n'));
      }
      return;
    }
    if (['div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'figure'].includes(tag)) {
      if (!hasBlockDescendant(el)) {
        const text = normalize(el.text);
        if (text) {
          blocks.push({ kind: 'paragraph', text });
          textLines.push(...text.split('\n'));
        }
        return;
      }
    }
    for (const child of el.childNodes) {
      if (child instanceof HTMLElement) walk(child);
      else if (child instanceof TextNode) {
        // 顶层游离文本忽略（通常是空白）
      }
    }
  };

  for (const child of root.childNodes) {
    if (child instanceof HTMLElement) walk(child);
  }

  return {
    text: textLines.join('\n'),
    tables,
    blocks,
    meta: { tables: tables.length },
  };
}

function wrapFragment(html: string): string {
  if (/<html[\s>]/i.test(html)) return html;
  return `<!DOCTYPE html><html><body>${html}</body></html>`;
}

/** 纯文本提取（用于 html → txt） */
export function htmlToText(html: string): string {
  return htmlToModel(html).text;
}
