import { coerceScalarLoose, flatten, unflatten, type FlatEntry } from './flatten';
import type { ConvertError } from './types';

interface PropsLine {
  text: string;
  line: number;
}

/** 逻辑行：以奇数个反斜杠结尾视为续行，合并为一个键值（保留起始物理行号） */
function logicalLines(text: string): PropsLine[] {
  const physical = text.split(/\r\n|\n|\r/).map((line, i) => ({ text: line, line: i + 1 }));
  const result: PropsLine[] = [];
  let current = '';
  let currentLine = 1;
  let continuing = false;

  physical.forEach(({ text: raw, line }, index) => {
    if (!continuing) currentLine = line;
    let content = raw;
    let trailingBackslashes = 0;
    for (let i = content.length - 1; i >= 0 && content[i] === '\\'; i -= 1) {
      trailingBackslashes += 1;
    }
    const joins = trailingBackslashes % 2 === 1;
    if (joins) {
      content = content.slice(0, content.length - 1);
    }
    current += (continuing ? '' : '') + content;
    continuing = joins;
    if (!joins) {
      result.push({ text: current, line: currentLine });
      current = '';
    } else if (index === physical.length - 1) {
      result.push({ text: current, line: currentLine });
    }
  });
  return result;
}

function isCommentLine(line: string): boolean {
  const trimmed = line.trimStart();
  return trimmed.startsWith('#') || trimmed.startsWith('!');
}

/** 解码 Java properties 转义序列 */
function decodeEscapes(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = input[i + 1];
    switch (next) {
      case 'n': out += '\n'; i += 1; break;
      case 't': out += '\t'; i += 1; break;
      case 'r': out += '\r'; i += 1; break;
      case 'f': out += '\f'; i += 1; break;
      case 'b': out += '\b'; i += 1; break;
      case '\\': out += '\\'; i += 1; break;
      case '"': out += '"'; i += 1; break;
      case "'": out += "'"; i += 1; break;
      case '=': out += '='; i += 1; break;
      case ':': out += ':'; i += 1; break;
      case ' ': out += ' '; i += 1; break;
      case 'u': {
        const hex = input.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 5;
        } else {
          out += next;
        }
        break;
      }
      default:
        out += next ?? '';
        i += next !== undefined ? 1 : 0;
    }
  }
  return out;
}

/** 解析键值分隔：第一个未转义的 =、: 或空白处 */
function splitKeyValue(line: string): { key: string; value: string } | null {
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '=' || ch === ':') {
      return { key: line.slice(0, i), value: line.slice(i + 1) };
    }
    if (/\s/.test(ch)) {
      let j = i;
      while (j < line.length && /\s/.test(line[j])) j += 1;
      if (j < line.length && (line[j] === '=' || line[j] === ':')) j += 1;
      return { key: line.slice(0, i), value: line.slice(j) };
    }
  }
  return { key: line, value: '' };
}

function unescapeKey(key: string): string {
  return decodeEscapes(key).trim();
}

export function parseProperties(text: string): unknown {
  const entries: FlatEntry[] = [];
  for (const { text: raw, line } of logicalLines(text)) {
    if (raw.trim() === '' || isCommentLine(raw)) continue;
    const split = splitKeyValue(raw);
    if (!split) continue;
    const key = unescapeKey(split.key);
    if (key === '') {
      throw { message: '属性键名不能为空', line, column: 1 } satisfies ConvertError;
    }
    const path = key.split('.');
    entries.push({ path, value: decodeEscapes(split.value) });
  }
  return unflatten(entries, coerceScalarLoose);
}

function encodeValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\f/g, '\\f')
    .replace(/[^\u0020-\u007e]/g, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function encodeKeySegment(segment: string): string {
  return encodeValue(segment).replace(/[=: ]/g, ch => `\\${ch}`);
}

export function stringifyProperties(value: unknown): string {
  const safeValue: unknown =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value
      : { value };

  const entries = flatten(safeValue, { arrays: 'repeat', nullText: '' });
  return entries
    .map(entry => {
      const key = entry.path.map(encodeKeySegment).join('.');
      return `${key}=${encodeValue(String(entry.value))}`;
    })
    .join('\n')
    .concat('\n');
}
