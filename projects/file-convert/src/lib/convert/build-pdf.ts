import { existsSync } from 'fs';
import PDFDocument from 'pdfkit';
import type { DocBlock, DocModel, SheetTable } from './types';

const FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
];

const COLOR_TEXT = '#1f2328';
const COLOR_MUTED = '#8a919b';
const COLOR_BORDER = '#ced4da';
const COLOR_HEAD_BG = '#f3f4f6';
const COLOR_HEADING = '#111418';
const COLOR_ACCENT = '#d97706';

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 46;
const CONTENT_W = PAGE_W - MARGIN * 2;

function resolveFont(): string | null {
  return FONT_CANDIDATES.find((f) => existsSync(f)) ?? null;
}

function isCJK(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
  );
}

/** 拆成可排版 token：CJK 单字可断行，西文按整词处理 */
function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let word = '';
  for (const ch of text) {
    if (/\s/.test(ch)) {
      if (word) tokens.push(word);
      word = '';
      tokens.push(' ');
    } else if (isCJK(ch) || /[，。、；：？！「」（）【】…—《》]/.test(ch)) {
      if (word) tokens.push(word);
      word = '';
      tokens.push(ch);
    } else {
      word += ch;
    }
  }
  if (word) tokens.push(word);
  return tokens;
}

class PdfBuilder {
  private doc: PDFKit.PDFDocument;
  private fontPath: string | null;
  private y = MARGIN;
  private pageNo = 0;

  constructor() {
    this.doc = new PDFDocument({ size: [PAGE_W, PAGE_H], margin: MARGIN, autoFirstPage: false });
    this.fontPath = resolveFont();
    // TTC 是字体集合，必须用第三参指定集合内的具体 PostScript 名称，否则 pdfkit 拿到
    // TrueTypeCollection（无 createSubset）会在嵌入字体时报错
    if (this.fontPath) {
      const family = /wqy-microhei/i.test(this.fontPath)
        ? 'WenQuanYiMicroHei'
        : /wqy-zenhei/i.test(this.fontPath)
          ? 'WenQuanYiZenHei'
          : undefined;
      this.doc.registerFont('sans', this.fontPath, family);
    }
    this.addPage();
  }

  private get font(): string {
    return this.fontPath ? 'sans' : 'Helvetica';
  }

  private addPage(): void {
    this.doc.addPage();
    this.pageNo += 1;
    this.y = MARGIN;
    this.drawFooter();
  }

  private drawFooter(): void {
    this.doc
      .strokeColor('#e5e7eb')
      .lineWidth(0.5)
      .moveTo(MARGIN, PAGE_H - 34)
      .lineTo(PAGE_W - MARGIN, PAGE_H - 34)
      .stroke();
    this.doc
      .font(this.font)
      .fontSize(7.5)
      .fillColor(COLOR_MUTED)
      .text(
        `ForgeConvert · 第 ${this.pageNo} 页`,
        MARGIN,
        PAGE_H - 28,
        { width: CONTENT_W, align: 'center' },
      );
  }

  private ensureSpace(h: number): void {
    if (this.y + h > PAGE_H - MARGIN) {
      this.addPage();
    }
  }

  private measure(text: string, fontSize: number): number {
    // widthOfString 使用文档当前字体/字号，调用前先链式设定
    return this.doc.font(this.font).fontSize(fontSize).widthOfString(text);
  }

