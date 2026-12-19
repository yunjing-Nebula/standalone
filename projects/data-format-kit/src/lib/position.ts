export interface LineCol {
  line: number;
  column: number;
}

/** 根据字符偏移位置计算 1-based 行列号（支持 \n / \r\n） */
export function positionToLineCol(text: string, position: number): LineCol {
  let line = 1;
  let lastNewline = -1;
  const max = Math.min(Math.max(position, 0), text.length);
  for (let i = 0; i < max; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 10) {
      line += 1;
      lastNewline = i;
    } else if (ch === 13) {
      line += 1;
      lastNewline = i;
      if (text.charCodeAt(i + 1) === 10) {
        i += 1;
      }
    }
  }
  return { line, column: max - lastNewline };
}

/** 生成出错位置附近的源码片段，用于错误提示（返回纯文本行） */
export function snippetAt(text: string, line: number, maxLen = 120): string {
  const lines = text.split(/\r\n|\n|\r/);
  const target = lines[line - 1];
  if (target === undefined) return '';
  return target.length > maxLen ? `${target.slice(0, maxLen)}…` : target;
}
