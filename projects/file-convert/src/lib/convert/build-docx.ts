import htmlToDocx from 'html-to-docx';
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  BorderStyle,
  HeadingLevel,
} from 'docx';
import type { DocBlock, DocModel, SheetTable } from './types';

const CJK_FONT = 'Microsoft YaHei';
const ASCII_FONT = 'Calibri';

function runs(text: string, opts: { bold?: boolean; size?: number; color?: string } = {}) {
  return [
    new TextRun({
      text,
      font: { ascii: ASCII_FONT, eastAsia: CJK_FONT, hAnsi: ASCII_FONT },
      bold: opts.bold,
      size: opts.size,
      color: opts.color,
    }),
  ];
}

function heading(text: string, level: 1 | 2 | 3): Paragraph {
  return new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
    spacing: { before: 280, after: 140 },
    children: runs(text, { bold: true, size: level === 1 ? 32 : level === 2 ? 28 : 24 }),
  });
}

function paragraph(text: string): Paragraph[] {
  return text.split('\n').map(
    (line) =>
      new Paragraph({
        spacing: { after: 120, line: 320 },
        children: runs(line),
      }),
  );
}

function cell(text: string, opts: { bold?: boolean; widthPct: number; shade?: boolean }): TableCell {
  return new TableCell({
    width: { size: opts.widthPct, type: WidthType.PERCENTAGE },
    shading: opts.shade ? { fill: 'F1F3F5' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [
      new Paragraph({
        children: runs(text, { bold: opts.bold, size: 20 }),
      }),
    ],
  });
}

function tableBlock(table: SheetTable): Table {
  const colCount = Math.max(1, ...table.rows.map((r) => r.length));
  const widthPct = Math.floor(100 / colCount);
  const rows = table.rows.map(
    (row, rowIdx) =>
      new TableRow({
        tableHeader: rowIdx === 0,
        children: Array.from({ length: colCount }, (_, i) =>
          cell(row[i] ?? '', { bold: rowIdx === 0, widthPct, shade: rowIdx === 0 }),
        ),
      }),
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'ADB5BD' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'ADB5BD' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'ADB5BD' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'ADB5BD' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'CED4DA' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'CED4DA' },
    },
    rows,
  });
}

function spacer(): Paragraph {
  return new Paragraph({ spacing: { after: 120 }, children: runs('') });
}

export async function buildDocx(model: DocModel): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [];

  const appendBlock = (block: DocBlock): void => {
    if (block.kind === 'heading') {
      children.push(heading(block.text, block.level));
    } else if (block.kind === 'table') {
      children.push(tableBlock(block.table), spacer());
    } else {
      children.push(...paragraph(block.text));
    }
  };

  if (model.blocks.length > 0) {
    model.blocks.forEach(appendBlock);
  } else {
    model.text
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .forEach((p) => children.push(...paragraph(p)));
  }

  const doc = new Document({
    creator: 'ForgeConvert',
    styles: {
      default: {
        document: {
          run: { font: { ascii: ASCII_FONT, eastAsia: CJK_FONT, hAnsi: ASCII_FONT }, size: 22 },
        },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

/** HTML / Markdown 源格式走 html-to-docx，保留更丰富的排版 */
export async function buildDocxFromHtml(html: string, title = '转换结果'): Promise<Buffer> {
  const wrapped = /<html[\s>]/i.test(html)
    ? html
    : `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`;
  return htmlToDocx(wrapped, null, {
    table: { rowCantSplit: true },
    font: 'Calibri',
    fontSize: 22,
  });
}
