/**
 * 内存态注册表：上传文件与转码任务。
 * 数据通过 globalThis 单例持有，避免 Next.js dev 热更新重复初始化。
 */
import {
  FILE_TTL_MS,
  getDataRoot,
  type ConvertJob,
  type JobOptions,
  type UploadedFile,
} from './config';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

interface StoreState {
  files: Map<string, UploadedFile>;
  jobs: Map<string, ConvertJob>;
  dirs: {
    root: string;
    uploads: string;
    outputs: string;
  } | null;
}

const globalForStore = globalThis as unknown as {
  __mediaStore?: StoreState;
};

export const store: StoreState =
  globalForStore.__mediaStore ??
  (globalForStore.__mediaStore = {
    files: new Map(),
    jobs: new Map(),
    dirs: null,
  });

export function ensureDirs(): { root: string; uploads: string; outputs: string } {
  // 即使路径已缓存，也做一次幂等的目录确保（热更新单例可能只缓存了路径）
  if (store.dirs) {
    mkdirSync(store.dirs.uploads, { recursive: true });
    mkdirSync(store.dirs.outputs, { recursive: true });
    return store.dirs;
  }
  const root = getDataRoot();
  const dirs = {
    root,
    uploads: path.join(root, 'uploads'),
    outputs: path.join(root, 'outputs'),
  };
  // 首次使用时同步确保物理目录存在（不依赖进程启动钩子，兼容自定义 server）
  mkdirSync(dirs.uploads, { recursive: true });
  mkdirSync(dirs.outputs, { recursive: true });
  store.dirs = dirs;
  return dirs;
}

export function getUploadPath(fileId: string, ext: string): string {
  return path.join(ensureDirs().uploads, `${fileId}.${ext}`);
}

export function registerFile(
  meta: Omit<UploadedFile, 'id' | 'createdAt' | 'expireAt'>,
): UploadedFile {
  const now = Date.now();
  const file: UploadedFile = {
    ...meta,
    id: randomUUID(),
    createdAt: now,
    expireAt: now + FILE_TTL_MS,
  };
  store.files.set(file.id, file);
  return file;
}

export function getFile(fileId: string): UploadedFile | undefined {
  return store.files.get(fileId);
}

export function deleteFileRecord(fileId: string): UploadedFile | undefined {
  const file = store.files.get(fileId);
  store.files.delete(fileId);
  return file;
}

/** 生成任务产物的本地路径与对外展示名（保留源文件名主干，加操作后缀） */
export function resolveOutput(
  file: UploadedFile,
  options: JobOptions,
): { outputPath: string; outputName: string } {
  const dirs = ensureDirs();
  const baseName = file.originalName.replace(/\.[^.]+$/, '');
  const suffix =
    options.mode === 'extract'
      ? '_audio'
      : options.mode === 'compress'
        ? '_compressed'
        : '';
  const outputName = `${baseName}${suffix}.${options.targetFormat}`;
  const outputPath = path.join(
    dirs.outputs,
    `${randomUUID()}_${outputName}`,
  );
  return { outputPath, outputName };
}

export function createJob(
  file: UploadedFile,
  options: JobOptions,
  output: { outputPath: string; outputName: string },
): ConvertJob {
  const now = Date.now();
  const job: ConvertJob = {
    id: randomUUID(),
    fileId: file.id,
    fileName: file.originalName,
    options,
    status: 'queued',
    progress: { percent: 0, fps: 0, speed: 0, bitrateKbps: 0, outTimeSec: 0 },
    outputPath: output.outputPath,
    outputName: output.outputName,
    outputSize: 0,
    error: null,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    expireAt: null,
  };
  store.jobs.set(job.id, job);
  return job;
}

export function getJob(jobId: string): ConvertJob | undefined {
  return store.jobs.get(jobId);
}

export function listJobs(): ConvertJob[] {
  return [...store.jobs.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function listFiles(): UploadedFile[] {
  return [...store.files.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function touchFileExpiry(file: UploadedFile): void {
  file.expireAt = Date.now() + FILE_TTL_MS;
}
