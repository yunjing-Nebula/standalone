import { NextRequest } from 'next/server';
import { createWriteStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  ACCEPTED_UPLOAD_EXTS,
  MAX_FILE_SIZE,
  type MediaKind,
} from '@/lib/media/config';
import { probeMedia } from '@/lib/media/ffmpeg';
import { getUploadPath, registerFile } from '@/lib/media/store';
import { jsonError, jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXT_KIND: Record<string, MediaKind> = {
  mp4: 'video',
  mov: 'video',
  mkv: 'video',
  webm: 'video',
  avi: 'video',
  ts: 'video',
  flv: 'video',
  wmv: 'video',
  m4v: 'video',
  mpg: 'video',
  mpeg: 'video',
  '3gp': 'video',
  rmvb: 'video',
  rm: 'video',
  vob: 'video',
  ogv: 'video',
  mp3: 'audio',
  wav: 'audio',
  aac: 'audio',
  flac: 'audio',
  ogg: 'audio',
  m4a: 'audio',
  opus: 'audio',
  wma: 'audio',
  aiff: 'audio',
  aif: 'audio',
  amr: 'audio',
};

/**
 * 上传接口：原始字节流直传，请求头携带文件名
 *   X-Filename: encodeURIComponent(原始文件名)
 * 流式落盘并在超过 MAX_FILE_SIZE 时中断，避免大文件占满内存。
 */
export async function POST(req: NextRequest): Promise<Response> {
  const rawName = req.headers.get('x-filename');
  let originalName = '';
  try {
    originalName = rawName ? decodeURIComponent(rawName) : '';
  } catch {
    originalName = '';
  }
  originalName = path.basename(originalName || '').trim();
  if (!originalName) {
    return jsonError('缺少文件名（X-Filename 请求头）');
  }

  const ext = originalName.split('.').pop()?.toLowerCase() ?? '';
  if (!ext || !ACCEPTED_UPLOAD_EXTS.has(ext)) {
    return jsonError(`不支持的文件类型：.${ext || '未知'}`);
  }

  const declaredLength = Number(req.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_FILE_SIZE) {
    return jsonError(
      `文件超过大小上限（${Math.round(MAX_FILE_SIZE / 1024 / 1024)}MB）`,
      413,
    );
  }

  if (!req.body) {
    return jsonError('请求体为空');
  }

  // 预注册以获得稳定的文件 ID 与落盘路径
  const placeholder = registerFile({
    originalName,
    ext,
    sizeBytes: 0,
    mimeType: EXT_KIND[ext] === 'audio' ? 'audio/*' : 'video/*',
    kind: EXT_KIND[ext] ?? 'video',
    path: '',
    probe: null,
  });
  const destPath = getUploadPath(placeholder.id, ext);
  placeholder.path = destPath;

  let receivedBytes = 0;

  // 字节计数 + 大小上限拦截（Node Transform，随流落盘）
  const countAndLimit = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      receivedBytes += chunk.byteLength;
      if (receivedBytes > MAX_FILE_SIZE) {
        callback(
          new Error(
            `文件超过大小上限（${Math.round(MAX_FILE_SIZE / 1024 / 1024)}MB）`,
          ),
        );
        return;
      }
      callback(null, chunk);
    },
  });

  const nodeSink = createWriteStream(destPath);

  try {
    await pipeline(
      Readable.fromWeb(req.body as unknown as import('node:stream/web').ReadableStream<Uint8Array>),
      countAndLimit,
      nodeSink,
    );
  } catch (err) {
    nodeSink.destroy();
    await fs.rm(destPath, { force: true }).catch(() => undefined);
    const { deleteFileRecord } = await import('@/lib/media/store');
    deleteFileRecord(placeholder.id);
    const message = err instanceof Error ? err.message : '上传失败';
    const status = message.includes('大小上限') ? 413 : 500;
    return jsonError(message, status);
  }

  if (receivedBytes === 0) {
    await fs.rm(destPath, { force: true }).catch(() => undefined);
    const { deleteFileRecord } = await import('@/lib/media/store');
    deleteFileRecord(placeholder.id);
    return jsonError('上传内容为空');
  }

  // ffprobe 校验：损坏文件或非媒体文件直接拒绝
  try {
    const probe = await probeMedia(destPath);
    placeholder.probe = probe;
    placeholder.sizeBytes = receivedBytes;
    const kind: MediaKind = probe.hasVideo ? 'video' : 'audio';
    placeholder.kind = kind;
    placeholder.mimeType = kind === 'video' ? 'video/*' : 'audio/*';
  } catch (err) {
    await fs.rm(destPath, { force: true }).catch(() => undefined);
    const { deleteFileRecord } = await import('@/lib/media/store');
    deleteFileRecord(placeholder.id);
    return jsonError(
      err instanceof Error ? err.message : '无法解析该媒体文件',
      422,
    );
  }

  return jsonOk({ file: placeholder }, 201);
}
