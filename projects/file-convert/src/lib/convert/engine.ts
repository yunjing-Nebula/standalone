import { marked } from 'marked';
import { buildCsv, buildHtml, buildJson, buildMarkdown, buildSql, buildTxt } from './build-text';
import { buildDocx, buildDocxFromHtml } from './build-docx';
import { buildPdf } from './build-pdf';
import { buildXlsx } from './build-xlsx';
import { decodeText, detectFormat } from './detect';
import { extractDocx } from './extract-docx';
import { extractPdf } from './extract-pdf';
import { extractWorkbook } from './extract-xlsx';
import {
  extractCsv,
  extractHtml,
  extractJson,
  extractMarkdown,
  extractSql,
  extractTxt,
} from './extract-text';
import { FORMATS, replaceExt } from './formats';
import { libreConvert, upgradeLegacy } from './libreoffice';
import type { ConvertResult, DocModel, FormatId, ProgressFn } from './types';
import { ConvertError } from './types';

export interface EngineInput {
  buffer: Buffer;
  originalName: string;
  target: FormatId;
  onProgress?: ProgressFn;
}

async function normalizeSource(
  buffer: Buffer,
  originalName: string,
): Promise<{ buffer: Buffer; format: FormatId; encoding: string; name: string }> {
  const detected = detectFormat(buffer, originalName);

  if (detected.legacy === 'doc') {
    const upgraded = await upgradeLegacy(buffer, 'doc').catch((err: Error) => {
      throw new ConvertError(`旧版 .doc 读取失败（LibreOffice）：${err.message}`, 422);
    });
    return { buffer: upgraded, format: 'docx', encoding: 'utf-8', name: replaceExt(originalName, 'docx') };
  }
  if (detected.legacy === 'xls') {
    const upgraded = await upgradeLegacy(buffer, 'xls').catch((err: Error) => {
      throw new ConvertError(`旧版 .xls 读取失败（LibreOffice）：${err.message}`, 422);
    });
    return { buffer: upgraded, format: 'xlsx', encoding: 'utf-8', name: replaceExt(originalName, 'xlsx') };
  }
  if (!detected.format) {
    throw new ConvertError(
      '无法识别文件类型，请确认上传的是 PDF / Word / Excel / CSV / JSON / TXT / HTML / Markdown / SQL 文件',
      415,
    );
  }
  return { buffer, format: detected.format, encoding: detected.encoding, name: originalName };
}

async function parseModel(
  format: FormatId,
  buffer: Buffer,
  encoding: string,
  onProgress: ProgressFn,
): Promise<DocModel> {
  onProgress(18, 'parsing', '正在解析源文件');
  switch (format) {
    case 'pdf': {
      onProgress(28, 'parsing', '正在提取 PDF 文本与表格');
      return extractPdf(buffer);
    }
    case 'docx': {
      onProgress(28, 'parsing', '正在读取 Word 文档');
      return extractDocx(buffer);
    }
    case 'xlsx': {
      onProgress(28, 'parsing', '正在读取工作表');
      return extractWorkbook(buffer);
    }
    case 'csv':
      return extractCsv(buffer, encoding);
    case 'json':
      return extractJson(buffer, encoding);
    case 'txt':
      return extractTxt(buffer, encoding);
    case 'html':
      return extractHtml(buffer, encoding);
    case 'md':
      return extractMarkdown(buffer, encoding);
    case 'sql':
      return extractSql(buffer, encoding);
    default:
      throw new ConvertError(`暂不支持读取该格式：${satisfiesNever(format)}`, 415);
  }
}

function satisfiesNever(value: never): string {
  return String(value);
}

async function buildOutput(
  target: FormatId,
  model: DocModel,
  source: FormatId,
  sourceBuffer: Buffer,
  encoding: string,
  onProgress: ProgressFn,
  title: string,
): Promise<{ buffer: Buffer; engine: string }> {
  onProgress(62, 'converting', `正在生成 ${FORMATS[target].label}`);

  if (target === 'pdf') {
    if (source === 'docx' || source === 'xlsx') {
      onProgress(70, 'converting', 'LibreOffice 排版导出 PDF');
      try {
        const out = await libreConvert(sourceBuffer, `source.${FORMATS[source].ext}`, 'pdf', 'pdf');
        return { buffer: out, engine: 'libreoffice' };
      } catch (err) {
        console.warn('[convert] libreoffice fallback:', (err as Error).message);
        onProgress(70, 'converting', 'LibreOffice 不可用，使用内置排版');
      }
    }
    const out = await buildPdf(model);
    return { buffer: out, engine: 'pdfkit' };
  }

  if (target === 'docx') {
    if (source === 'html' || source === 'md') {
      const rawHtml =
        source === 'html'
          ? decodeText(sourceBuffer, encoding)
          : String(await marked.parse(decodeText(sourceBuffer, encoding), { async: false, gfm: true }));
      onProgress(78, 'packaging', '正在封装 Word 文档');
      const out = await buildDocxFromHtml(rawHtml, title);
      return { buffer: out, engine: 'html-to-docx' };
    }
    onProgress(78, 'packaging', '正在封装 Word 文档');
    const out = await buildDocx(model);
    return { buffer: out, engine: 'docx' };
  }

  switch (target) {
    case 'xlsx':
      return { buffer: buildXlsx(model), engine: 'sheetjs' };
    case 'csv':
      return { buffer: buildCsv(model), engine: 'sheetjs' };
    case 'json':
      return { buffer: buildJson(model), engine: 'forgeconvert' };
    case 'txt':
      return { buffer: buildTxt(model), engine: 'forgeconvert' };
    case 'html':
      return { buffer: buildHtml(model, title), engine: 'forgeconvert' };
    case 'md':
      return { buffer: buildMarkdown(model), engine: 'forgeconvert' };
    case 'sql':
      return { buffer: buildSql(model, deriveTableName(title)), engine: 'forgeconvert' };
    default:
      throw new ConvertError(`暂不支持输出该格式：${String(target)}`, 415);
  }
}

export async function runConvert(input: EngineInput): Promise<ConvertResult> {
  const onProgress = input.onProgress ?? (() => undefined);
  onProgress(6, 'uploading', '文件已接收');

  const normalized = await normalizeSource(input.buffer, input.originalName);
  if (normalized.format === input.target) {
    throw new ConvertError('源格式与目标格式相同，无需转换');
  }

  const model = await parseModel(normalized.format, normalized.buffer, normalized.encoding, onProgress);
  const built = await buildOutput(
    input.target,
    model,
    normalized.format,
    normalized.buffer,
    normalized.encoding,
    onProgress,
    input.originalName,
  );

  onProgress(94, 'packaging', '正在校验输出');
  if (!built.buffer || built.buffer.length === 0) {
    throw new ConvertError('转换结果为空，请检查源文件内容', 422);
  }

  const filename = replaceExt(normalized.name, FORMATS[input.target].ext);
  onProgress(100, 'done', '转换完成');

  return {
    buffer: built.buffer,
    filename,
    mime: FORMATS[input.target].mime,
    meta: model.meta ?? {},
    engine: built.engine,
    sourceFormat: normalized.format,
  };
}

/** 从文件名派生 SQL 表名（去除扩展名和非法字符） */
function deriveTableName(filename: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  // 清理非法字符，保留字母数字下划线中文
  let cleaned = base.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '_');
  // 确保不以数字开头
  if (/^[0-9]/.test(cleaned)) cleaned = `t_${cleaned}`;
  // 确保非空
  if (!cleaned) cleaned = 'data';
  return cleaned;
}
