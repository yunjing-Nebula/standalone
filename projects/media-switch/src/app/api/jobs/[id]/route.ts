import { NextRequest } from 'next/server';
import { promises as fs } from 'node:fs';
import { cancelJob, getQueueStats } from '@/lib/media/queue';
import { getJob, listJobs, store } from '@/lib/media/store';
import { jsonError, jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/jobs/:id/cancel 实际取消逻辑由 actions 路由调用，DELETE 在此处理删除 */
export async function DELETE(
  _req: NextRequest,
  ctx: Ctx,
): Promise<Response> {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job) return jsonError('任务不存在', 404);

  // 进行中的任务先中止 ffmpeg
  if (job.status === 'queued' || job.status === 'processing') {
    cancelJob(id);
  }
  if (job.outputPath) {
    await fs.rm(job.outputPath, { force: true }).catch(() => undefined);
  }
  store.jobs.delete(id);
  return jsonOk({ jobs: listJobs(), stats: getQueueStats() });
}
