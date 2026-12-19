import { NextRequest } from 'next/server';
import { cancelJob } from '@/lib/media/queue';
import { getJob } from '@/lib/media/store';
import { jsonError, jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/jobs/:id/actions { action: 'cancel' } */
export async function POST(
  req: NextRequest,
  ctx: Ctx,
): Promise<Response> {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  const job = getJob(id);
  if (!job) return jsonError('任务不存在', 404);

  if (body.action === 'cancel') {
    const ok = cancelJob(id);
    if (!ok) return jsonError('当前状态无法取消', 409);
    return jsonOk({ job: getJob(id) });
  }

  return jsonError('未知操作', 400);
}
