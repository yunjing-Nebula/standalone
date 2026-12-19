import { positionToLineCol } from './position';
import type { ConvertError } from './types';

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const posMatch = /position\s+(\d+)/i.exec(message);
    let position: number | undefined;
    if (posMatch) {
      position = Number(posMatch[1]);
    } else {
      // Safari: "... around line 1 column 3 of the JSON data" — handled below
      const colMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
      if (colMatch) {
        const line = Number(colMatch[1]);
        const column = Number(colMatch[2]);
        const error: ConvertError = {
          message: cleanJsonMessage(message),
          line,
          column,
        };
        throw error;
      }
    }
    const { line, column } = positionToLineCol(text, position ?? text.length);
    throw {
      message: cleanJsonMessage(message),
      line,
      column,
      position,
    } satisfies ConvertError;
  }
}

function cleanJsonMessage(message: string): string {
  return message
    .replace(/\s*\(line \d+ column \d+(?: of the JSON data)?\)\s*$/, '')
    .replace(/\s+in JSON(?: at position \d+)?$/, '')
    .replace(/\s+around line \d+ column \d+(?: of the JSON data)?$/i, '')
    .trim();
}

export function stringifyJson(value: unknown, indent: number): string {
  if (indent === 0) return JSON.stringify(value);
  return JSON.stringify(value, null, indent) ?? '';
}

/** JSON 压缩：解析后无空白序列化 */
export function minifyJson(text: string): string {
  const value = parseJson(text);
  return JSON.stringify(value);
}

/** JSON 格式化：解析后按 2 空格缩进 */
export function formatJson(text: string): string {
  const value = parseJson(text);
  return JSON.stringify(value, null, 2);
}
