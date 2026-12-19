import { formatJson, minifyJson, parseJson, stringifyJson } from './codec-json';
import { parseXml, stringifyXml } from './codec-xml';
import { parseYaml, stringifyYaml } from './codec-yaml';
import { parseCsv, stringifyCsv } from './codec-csv';
import { parseToml, stringifyToml } from './codec-toml';
import { parseJson5, stringifyJson5 } from './codec-json5';
import { parseIni, stringifyIni } from './codec-ini';
import { parseProperties, stringifyProperties } from './codec-properties';
import { parseQuery, stringifyQuery } from './codec-query';
import type { ConvertResult, Format } from './types';

function parseAs(format: Format, text: string): unknown {
  switch (format) {
    case 'json':
      return parseJson(text);
    case 'yaml':
      return parseYaml(text);
    case 'xml':
      return parseXml(text);
    case 'csv':
      return parseCsv(text);
    case 'toml':
      return parseToml(text);
    case 'json5':
      return parseJson5(text);
    case 'ini':
      return parseIni(text);
    case 'properties':
      return parseProperties(text);
    case 'query':
      return parseQuery(text);
  }
}

function stringifyAs(format: Format, value: unknown): string {
  switch (format) {
    case 'json':
      return stringifyJson(value, 2);
    case 'yaml':
      return stringifyYaml(value);
    case 'xml':
      return stringifyXml(value);
    case 'csv':
      return stringifyCsv(value);
    case 'toml':
      return stringifyToml(value);
    case 'json5':
      return stringifyJson5(value);
    case 'ini':
      return stringifyIni(value);
    case 'properties':
      return stringifyProperties(value);
    case 'query':
      return stringifyQuery(value);
  }
}

export function convert(text: string, source: Format, target: Format): ConvertResult {
  if (text.trim() === '') {
    return { ok: false, error: { message: '输入内容为空，请先在左侧粘贴或输入数据' } };
  }
  try {
    if (source === target) {
      // 同格式：做一次规范化往返（重新排版）
      const value = parseAs(source, text);
      return { ok: true, output: stringifyAs(source, value) };
    }
    const value = parseAs(source, text);
    return { ok: true, output: stringifyAs(target, value) };
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'message' in err) {
      return { ok: false, error: err as ConvertResult['error'] };
    }
    return { ok: false, error: { message: String(err) } };
  }
}

export function beautifyJsonText(text: string): ConvertResult {
  try {
    return { ok: true, output: formatJson(text) };
  } catch (err) {
    return { ok: false, error: err as ConvertResult['error'] };
  }
}

export function compressJsonText(text: string): ConvertResult {
  try {
    return { ok: true, output: minifyJson(text) };
  } catch (err) {
    return { ok: false, error: err as ConvertResult['error'] };
  }
}
