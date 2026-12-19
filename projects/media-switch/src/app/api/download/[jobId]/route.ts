import { NextRequest } from 'next/server';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { getJob } from '@/lib/media/store';
import { contentDisposition, fileExists, jsonError, mimeFor } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ jobId: string }> };

/** GET /api/download/:jobId 下载单个转码产物，支持 Range 断点续传 */
export async function GET(
  req: NextRequest,
  ctx: Ctx,
): Promise<Response> {
  const { jobId } = await ctx.params;
  const job = getJob(jobId);
  if (!job) return jsonError('任务不存在或已过期', 404);
  if (job.status !== 'completed' || !job.outputPath || !job.outputName) {
    return jsonError('产物尚未生成', 409);
  }
  if (!(await fileExists(job.outputPath))) {
    return jsonError('产物文件已被清理，请重新转码', 410);
  }

  const stats = await stat(job.outputPath);
  const range = req.headers.get('range');

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : stats.size - 1;
      if (start > end || start >= stats.size) {
        return new Response('Range Not Satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${stats.size}` },
        });
      }
      const nodeStream = createReadStream(job.outputPath, { start, end });
      return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
        status: 206,
        headers: {
          'Content-Type': mimeFor(job.outputName),
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${stats.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Disposition': contentDisposition(job.outputName),
        },
      });
    }
  }

  const nodeStream = createReadStream(job.outputPath);
  return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
    headers: {
      'Content-Type': mimeFor(job.outputName),
      'Content-Length': String(stats.size),
      'Accept-Ranges': 'bytes',
      'Content-Disposition': contentDisposition(job.outputName),
    },
  });
}
