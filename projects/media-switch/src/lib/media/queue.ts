/**
 * 转码任务队列：
 * - 全局并发上限（默认 2），超出任务排队等待
 * - 每个任务持有 AbortController，可取消排队中 / 转码中的任务
 * - 状态变化通过 EventTarget 广播，SSE 路由订阅后推给浏览器
 */
import {
  MAX_CONCURRENCY,
  FILE_TTL_MS,
  type ConvertJob,
  type QueueStats,
  type UploadedFile,
} from './config';
import { runFfmpeg } from './ffmpeg';
import { getFile, store, touchFileExpiry } from './store';
import { promises as fs } from 'node:fs';

type QueueEvent = 'enqueue' | 'update' | 'stats';

interface QueueState {
  pending: string[];
  active: Set<string>;
  controllers: Map<string, AbortController>;
  started: boolean;
}

const globalForQueue = globalThis as unknown as {
  __mediaQueue?: QueueState;
};

export const queueState: QueueState =
  globalForQueue.__mediaQueue ??
  (globalForQueue.__mediaQueue = {
    pending: [],
    active: new Set(),
    controllers: new Map(),
    started: false,
  });

class QueueEmitter extends EventTarget {}
export const queueEmitter = new QueueEmitter();

export function emitQueueEvent(type: QueueEvent): void {
  queueEmitter.dispatchEvent(new CustomEvent(type));
}

export function snapshotJob(job: ConvertJob): ConvertJob {
  return { ...job, progress: { ...job.progress } };
}

export function getQueueStats(): QueueStats {
  const jobs = [...store.jobs.values()];
  return {
    total: jobs.length,
    queued: jobs.filter(j => j.status === 'queued').length,
    processing: jobs.filter(j => j.status === 'processing').length,
    completed: jobs.filter(j => j.status === 'completed').length,
    error: jobs.filter(j => j.status === 'error').length,
    canceled: jobs.filter(j => j.status === 'canceled').length,
    activeWorkers: queueState.active.size,
    maxConcurrency: MAX_CONCURRENCY,
  };
}

export function enqueueJob(jobId: string): void {
  queueState.pending.push(jobId);
  emitQueueEvent('enqueue');
  void pump();
}

function markUpdate(job: ConvertJob): void {
  store.jobs.set(job.id, job);
  emitQueueEvent('update');
}

async function pump(): Promise<void> {
  while (
    queueState.active.size < MAX_CONCURRENCY &&
    queueState.pending.length > 0
  ) {
    const jobId = queueState.pending.shift();
    if (!jobId) continue;
    const job = store.jobs.get(jobId);
    if (!job) continue;
    // 排队期间可能已被取消
    if (job.status === 'canceled') continue;

    queueState.active.add(jobId);
    void executeJob(jobId).finally(() => {
      queueState.active.delete(jobId);
      queueState.controllers.delete(jobId);
      emitQueueEvent('stats');
      void pump();
    });
  }
}

async function executeJob(jobId: string): Promise<void> {
  const job = store.jobs.get(jobId);
  const file = job ? getFile(job.fileId) : undefined;
  if (!job || !file || !job.outputPath) {
    if (job) {
      job.status = 'error';
      job.error = '源文件不存在或已过期，请重新上传';
      job.finishedAt = Date.now();
      markUpdate(job);
    }
    return;
  }

  const controller = new AbortController();
  queueState.controllers.set(jobId, controller);

  job.status = 'processing';
  job.startedAt = Date.now();
  job.error = null;
  markUpdate(job);

  try {
    await runFfmpeg({
      inputPath: file.path,
      outputPath: job.outputPath,
      options: job.options,
      probe: file.probe,
      signal: controller.signal,
      onProgress: stats => {
        const current = store.jobs.get(jobId);
        if (!current || current.status !== 'processing') return;
        current.progress = stats;
        markUpdate(current);
      },
    });

    const finished = store.jobs.get(jobId);
    if (!finished) return;
    let outputSize = 0;
    try {
      outputSize = (await fs.stat(finished.outputPath ?? '')).size;
    } catch {
      outputSize = 0;
    }
    finished.status = 'completed';
    finished.progress = { ...finished.progress, percent: 100 };
    finished.outputSize = outputSize;
    finished.finishedAt = Date.now();
    finished.expireAt = finished.finishedAt + FILE_TTL_MS;
    // 产物生成后续期源文件，保证 30 分钟内源文件与产物同时可用
    touchFileExpiry(file);
    markUpdate(finished);
  } catch (err) {
    const failed = store.jobs.get(jobId);
    if (!failed) return;
    const message = err instanceof Error ? err.message : String(err);
    if (message === 'TRANSCODE_CANCELED' || controller.signal.aborted) {
      failed.status = 'canceled';
    } else {
      failed.status = 'error';
      failed.error = message;
    }
    failed.finishedAt = Date.now();
    // 清理可能残留的半成品产物
    if (failed.outputPath) {
      await fs.rm(failed.outputPath, { force: true }).catch(() => undefined);
    }
    markUpdate(failed);
  }
}

/** 取消任务：排队中直接标记；转码中中止 ffmpeg 进程 */
export function cancelJob(jobId: string): boolean {
  const job = store.jobs.get(jobId);
  if (!job) return false;

  if (job.status === 'queued') {
    job.status = 'canceled';
    job.finishedAt = Date.now();
    queueState.pending = queueState.pending.filter(id => id !== jobId);
    markUpdate(job);
    return true;
  }

  if (job.status === 'processing') {
    queueState.controllers.get(jobId)?.abort();
    return true;
  }

  return false;
}

/** 重启服务后清理孤儿任务：内存任务在进程重启后全部失效 */
export function resetTransientState(): void {
  for (const controller of queueState.controllers.values()) {
    controller.abort();
  }
  queueState.controllers.clear();
  queueState.pending = [];
  queueState.active.clear();
}

export type { QueueEvent };
export type { UploadedFile };
