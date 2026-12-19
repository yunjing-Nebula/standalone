export type FormatId =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'csv'
  | 'json'
  | 'txt'
  | 'html'
  | 'md'
  | 'sql';

/** 一张二维表（带表头可选，统一以字符串矩阵存储） */
export interface SheetTable {
  name: string;
  rows: string[][];
}

/** 文档内容块：按提取顺序记录段落与表格，保证重建时版面顺序 */
export type DocBlock =
  | { kind: 'heading'; text: string; level: 1 | 2 | 3 }
  | { kind: 'paragraph'; text: string }
  | { kind: 'table'; table: SheetTable };

/** 统一文档中间模型：纯文本 + 若干结构化表格 + 有序内容块 */
export interface DocModel {
  text: string;
  tables: SheetTable[];
  blocks: DocBlock[];
  meta?: Record<string, string | number>;
}

export type ProgressStage =
  | 'pending'
  | 'uploading'
  | 'parsing'
  | 'converting'
  | 'packaging'
  | 'done'
  | 'error';

export type ProgressFn = (
  percent: number,
  stage: ProgressStage,
  label?: string,
) => void | Promise<void>;

export interface ConvertMeta {
  [key: string]: string | number;
}

export interface ConvertResult {
  buffer: Buffer;
  filename: string;
  mime: string;
  meta: ConvertMeta;
  engine: string;
  sourceFormat: FormatId;
}

export class ConvertError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ConvertError';
    this.status = status;
  }
}
