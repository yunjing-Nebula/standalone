export interface FlatEntry {
  path: string[];
  value: string | number | boolean;
}

export interface FlattenOptions {
  /** 数组处理：repeat = 同一路径重复出现；index = 路径加 0/1/2 下标 */
  arrays: 'repeat' | 'index';
  /** null / undefined 的文本表示 */
  nullText: string;
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** 将任意 JSON 值拍平为「分段路径 -> 标量」条目列表 */
export function flatten(value: unknown, options: FlattenOptions, prefix: string[] = []): FlatEntry[] {
  if (value === null || value === undefined) {
    return [{ path: prefix, value: options.nullText }];
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    return value.flatMap((item, index) => {
      const path = options.arrays === 'index' ? [...prefix, String(index)] : prefix;
      return flatten(item, options, path);
    });
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.flatMap(([key, item]) => flatten(item, options, [...prefix, key]));
  }
  return [{ path: prefix, value: isScalar(value) ? value : String(value) }];
}

/**
 * 将标量条目还原为嵌套结构。
 * - 同一路径出现多次 → 数组
 * - 已存在标量再被深入 → 自动包成对象（容错）
 */
export function unflatten(entries: FlatEntry[], coerce: (value: string) => unknown = v => v): unknown {
  const root: Record<string, unknown> = {};

  const setPath = (path: string[], rawValue: string | number | boolean): void => {
    if (path.length === 0) return;
    let node: Record<string, unknown> = root;
    for (let i = 0; i < path.length - 1; i += 1) {
      const key = path[i];
      const child = node[key];
      if (child === undefined || typeof child !== 'object') {
        node[key] = {};
      }
      node = node[key] as Record<string, unknown>;
    }
    const last = path[path.length - 1];
    const typed = typeof rawValue === 'string' ? coerce(rawValue) : rawValue;
    const existing = node[last];
    if (existing === undefined) {
      node[last] = typed;
    } else if (Array.isArray(existing)) {
      existing.push(typed);
    } else {
      node[last] = [existing, typed];
    }
  };

  for (const entry of entries) {
    setPath(entry.path, entry.value);
  }
  return root;
}

/** 仅还原数字 / true / false / null 标量，其余保留字符串 */
export function coerceScalarLoose(value: string): unknown {
  if (value === '') return '';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)) {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return value;
}
