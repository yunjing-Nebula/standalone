import type { FormatId } from './types';

export interface FormatMeta {
  id: FormatId;
  label: string;
  /** 界面三字母徽章 */
  badge: string;
  /** 规范扩展名（不带点） */
  ext: string;
  /** 其他可接受扩展名 */
  alias: string[];
  mime: string;
  desc: string;
}

export const FORMATS: Record<FormatId, FormatMeta> = {
  pdf: {
    id: 'pdf',
    label: 'PDF 文档',
    badge: 'PDF',
    ext: 'pdf',
    alias: [],
    mime: 'application/pdf',
    desc: '便携文档格式，适合定稿分发',
  },
  docx: {
    id: 'docx',
    label: 'Word 文档',
    badge: 'DOC',
    ext: 'docx',
    alias: ['doc'],
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    desc: 'Microsoft Word 文档，保留文字与表格',
  },
  xlsx: {
    id: 'xlsx',
    label: 'Excel 工作簿',
    badge: 'XLS',
    ext: 'xlsx',
    alias: ['xls'],
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    desc: 'Microsoft Excel 工作簿，每张表格一个工作表',
  },
  csv: {
    id: 'csv',
    label: 'CSV',
    badge: 'CSV',
    ext: 'csv',
    alias: ['tsv'],
    mime: 'text/csv',
    desc: '逗号分隔的表格纯文本',
  },
  json: {
    id: 'json',
    label: 'JSON',
    badge: 'JSN',
    ext: 'json',
    alias: [],
    mime: 'application/json',
    desc: '结构化数据，表格转为对象数组',
  },
  txt: {
    id: 'txt',
    label: '纯文本',
    badge: 'TXT',
    ext: 'txt',
    alias: ['text', 'log'],
    mime: 'text/plain',
    desc: '无格式纯文本',
  },
  html: {
    id: 'html',
    label: 'HTML 网页',
    badge: 'HMT',
    ext: 'html',
    alias: ['htm', 'xhtml'],
    mime: 'text/html',
    desc: '网页格式，表格与段落结构',
  },
  md: {
    id: 'md',
    label: 'Markdown',
    badge: 'MKD',
    ext: 'md',
    alias: ['markdown'],
    mime: 'text/markdown',
    desc: 'Markdown 文档，表格转为 MD 表格',
  },
  sql: {
    id: 'sql',
    label: 'SQL',
    badge: 'SQL',
    ext: 'sql',
    alias: ['ddl', 'dml'],
    mime: 'application/sql',
    desc: 'SQL 语句，表格数据可生成 INSERT 脚本',
  },
};

export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

const TABULAR: ReadonlySet<FormatId> = new Set(['xlsx', 'csv', 'json', 'sql']);
const ALL_FORMATS: ReadonlySet<FormatId> = new Set(FORMAT_IDS);

/** 格式转换推荐说明（用于目标下拉提示） */
const ROUTE_HINTS: Partial<Record<FormatId, Partial<Record<FormatId, string>>>> = {
  pdf: {
    docx: '提取文字与表格，重建为可编辑 Word',
    xlsx: '按坐标识别页面表格，导出工作表',
  },
  docx: {
    pdf: 'LibreOffice 高保真排版导出',
    xlsx: '提取文档中的表格到工作表',
  },
  xlsx: {
    pdf: '工作表排版为 PDF 表格',
    csv: '导出首个工作表为 CSV',
    json: '各工作表转为对象数组',
  },
  csv: {
    xlsx: '生成单工作表 Excel',
    pdf: '排版为 PDF 表格',
  },
  json: {
    xlsx: '对象数组生成工作表',
    csv: '首个数组导出为 CSV',
  },
};

export function routeHint(from: FormatId, to: FormatId): string | undefined {
  return ROUTE_HINTS[from]?.[to];
}

/**
 * 返回源格式支持的全部目标格式。
 * 当前 8 种格式互为目标（同格式除外）：表格/文档/网页走结构化重建，文本走文字提取。
 */
export function supportedTargets(source: FormatId): FormatId[] {
  return FORMAT_IDS.filter((id) => id !== source);
}

export function isSupportedPair(from: FormatId, to: FormatId): boolean {
  return from !== to && ALL_FORMATS.has(from) && ALL_FORMATS.has(to);
}

export function isTabular(id: FormatId): boolean {
  return TABULAR.has(id);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '--';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

export function replaceExt(filename: string, ext: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base}.${ext}`;
}
