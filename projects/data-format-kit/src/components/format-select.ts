import { h } from './dom';
import { iconCaret } from './icons';
import type { Format } from '../lib/types';

export const FORMAT_LABELS: Record<Format, string> = {
  json: 'JSON',
  yaml: 'YAML',
  xml: 'XML',
  csv: 'CSV',
  toml: 'TOML',
  json5: 'JSON5',
  ini: 'INI',
  properties: 'Properties',
  query: 'Query String',
};

export const FORMAT_COLORS: Record<Format, string> = {
  json: 'var(--json)',
  yaml: 'var(--yaml)',
  xml: 'var(--xml)',
  csv: 'var(--csv)',
  toml: 'var(--toml)',
  json5: 'var(--json5c)',
  ini: 'var(--ini)',
  properties: 'var(--properties)',
  query: 'var(--query)',
};

export function formatBadgeDot(format: Format): HTMLSpanElement {
  return h('span', {
    className: 'fmt-dot',
    style: `--dot-color: ${FORMAT_COLORS[format]}`,
  });
}

export function createFormatSelect(
  initial: Format,
  onChange: (format: Format) => void,
): { element: HTMLElement; setValue: (format: Format) => void } {
  let value = initial;
  let open = false;

  const anchor = h('div', { className: 'select-anchor' });

  const dot = formatBadgeDot(value);
  const label = h('span', {}, FORMAT_LABELS[value]);
  const caretEl = h('span', { className: 'caret' });
  caretEl.append(iconCaret());

  const button = h(
    'button',
    {
      type: 'button',
      className: 'format-select',
      onclick: (event: Event) => {
        event.stopPropagation();
        setOpen(!open);
      },
    },
    dot,
    label,
    h('span', { style: 'flex:1' }),
    caretEl,
  );

  let menu: HTMLElement | null = null;

  function buildMenu(): HTMLElement {
    const options = (Object.keys(FORMAT_LABELS) as Format[]).map(fmt =>
      h(
        'button',
        {
          type: 'button',
          className: `select-option${fmt === value ? ' selected' : ''}`,
          style: `--dot-color: ${FORMAT_COLORS[fmt]}`,
          onclick: (event: Event) => {
            event.stopPropagation();
            select(fmt);
          },
        },
        formatBadgeDot(fmt),
        FORMAT_LABELS[fmt],
      ),
    );
    return h('div', { className: 'select-menu', role: 'listbox' }, ...options);
  }

  function setOpen(next: boolean): void {
    open = next;
    if (open) {
      menu = buildMenu();
      anchor.append(menu);
      document.addEventListener('click', onDocClick, true);
      document.addEventListener('keydown', onKeydown, true);
    } else {
      menu?.remove();
      menu = null;
      document.removeEventListener('click', onDocClick, true);
      document.removeEventListener('keydown', onKeydown, true);
    }
  }

  function onDocClick(event: MouseEvent): void {
    if (!anchor.contains(event.target as Node)) setOpen(false);
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') setOpen(false);
  }

  function select(fmt: Format): void {
    value = fmt;
    dot.style.setProperty('--dot-color', FORMAT_COLORS[fmt]);
    label.textContent = FORMAT_LABELS[fmt];
    setOpen(false);
    onChange(fmt);
  }

  anchor.append(button);

  return {
    element: anchor,
    setValue(fmt: Format) {
      select(fmt);
    },
  };
}
