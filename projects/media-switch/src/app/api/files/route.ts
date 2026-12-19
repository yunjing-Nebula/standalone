import { NextRequest } from 'next/server';
import { promises as fs } from 'node:fs';
import { cancelJob, getQueueStats } from '@/lib/media/queue';
import { listFiles, listJobs, store } from '@/lib/media/store';
import { jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * DELETE /api/files?scope=all|completed
 * - all：清空全部文件与任务（活动任务先取消）
 * - completed：仅删除已完成 / 失败 / 取消的终态任务记录与产物
 */
export async function DELETE(req: NextRequest): Promise<Response> {
  const scope = req.nextUrl.searchParams.get('scope') ?? 'all';

  if (scope === 'completed') {
    for (const job of listJobs()) {
      if (['completed', 'error', 'canceled'].includes(job.status)) {
        if (job.outputPath) {
          await fs.rm(job.outputPath, { force: true }).catch(() => undefined);
        }
        store.jobs.delete(job.id);
      }
    }
  } else {
    for (const job of listJobs()) {
      if (job.status === 'queued' || job.status === 'processing') {
        cancelJob(job.id);
      }
      if (job.outputPath) {
        await fs.rm(job.outputPath, { force: true }).catch(() => undefined);
      }
      store.jobs.delete(job.id);
    }
    for (const file of listFiles()) {
      await fs.rm(file.path, { force: true }).catch(() => undefined);
      store.files.delete(file.id);
    }
  }

  return jsonOk({ files: listFiles(), jobs: listJobs(), stats: getQueueStats() });
}
