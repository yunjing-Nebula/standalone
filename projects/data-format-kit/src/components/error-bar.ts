import { h } from './dom';
import { iconAlert, iconClose } from './icons';
import { snippetAt } from '../lib/position';
import type { ConvertError } from '../lib/types';

function buildSnippet(text: string, line: number, column?: number): HTMLElement {
  const sourceLine = snippetAt(text, line);
  const prefix = sourceLine.slice(0, Math.max((column ?? 1) - 1, 0));
  const rest = sourceLine.slice(prefix.length);
  return h(
    'div',
    { className: 'error-snippet' },
    `${line} | `,
    h('span', {}, prefix),
    h('span', { className: 'caret-mark' }, rest.length > 0 ? rest[0] : '^'),
    rest.slice(1),
  );
}

export function createErrorBar(
  error: ConvertError,
  sourceText: string,
  onClose: () => void,
): HTMLElement {
  const closeBtn = h(
    'button',
    {
      type: 'button',
      className: 'error-close',
      title: '关闭错误提示',
      onclick: () => onClose(),
    },
    iconClose(),
  );

  const body = h('div', { className: 'error-body' }, h('div', { className: 'error-msg' }, error.message));

  if (error.line !== undefined) {
    const posText =
      error.column !== undefined ? `行 ${error.line} · 列 ${error.column}` : `行 ${error.line}`;
    body.append(h('span', { className: 'error-pos' }, posText));
    const snippet = buildSnippet(sourceText, error.line, error.column);
    body.append(snippet);
  }

  const bar = h(
    'div',
    { className: 'error-bar shake' },
    h('span', { className: 'error-icon' }, iconAlert()),
    body,
    closeBtn,
  );

  // 动画只播放一次，移除 shake class
  setTimeout(() => bar.classList.remove('shake'), 400);
  return bar;
}