  private wrap(text: string, width: number, fontSize: number): string[] {
    const lines: string[] = [];
    let line = '';
    const tokens = tokenize(text);
    for (const token of tokens) {
      if (token === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const candidate = line + token;
      if (this.measure(candidate, fontSize) <= width) {
        line = candidate;
      } else if (line) {
        lines.push(line.trimEnd());
        line = token === ' ' ? '' : token;
        // 超长西文 token 硬切
        while (this.measure(line, fontSize) > width) {
          let cut = line.length;
          while (cut > 1 && this.measure(line.slice(0, cut), fontSize) > width) {
            cut -= 1;
          }
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      } else {
        line = token;
        while (this.measure(line, fontSize) > width) {
          let cut = line.length;
          while (cut > 1 && this.measure(line.slice(0, cut), fontSize) > width) {
            cut -= 1;
          }
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
    }
    if (line) lines.push(line.trimEnd());
    return lines.length ? lines : [''];
  }

  heading(text: string, level: 1 | 2 | 3): void {
    const size = level === 1 ? 18 : level === 2 ? 14.5 : 12.5;
    const gapBefore = level === 1 ? 8 : 16;
    const gapAfter = level === 1 ? 10 : 7;
    for (const rawLine of text.split('\n')) {
      const lines = this.wrap(rawLine, CONTENT_W, size);
      this.ensureSpace(lines.length * size * 1.35 + gapAfter);
      this.y += gapBefore;
      this.doc.font(this.font).fontSize(size).fillColor(COLOR_HEADING);
      for (const line of lines) {
        this.doc.text(line, MARGIN, this.y, { lineBreak: false });
        this.y += size * 1.35;
      }
      if (level === 1) {
        this.doc
          .rect(MARGIN, this.y + 2, 42, 2.2)
          .fill(COLOR_ACCENT);
        this.y += 8;
      }
      this.y += gapAfter;
    }
  }

  paragraph(text: string): void {
    const size = 10.5;
    const lineH = size * 1.55;
    const lines = this.wrap(text, CONTENT_W, size);
    this.ensureSpace(Math.min(lines.length, 2) * lineH);
    this.doc.font(this.font).fontSize(size).fillColor(COLOR_TEXT);
    lines.forEach((line, idx) => {
      if (idx > 0 && this.y + lineH > PAGE_H - MARGIN) this.addPage();
      this.doc.text(line, MARGIN, this.y, { lineBreak: false });
      this.y += lineH;
    });
    this.y += 6;
  }

  table(table: SheetTable): void {
    if (table.rows.length === 0) return;
    const colCount = Math.max(...table.rows.map((r) => r.length));
    const size = 9;
    const lineH = size * 1.4;
    const padX = 6;
    const padY = 5;

    // 列宽：先取各列内容期望宽度，再按比例收敛到可用宽度
    const desired = Array.from({ length: colCount }, () => 28);
    for (const row of table.rows.slice(0, 300)) {
      row.forEach((cell, i) => {
        const tokens = tokenize(cell);
        let w = 0;
        let lineW = 0;
        for (const t of tokens) {
          if (t === ' ') continue;
          const tw = this.measure(t, size);
          lineW += tw;
          w = Math.max(w, Math.min(lineW, 220));
        }
        desired[i] = Math.max(desired[i], Math.min(220, w + padX * 2));
      });
    }
    const totalDesired = desired.reduce((s, v) => s + v, 0);
    const widths =
      totalDesired <= CONTENT_W
        ? desired
        : desired.map((w) => Math.max(34, (w / totalDesired) * CONTENT_W));
    // 四舍五入带来的溢出修平
    let sum = widths.reduce((s, w) => s + w, 0);
    if (sum > CONTENT_W) {
      const over = sum - CONTENT_W;
      const idx = widths.indexOf(Math.max(...widths));
      widths[idx] -= over;
    }

    const renderRow = (row: string[], isHeader: boolean): void => {
      const cells = Array.from({ length: colCount }, (_, i) => this.wrap(row[i] ?? '', widths[i] - padX * 2, size));
      const rowH = Math.max(lineH, Math.max(...cells.map((c) => c.length)) * lineH) + padY * 2;
      this.ensureSpace(rowH + 2);
      if (isHeader) {
        this.doc.rect(MARGIN, this.y, sum, rowH).fill(COLOR_HEAD_BG);
      }
      let x = MARGIN;
      cells.forEach((lines, i) => {
        this.doc
          .strokeColor(COLOR_BORDER)
          .lineWidth(0.5)
          .rect(x, this.y, widths[i], rowH)
          .stroke();
        this.doc.font(this.font).fontSize(size).fillColor(isHeader ? COLOR_HEADING : COLOR_TEXT);
        let cy = this.y + padY;
        for (const line of lines) {
          this.doc.text(line, x + padX, cy, { lineBreak: false });
          cy += lineH;
        }
        x += widths[i];
      });
      this.y += rowH;
    };

    const [head, ...rest] = table.rows;
    renderRow(head, true);
    for (const row of rest) renderRow(row, false);
    this.y += 12;
  }

  render(model: DocModel): void {
    const blocks: DocBlock[] =
      model.blocks.length > 0
        ? model.blocks
        : model.text
            .split(/\n{2,}/)
            .filter((p) => p.trim())
            .map((p) => ({ kind: 'paragraph' as const, text: p }));

    for (const block of blocks) {
      if (block.kind === 'heading') this.heading(block.text, block.level);
      else if (block.kind === 'table') this.table(block.table);
      else this.paragraph(block.text);
    }
  }

  output(): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      this.doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      this.doc.on('end', () => resolve(Buffer.concat(chunks)));
      this.doc.on('error', reject);
      this.doc.end();
    });
  }
}

export async function buildPdf(model: DocModel): Promise<Buffer> {
  const builder = new PdfBuilder();
  builder.render(model);
  return builder.output();
}
