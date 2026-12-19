import { NextRequest } from 'next/server';
import { ZipArchive } from 'archiver';
import { Readable } from 'node:stream';
import { getJob } from '@/lib/media/store';
import { contentDisposition, fileExists, jsonError } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/download/batch?ids=job1,job2
 * 将多个已完成产物流式打包为 zip（不落盘生成临时 zip）。
 */
export async function GET(req: NextRequest): Promise<Response> {
  const ids = (req.nextUrl.searchParams.get('ids') ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  if (ids.length === 0) return jsonError('未指定下载任务');

  const entries: { path: string; name: string }[] = [];
  for (const id of ids) {
    const job = getJob(id);
    if (!job) return jsonError('任务不存在或已过期', 404);
    if (job.status !== 'completed' || !job.outputPath || !job.outputName) {
      return jsonError(`「${job.fileName}」产物尚未生成`, 409);
    }
    if (!(await fileExists(job.outputPath))) {
      return jsonError(`「${job.outputName}」已被清理，请重新转码`, 410);
    }
    entries.push({ path: job.outputPath, name: job.outputName });
  }

  const archive = new ZipArchive({ zlib: { level: 6 } });
  const usedNames = new Set<string>();

  for (const entry of entries) {
    // zip 内重名去重
    let name = entry.name;
    let counter = 1;
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    while (usedNames.has(name)) {
      name = `${stem}_${counter}${ext}`;
      counter += 1;
    }
    usedNames.add(name);
    archive.file(entry.path, { name });
  }

  const stamp = new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, '-');
  const zipName = `mediaforge-${stamp}.zip`;

  // 等待一个 tick 让 archiver 完成首个 chunk 时再 finalize，避免空流
  setTimeout(() => void archive.finalize(), 0);

  const webStream = Readable.toWeb(
    archive as unknown as Readable,
  ) as ReadableStream<Uint8Array>;

  return new Response(webStream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': contentDisposition(zipName),
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}
