import { NextRequest } from 'next/server';
import type { ConvertJob } from '@/lib/media/config';
import {
  getQueueStats,
  enqueueJob,
} from '@/lib/media/queue';
import {
  createJob,
  getFile,
  listJobs,
  resolveOutput,
} from '@/lib/media/store';
import { parseJobOptions, validateAgainstSource, ValidationError } from '@/lib/media/validation';
import { jsonError, jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CreatedItem {
  ok: boolean;
  job?: ConvertJob;
  error?: string;
}

/**
 * 批量创建转码任务
 * body: { fileIds: string[], mode, targetFormat, preset, resolution,
 *         fps, videoBitrate, audioBitrate, sampleRate }
 * 每个文件独立校验，单个失败不影响其他文件入队。
 */
export async function POST(req: NextRequest): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('请求体不是合法 JSON');
  }

  const b = body as Record<string, unknown>;
  const fileIds = Array.isArray(b.fileIds)
    ? b.fileIds.map(id => String(id))
    : [];
  if (fileIds.length === 0) {
    return jsonError('请至少选择一个文件');
  }

  let parsed: ReturnType<typeof parseJobOptions>;
  try {
    parsed = parseJobOptions(body);
  } catch (err) {
    const status = err instanceof ValidationError ? 400 : 400;
    return jsonError(err instanceof Error ? err.message : '参数错误', status);
  }

  const created: CreatedItem[] = [];
  for (const fileId of fileIds) {
    const file = getFile(fileId);
    if (!file) {
      created.push({ ok: false, error: '文件不存在或已过期，请重新上传' });
      continue;
    }
    try {
      validateAgainstSource(parsed.options, file.probe);
      const output = resolveOutput(file, parsed.options);
      const job = createJob(file, parsed.options, output);
      enqueueJob(job.id);
      created.push({ ok: true, job });
    } catch (err) {
      created.push({
        ok: false,
        error:
          err instanceof Error ? `${file.originalName}：${err.message}` : '参数错误',
      });
    }
  }

  const success = created.filter(i => i.ok).length;
  if (success === 0) {
    return jsonError(
      created.map(i => i.error).filter(Boolean).join('；') || '任务创建失败',
      422,
    );
  }

  return jsonOk(
    {
      created,
      jobs: listJobs(),
      stats: getQueueStats(),
    },
    201,
  );
}

/** 当前全部任务（断线轮询兜底使用） */
export async function GET(): Promise<Response> {
  return jsonOk({ jobs: listJobs(), stats: getQueueStats() });
}
