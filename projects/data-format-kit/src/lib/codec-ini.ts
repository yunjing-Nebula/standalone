import { coerceScalarLoose, flatten, unflatten, type FlatEntry } from './flatten';
import type { ConvertError } from './types';

interface IniLine {
  text: string;
  line: number;
}

/** 去掉行内注释（仅识别空白后的 ; 或 #，且值未被引号包裹时） */
function stripComment(raw: string): string {
  let quoted = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"' || ch === "'") quoted = !quoted;
    if (!quoted && (ch === ';' || ch === '#') && i > 0 && /\s/.test(raw[i - 1])) {
      return raw.slice(0, i);
    }
  }
  return raw;
}

function unquoteValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

export function parseIni(text: string): unknown {
  const lines: IniLine[] = text.split(/\r\n|\n|\r/).map((line, i) => ({ text: line, line: i + 1 }));
  let section: string[] = [];
  const entries: FlatEntry[] = [];

  for (const { text: rawLine, line } of lines) {
    const content = stripComment(rawLine).trim();
    if (content === '') continue;

    if (content.startsWith('[') && content.endsWith(']')) {
      const name = content.slice(1, -1).trim();
      if (name === '') {
        throw { message: '节名称（section）不能为空', line, column: 1 } satisfies ConvertError;
      }
      section = name.split('.').map(part => part.trim()).filter(part => part !== '');
      continue;
    }

    const eqIndex = content.indexOf('=');
    if (eqIndex === -1) {
      throw {
        message: `无法识别的 INI 语法（应为 key=value 或 [section]）：'${content.slice(0, 40)}'`,
        line,
        column: 1,
      } satisfies ConvertError;
    }
    const key = content.slice(0, eqIndex).trim();
    if (key === '') {
      throw { message: '键名不能为空', line, column: 1 } satisfies ConvertError;
    }
    const value = unquoteValue(content.slice(eqIndex + 1));
    entries.push({ path: [...section, key], value });
  }

  return unflatten(entries, coerceScalarLoose);
}

function formatValue(value: string | number | boolean): string {
  if (typeof value === 'string' && /[#;"'=\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return String(value);
}

export function stringifyIni(value: unknown): string {
  const safeValue: unknown =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value
      : { value };

  const entries = flatten(safeValue, { arrays: 'repeat', nullText: '' });
  const sections = new Map<string, FlatEntry[]>();
  const rootEntries: FlatEntry[] = [];

  for (const entry of entries) {
    if (entry.path.length <= 1) {
      rootEntries.push(entry);
    } else {
      const sectionName = entry.path.slice(0, -1).join('.');
      const list = sections.get(sectionName);
      if (list) list.push(entry);
      else sections.set(sectionName, [entry]);
    }
  }

  const lines: string[] = [];
  for (const entry of rootEntries) {
    lines.push(`${entry.path[0] ?? 'value'} = ${formatValue(entry.value)}`);
  }
  if (rootEntries.length > 0 && sections.size > 0) lines.push('');

  for (const [sectionName, sectionEntries] of sections) {
    lines.push(`[${sectionName}]`);
    for (const entry of sectionEntries) {
      lines.push(`${entry.path[entry.path.length - 1]} = ${formatValue(entry.value)}`);
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n+$/, '\n');
}
