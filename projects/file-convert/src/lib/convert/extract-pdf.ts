import type { DocBlock, DocModel, SheetTable } from './types';

interface TxtItem {
  x: number;
  y: number;
  w: number;
  h: number;
  str: string;
}

interface TextRow {
  y: number;
  h: number;
  items: TxtItem[];
  text: string;
}

type Segment =
  | { kind: 'table'; aoa: string[][] }
  | { kind: 'text'; text: string };

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** 将一页的文本项聚合成行（PDF 坐标系 y 向上，输出时自上而下） */
function clusterRows(items: TxtItem[]): TextRow[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: TextRow[] = [];
  for (const item of sorted) {
    const last = rows[rows.length - 1];
    const tol = Math.max(item.h, last?.h ?? 0) * 0.55;
    if (last && Math.abs(last.y - item.y) <= tol) {
      last.items.push(item);
      last.y = (last.y * (last.items.length - 1) + item.y) / last.items.length;
      last.h = Math.max(last.h, item.h);
    } else {
      rows.push({ y: item.y, h: item.h, items: [item], text: '' });
    }
  }
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    const parts: string[] = [];
    let prev: TxtItem | null = null;
    for (const it of row.items) {
      if (prev) {
        const gap = it.x - (prev.x + prev.w);
        const avgCharW = prev.w / Math.max(1, prev.str.length);
        if (gap > Math.max(1.2, avgCharW * 0.7)) parts.push(' ');
      }
      parts.push(it.str);
      prev = it;
    }
    row.text = parts.join('').replace(/[ \t]+/g, ' ').trim();
  }
  return rows.filter((r) => r.text.length > 0);
}

/** 1D 聚类得到列起始锚点 */
function clusterColumns(rows: TextRow[], fontH: number): number[] {
  const xs: number[] = [];
  for (const row of rows) {
    for (const it of row.items) xs.push(it.x);
  }
  if (xs.length === 0) return [];
  xs.sort((a, b) => a - b);
  const gapThreshold = Math.max(fontH * 2.2, 7);
  const anchors: number[] = [];
  let cluster: number[] = [xs[0]];
  const flush = () => {
    anchors.push(cluster.reduce((s, v) => s + v, 0) / cluster.length);
  };
  for (let i = 1; i < xs.length; i += 1) {
    if (xs[i] - xs[i - 1] > gapThreshold) {
      flush();
      cluster = [];
    }
    cluster.push(xs[i]);
  }
  flush();
  return anchors;
}

function nearestAnchor(x: number, anchors: number[]): number {
  let best = 0;
  let bestDist = Infinity;
  anchors.forEach((a, idx) => {
    const d = Math.abs(x - a);
    if (d < bestDist) {
      bestDist = d;
      best = idx;
    }
  });
  return best;
}

function rowsToTable(rows: TextRow[], anchors: number[], fontH: number): string[][] {
  return rows.map((row) => {
    const cells: string[][] = anchors.map(() => []);
    for (const it of row.items) {
      const idx = nearestAnchor(it.x, anchors);
      const dist = Math.abs(it.x - anchors[idx]);
      if (dist > fontH + it.w * 0.5) continue;
      cells[idx].push(it.str);
    }
    return cells.map((c) => c.join(' ').replace(/[ \t]+/g, ' ').trim());
  });
}

/** 把行序列切分为「表格段 / 段落段」 */
function segmentRows(rows: TextRow[]): Segment[] {
  const segments: Segment[] = [];
  const fontH = median(rows.map((r) => r.h)) || 10;

  let i = 0;
  while (i < rows.length) {
    const anchors = clusterColumns(rows.slice(i, i + 80), fontH);
    // 统计从 i 起的多列行占比，贪心扩展表格段
    let j = i;
    let multiColHits = 0;
    while (j < rows.length) {
      const colSet = new Set<number>();
      for (const it of rows[j].items) {
        const idx = nearestAnchor(it.x, anchors);
        if (Math.abs(it.x - anchors[idx]) < fontH * 1.2) colSet.add(idx);
      }
      if (colSet.size >= 2) multiColHits += 1;
      const total = j - i + 1;
      const ratio = multiColHits / total;
      if (total >= 4 && ratio < 0.5) break;
      j += 1;
    }
    const total = j - i;
    const isTable = anchors.length >= 2 && total >= 3 && multiColHits / total >= 0.6;
    if (isTable) {
      const slice = rows.slice(i, j);
      const localAnchors = clusterColumns(slice, fontH);
      const aoa = rowsToTable(slice, localAnchors, fontH).filter((r) => r.some((c) => c));
      if (aoa.length >= 2) {
        segments.push({ kind: 'table', aoa });
        i = j;
        continue;
      }
    }
    // 文本段：一直读到疑似新表格起点
    const textRows: string[] = [];
    while (i < rows.length) {
      if (textRows.length >= 2) {
        const aheadAnchors = clusterColumns(rows.slice(i, i + 40), fontH);
        if (aheadAnchors.length >= 2) {
          let hits = 0;
          for (let k = i; k < Math.min(i + 4, rows.length); k += 1) {
            const colSet = new Set<number>();
            for (const it of rows[k].items) {
              const idx = nearestAnchor(it.x, aheadAnchors);
              if (Math.abs(it.x - aheadAnchors[idx]) < fontH * 1.2) colSet.add(idx);
            }
            if (colSet.size >= 2) hits += 1;
          }
          if (hits >= 2) break;
        }
      }
      textRows.push(rows[i].text);
      i += 1;
    }
    if (textRows.length) segments.push({ kind: 'text', text: textRows.join('\n') });
  }
  return segments;
}

async function loadPdfLib(): Promise<any> {
  return import('pdfjs-dist/legacy/build/pdf.mjs');
}

export async function extractPdf(buffer: Buffer): Promise<DocModel> {
  const pdfjs = await loadPdfLib();
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
  }).promise;

  const blocks: DocBlock[] = [];
  const tables: SheetTable[] = [];
  const allLines: string[] = [];
  const pageCount = doc.numPages;

  try {
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const items: TxtItem[] = [];
      for (const it of content.items as Array<Record<string, unknown>>) {
        const str = typeof it.str === 'string' ? it.str : '';
        if (!str.trim()) continue;
        const transform = it.transform as number[];
        const h = transform[3] || 10;
        const w = typeof it.width === 'number' ? it.width : str.length * h * 0.5;
        items.push({ x: transform[4], y: transform[5], w, h, str });
      }
      if (items.length === 0) continue;
      const rows = clusterRows(items);
      const segments = segmentRows(rows);
      for (const seg of segments) {
        if (seg.kind === 'table') {
          const table = { name: `第${p}页-表${tables.length + 1}`, rows: seg.aoa };
          tables.push(table);
          blocks.push({ kind: 'table', table });
          allLines.push(...seg.aoa.map((r) => r.filter(Boolean).join(' ')));
        } else {
          blocks.push({ kind: 'paragraph', text: seg.text });
          allLines.push(...seg.text.split('\n'));
        }
      }
      page.cleanup();
    }
  } finally {
    await doc.destroy();
  }

  return {
    text: allLines.join('\n'),
    tables,
    blocks,
    meta: { pages: pageCount, tables: tables.length },
  };
}
