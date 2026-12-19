import { FORMATS } from './formats';
import type { FormatId } from './types';

const EXT_MAP: Record<string, FormatId> = {
  pdf: 'pdf',
  docx: 'docx',
  doc: 'docx',
  xlsx: 'xlsx',
  xls: 'xlsx',
  csv: 'csv',
  tsv: 'csv',
  json: 'json',
  txt: 'txt',
  text: 'txt',
  log: 'txt',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  md: 'md',
  markdown: 'md',
  sql: 'sql',
};

function extOf(name: string): FormatId | null {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return null;
  return EXT_MAP[name.slice(dot + 1).toLowerCase()] ?? null;
}

function startsWithBytes(buf: Uint8Array, bytes: number[]): boolean {
  if (buf.length < bytes.length) return false;
  return bytes.every((b, i) => buf[i] === b);
}

function sniffZip(buf: Uint8Array): FormatId | null {
  const slice = buf.subarray(0, Math.min(buf.length, 512 * 1024));
  let text = '';
  for (let i = 0; i < slice.length; i += 0x4000) {
    text += String.fromCharCode(...slice.subarray(i, i + 0x4000));
  }
  if (/word\/(document|header|footer)/.test(text) || /wordprocessingml/.test(text)) return 'docx';
  if (/xl\/(workbook|worksheets)/.test(text) || /spreadsheetml/.test(text)) return 'xlsx';
  return null;
}

/** 前端轻量识别：仅读文件头部，即时反馈；最终以服务端识别为准 */
export async function detectClient(file: File): Promise<{ format: FormatId | null; legacy: boolean }> {
  const head = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  if (startsWithBytes(head, [0x25, 0x50, 0x44, 0x46])) return { format: 'pdf', legacy: false };
  if (startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04]) || startsWithBytes(head, [0x50, 0x4b, 0x05, 0x06])) {
    return { format: sniffZip(head), legacy: false };
  }
  if (startsWithBytes(head, [0xd0, 0xcf, 0x11, 0xe0])) {
    const ext = extOf(file.name);
    return { format: ext === 'xlsx' ? 'xlsx' : 'docx', legacy: true };
  }
  // 文本类：扩展名为主，内容特征辅助
  const byExt = extOf(file.name);
  if (byExt && byExt !== 'docx' && byExt !== 'xlsx' && byExt !== 'pdf') {
    return { format: byExt, legacy: false };
  }
  try {
    const textHead = new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, 4096));
    const t = textHead.trimStart();
    if (t.startsWith('{') || t.startsWith('[')) return { format: 'json', legacy: false };
    if (/^<!doctype html|^<html[\s>]/i.test(t)) return { format: 'html', legacy: false };
  } catch {
    /* 非 utf-8 文本，退回扩展名 */
  }
  return { format: byExt, legacy: false };
}

export const MAX_FILE_SIZE = 30 * 1024 * 1024;
export { FORMATS };
