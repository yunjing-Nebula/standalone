import { h } from './dom';

const svg = (paths: string, viewBox = '0 0 24 24'): SVGSVGElement => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', viewBox);
  node.setAttribute('fill', 'none');
  node.setAttribute('stroke', 'currentColor');
  node.setAttribute('stroke-width', '2');
  node.setAttribute('stroke-linecap', 'round');
  node.setAttribute('stroke-linejoin', 'round');
  node.innerHTML = paths;
  return node;
};

export const iconArrowRight = (): SVGSVGElement =>
  svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>');

export const iconSwap = (): SVGSVGElement =>
  svg('<path d="M7 4v13"/><path d="m3 13 4 4 4-4"/><path d="M17 20V7"/><path d="m21 11-4-4-4 4"/>');

export const iconCopy = (): SVGSVGElement =>
  svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>');

export const iconCheck = (): SVGSVGElement =>
  svg('<path d="M20 6 9 17l-5-5"/>');

export const iconTrash = (): SVGSVGElement =>
  svg('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>');

export const iconAlert = (): SVGSVGElement =>
  svg('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>');

export const iconClose = (): SVGSVGElement =>
  svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');

export const iconBolt = (): SVGSVGElement =>
  svg('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>');

export const iconMinify = (): SVGSVGElement =>
  svg('<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>');

export const iconCaret = (): SVGSVGElement =>
  svg('<path d="m6 9 6 6 6-6"/>');

export const iconTerminal = (): SVGSVGElement =>
  svg('<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>');

export { h };
