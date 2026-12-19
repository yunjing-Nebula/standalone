import { coerceScalarLoose, flatten, unflatten, type FlatEntry } from './flatten';

export function parseQuery(text: string): unknown {
  let body = text.trim();
  if (body.startsWith('?')) body = body.slice(1);
  if (body === '') return {};

  const params = new URLSearchParams(body);
  const entries: FlatEntry[] = [];
  params.forEach((value, rawKey) => {
    const key = rawKey.replace(/\[(\d*)]$/, '.$1');
    const path = key.split('.').filter(part => part !== '');
    if (path.length === 0) return;
    entries.push({ path, value });
  });

  return unflatten(entries, coerceScalarLoose);
}

export function stringifyQuery(value: unknown): string {
  const safeValue: unknown =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value
      : { value };

  const entries = flatten(safeValue, { arrays: 'repeat', nullText: '' });
  const params = new URLSearchParams();
  for (const entry of entries) {
    params.append(entry.path.join('.'), String(entry.value));
  }
  return params.toString();
}
