import * as TOML from 'smol-toml';
import type { ConvertError } from './types';

interface TomlErrorLike {
  message: string;
  line?: number;
  column?: number;
}

function isTomlError(err: unknown): err is TomlErrorLike {
  return typeof err === 'object' && err !== null && typeof (err as { message?: unknown }).message === 'string';
}

export function parseToml(text: string): unknown {
  try {
    return TOML.parse(text);
  } catch (err) {
    if (isTomlError(err)) {
      throw {
        message: cleanTomlMessage(err.message),
        line: err.line,
        column: err.column,
      } satisfies ConvertError;
    }
    throw { message: String(err) } satisfies ConvertError;
  }
}

function cleanTomlMessage(message: string): string {
  // smol-toml 消息形如 "Invalid TOML document: <原因>\n\n1: ...\n   ^\n"
  const firstLine = message.split('\n', 1)[0] ?? message;
  return firstLine.replace(/^Invalid TOML document:\s*/i, '').trim() || message.trim();
}

export function stringifyToml(value: unknown): string {
  const normalized =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : { value };
  return TOML.stringify(normalized);
}
