import { NextRequest } from 'next/server';
import { promises as fs } from 'node:fs';
import { cancelJob, getQueueStats } from '@/lib/media/queue';
import {
  deleteFileRecord,
  getFile,
  listFiles,
  listJobs,
  store,
} from '@/lib/media/store';
import { jsonError, jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/files/:id 删除源文件；关联的活动任务取消，终态任务一并删除 */
export async function DELETE(
  _req: NextRequest,
  ctx: Ctx,
): Promise<Response> {
  const { id } = await ctx.params;
  const file = getFile(id);
  if (!file) return jsonError('文件不存在', 404);

  for (const job of store.jobs.values()) {
    if (job.fileId !== id) continue;
    if (job.status === 'queued' || job.status === 'processing') {
      cancelJob(job.id);
    }
    if (job.outputPath) {
      await fs.rm(job.outputPath, { force: true }).catch(() => undefined);
    }
    store.jobs.delete(job.id);
  }

  await fs.rm(file.path, { force: true }).catch(() => undefined);
  deleteFileRecord(id);

  return jsonOk({ files: listFiles(), jobs: listJobs(), stats: getQueueStats() });
}
