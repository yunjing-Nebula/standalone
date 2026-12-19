import JSON5 from 'json5';
import type { ConvertError } from './types';

interface Json5ErrorLike {
  message: string;
  lineNumber?: number;
  columnNumber?: number;
}

function isJson5Error(err: unknown): err is Json5ErrorLike {
  return typeof err === 'object' && err !== null && typeof (err as { message?: unknown }).message === 'string';
}

export function parseJson5(text: string): unknown {
  try {
    return JSON5.parse(text);
  } catch (err) {
    if (isJson5Error(err)) {
      throw {
        message: err.message.replace(/^JSON5:\s*/i, ''),
        line: err.lineNumber,
        column: err.columnNumber !== undefined ? err.columnNumber + 1 : undefined,
      } satisfies ConvertError;
    }
    throw { message: String(err) } satisfies ConvertError;
  }
}

export function stringifyJson5(value: unknown): string {
  return JSON5.stringify(value, null, 2);
}
