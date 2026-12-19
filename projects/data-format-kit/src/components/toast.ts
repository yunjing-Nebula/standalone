import { h } from './dom';
import { iconCheck, iconAlert } from './icons';

let timer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string, kind: 'ok' | 'err' = 'ok'): void {
  const layerId = 'toast-layer';
  let layer = document.getElementById(layerId);
  if (!layer) {
    layer = h('div', { id: layerId, className: 'toast-layer' });
    document.body.append(layer);
  }
  layer.replaceChildren();

  const toast = h(
    'div',
    { className: `toast ${kind}` },
    kind === 'ok' ? iconCheck() : iconAlert(),
    message,
  );
  layer.append(toast);

  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    toast.remove();
  }, 1800);
}
