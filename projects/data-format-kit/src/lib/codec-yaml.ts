import * as yaml from 'js-yaml';
import type { ConvertError } from './types';

interface YamlMark {
  line?: number;
  column?: number;
  position?: number;
}

interface YamlExceptionLike {
  name: string;
  message: string;
  reason?: string;
  mark?: YamlMark;
}

function isYamlException(err: unknown): err is YamlExceptionLike {
  return typeof err === 'object' && err !== null && 'mark' in err;
}

export function parseYaml(text: string): unknown {
  try {
    return yaml.load(text);
  } catch (err) {
    if (isYamlException(err)) {
      const mark = err.mark ?? {};
      throw {
        message: err.reason || err.message,
        line: mark.line !== undefined ? mark.line + 1 : undefined,
        column: mark.column !== undefined ? mark.column + 1 : undefined,
        position: mark.position,
      } satisfies ConvertError;
    }
    throw { message: err instanceof Error ? err.message : String(err) } satisfies ConvertError;
  }
}

export function stringifyYaml(value: unknown): string {
  return yaml.dump(value, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
    sortKeys: false,
  });
}
