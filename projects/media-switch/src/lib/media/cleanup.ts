/**
 * 临时文件清理器：
 * - 启动时清理上一次运行残留的 uploads / outputs
 * - 运行期间定时扫描，删除超过 TTL 的源文件与产物，并回收内存记录
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  FILE_TTL_MS,
  SWEEP_INTERVAL_MS,
  type ConvertJob,
  type UploadedFile,
} from './config';
import { ensureDirs, store } from './store';
import { emitQueueEvent } from './queue';

let timer: NodeJS.Timeout | null = null;

async function rmQuiet(target: string): Promise<void> {
  await fs.rm(target, { force: true }).catch(() => undefined);
}

/** 启动时清空数据目录（上次进程的孤儿文件），并确保目录存在 */
export async function prepareDataDirs(): Promise<void> {
  const dirs = ensureDirs();
  await fs
    .rm(dirs.root, { recursive: true, force: true })
    .catch(() => undefined);
  await fs.mkdir(dirs.uploads, { recursive: true });
  await fs.mkdir(dirs.outputs, { recursive: true });
}

export async function sweepOnce(): Promise<void> {
  const now = Date.now();
  let changed = false;

  // 1) 终态任务（完成/失败/取消）自结束起保留 TTL，到期删除产物与记录
  for (const job of [...store.jobs.values()]) {
    const terminal = ['completed', 'error', 'canceled'].includes(job.status);
    if (!terminal || job.finishedAt === null) continue;
    if (now - job.finishedAt > FILE_TTL_MS) {
      if (job.outputPath) await rmQuiet(job.outputPath);
      store.jobs.delete(job.id);
      changed = true;
    }
  }

  // 2) 回收过期上传源文件
  const expiredFileIds: string[] = [];
  for (const file of store.files.values()) {
    if (file.expireAt <= now) {
      await rmQuiet(file.path);
      expiredFileIds.push(file.id);
      changed = true;
    }
  }
  for (const id of expiredFileIds) {
    store.files.delete(id);
    // 源文件消失后，排队 / 处理中的任务直接失败（正常不会发生，双保险）
    for (const job of store.jobs.values()) {
      if (
        job.fileId === id &&
        (job.status === 'queued' || job.status === 'processing')
      ) {
        job.status = 'error';
        job.error = '源文件已过期被清理，请重新上传';
        job.finishedAt = now;
      }
    }
  }

  // 3) 兜底：清理磁盘上内存里已不存在的孤儿文件
  const dirs = ensureDirs();
  const knownUploads = new Set(
    [...store.files.values()].map((f: UploadedFile) => path.basename(f.path)),
  );
  const knownOutputs = new Set(
    [...store.jobs.values()]
      .map((j: ConvertJob) => j.outputPath && path.basename(j.outputPath))
      .filter((n): n is string => Boolean(n)),
  );

  await Promise.allSettled([
    sweepDir(dirs.uploads, knownUploads),
    sweepDir(dirs.outputs, knownOutputs),
  ]);

  if (changed) emitQueueEvent('update');
}

async function sweepDir(dir: string, known: Set<string>): Promise<void> {
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return;
  }
  await Promise.all(
    entries
      .filter(name => !known.has(name))
      .map(name => rmQuiet(path.join(dir, name))),
  );
}

export function startCleanupSweeper(): void {
  if (timer) return;
  timer = setInterval(() => {
    void sweepOnce();
  }, SWEEP_INTERVAL_MS);
  // 不阻止进程退出
  timer.unref?.();
}
