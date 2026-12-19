import iconv from 'iconv-lite';
import jschardet from 'jschardet';
import { FORMATS } from './formats';
import type { FormatId } from './types';

export interface DetectResult {
  format: FormatId | null;
  /** doc/xls 等旧版 Office 格式标记 */
  legacy: 'doc' | 'xls' | null;
  encoding: string;
  ext: string;
}

const HEAD_BOMS: Array<{ bom: number[]; encoding: string }> = [
  { bom: [0xef, 0xbb, 0xbf], encoding: 'utf-8' },
  { bom: [0xff, 0xfe], encoding: 'utf-16le' },
  { bom: [0xfe, 0xff], encoding: 'utf-16be' },
];

export function lowerExt(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

function extToFormat(ext: string): FormatId | null {
  for (const meta of Object.values(FORMATS)) {
    if (meta.ext === ext || meta.alias.includes(ext)) return meta.id;
  }
  return null;
}

function startsWithBytes(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, i) => buf[offset + i] === b);
}

/** 判断 ZIP 容器内部属于 docx 还是 xlsx（扫描前 512KB 内的关键路径） */
function sniffZipType(buf: Buffer): FormatId | null {
  const window = buf.subarray(0, Math.min(buf.length, 512 * 1024)).toString('latin1');
  if (/word\/(document|header\d*|footer\d*)\.xml/.test(window) || /word\/_rels/.test(window)) {
    return 'docx';
  }
  if (/xl\/(workbook|worksheets\/sheet)/.test(window) || /xl\/_rels/.test(window)) {
    return 'xlsx';
  }
  if (/wordprocessingml/.test(window)) return 'docx';
  if (/spreadsheetml/.test(window)) return 'xlsx';
  return null;
}

function looksLikeHtml(text: string): boolean {
  const head = text.slice(0, 2048).toLowerCase();
  return (
    /<!doctype html|<!html|<html[\s>]/.test(head) ||
    /<(head|body|table|p|div|h[1-6]|br)[\s>/]/i.test(head)
  );
}

/** 粗略判断文本是否为 Markdown：存在典型标记且不像 HTML */
function looksLikeMarkdown(text: string): boolean {
  const head = text.slice(0, 4096);
  if (looksLikeHtml(head)) return false;
  const patterns = [
    /(^|\n)#{1,6}\s+\S/, // 标题
    /(^|\n)\s*[-*+]\s+\S/, // 无序列表
    /(^|\n)\s*\d+\.\s+\S/, // 有序列表
    /`{3}/, // 代码块
    /\[[^\]]+\]\([^)]+\)/, // 链接
    /(^|\n)\s*\|?[\s:?-]+\|[\s:?-|]+\|?\s*($|\n)/, // 表格分隔行
    /(^|\n)>\s+\S/, // 引用
    /\*\*[^*]+\*\*/, // 粗体
  ];
  let hits = 0;
  for (const re of patterns) if (re.test(head)) hits += 1;
  return hits >= 2;
}

function looksLikeJson(text: string): boolean {
  const t = text.trim();
  if (!t || (t[0] !== '{' && t[0] !== '[')) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}

function looksLikeCsv(text: string, ext: string): boolean {
  if (ext === 'tsv') return true;
  const sample = text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 10);
  if (sample.length < 2) return false;
  const commaCounts = sample.map((l) => (l.match(/,/g) || []).length);
  const tabCounts = sample.map((l) => (l.match(/\t/g) || []).length);
  const consistent = (arr: number[]) => arr.every((c) => c > 0 && c === arr[0]);
  return consistent(commaCounts) || consistent(tabCounts);
}

function isControlHeavy(text: string): boolean {
  const stripped = text.replace(/\s/g, '');
  if (stripped.length === 0) return false;
  let ctrl = 0;
  for (const ch of stripped) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ctrl += 1;
  }
  return ctrl / stripped.length >= 0.03;
}

export function detectFormat(buffer: Buffer, filename: string): DetectResult {
  const ext = lowerExt(filename);
  const result: DetectResult = { format: null, legacy: null, encoding: 'utf-8', ext };

  if (buffer.length === 0) return result;

  // PDF
  if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46])) {
    result.format = 'pdf';
    return result;
  }

  // ZIP 容器：docx / xlsx
  if (
    startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06])
  ) {
    result.format = sniffZipType(buffer);
    return result;
  }

  // OLE2 复合文档：旧版 .doc / .xls，交给 LibreOffice 预处理
  if (startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
    if (ext === 'xlsx' || ext === 'xls') result.legacy = 'xls';
    else result.legacy = 'doc';
    return result;
  }

  // 文本类：BOM
  for (const { bom, encoding } of HEAD_BOMS) {
    if (startsWithBytes(buffer, bom)) {
      result.encoding = encoding;
      result.format = classifyText(buffer, encoding, ext);
      return result;
    }
  }

  // UTF-8 严格解码探测：可解码且几乎不含乱码控制字符即视为文本
  if (isValidUtf8(buffer)) {
    const utf8 = buffer.toString('utf-8');
    if (!isControlHeavy(utf8)) {
      result.format = classifyText(buffer, 'utf-8', ext);
      return result;
    }
  }

  // GBK 等本地编码兜底
  const guess = jschardet.detect(buffer.subarray(0, 64 * 1024).toString('binary'));
  if (guess && guess.confidence > 0.5 && iconv.encodingExists(guess.encoding)) {
    const decoded = iconv.decode(buffer, guess.encoding);
    if (!isControlHeavy(decoded)) {
      result.encoding = guess.encoding;
      result.format = classifyText(buffer, result.encoding, ext);
      return result;
    }
  }

  return result;
}

function isValidUtf8(buf: Buffer): boolean {
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoder.decode(buf);
    return true;
  } catch {
    return false;
  }
}

function classifyText(buffer: Buffer, encoding: string, ext: string): FormatId | null {
  const text = decodeText(buffer, encoding);
  if (looksLikeJson(text)) return 'json';
  if (looksLikeHtml(text)) return 'html';
  if (looksLikeCsv(text, ext)) return 'csv';
  if (looksLikeMarkdown(text)) return 'md';
  // 扩展名在可信时作为软提示
  const byExt = extToFormat(ext);
  if (byExt && byExt !== 'pdf' && byExt !== 'docx' && byExt !== 'xlsx') return byExt;
  if (text.trim().length > 0) return 'txt';
  return null;
}

export function decodeText(buffer: Buffer, encoding: string): string {
  if (!encoding || /^utf-?8$/i.test(encoding)) {
    return stripBom(buffer.toString('utf-8'));
  }
  try {
    return stripBom(iconv.decode(buffer, encoding));
  } catch {
    return stripBom(buffer.toString('utf-8'));
  }
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}
