import mammoth from 'mammoth';
import { htmlToModel } from './html-utils';
import type { DocModel } from './types';

export async function extractDocx(buffer: Buffer): Promise<DocModel> {
  const { value: html } = await mammoth.convertToHtml({ buffer });
  const model = htmlToModel(html, { tableNamePrefix: 'docx_table_' });
  model.meta = {
    blocks: model.blocks.length,
    tables: model.tables.length,
  };
  return model;
}
