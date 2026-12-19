import { randomUUID } from 'crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { FORMATS } from './formats';
import { runConvert } from './engine';
import type { ConvertMeta, FormatId, ProgressStage } from './types';

/**
 * 任务状态全部落盘（每个任务一个目录 + state.json）。
 * Next.js dev 使用多 worker 处理请求，内存 Map 无法跨 worker 共享，
 * 磁盘持久化让「提交任务的 worker」与「轮询/下载命中的 worker」看到同一份状态。
 */

const TMP_ROOT = path.join(os.tmpdir(), 'forgeconvert');
const TTL_MS = 15 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

export interface JobResultInfo {
  filename: string;
  size: number;
  mime: string;
  sourceFormat: FormatId;
  targetFormat: FormatId;
  meta: ConvertMeta;
  engine: string;
  elapsedMs: number;
}

/** state.json 中持久化的字段（不含路径，路径由 id 派生） */
export interface JobState {
  id: string;
  status: 'processing' | 'done' | 'error';
  progress: number;
  stage: ProgressStage;
  stageLabel: string;
  error: string | null;
  result: JobResultInfo | null;
  createdAt: number;
  finishedAt: number | null;
  sourceName: string;
  sourceFormat: FormatId | null;
  targetFormat: FormatId;
}

export function jobDir(id: string): string {
  return path.join(TMP_ROOT, id);
}

export function statePath(id: string): string {
  return path.join(jobDir(id), 'state.json');
}

export function outputPathOf(id: string, target: FormatId): string {
  return path.join(jobDir(id), `output.${FORMATS[target].ext}`);
}

export function inputPathOf(id: string): string {
  return path.join(jobDir(id), 'input.bin');
}

async function writeState(state: JobState): Promise<void> {
  // 先写唯一临时文件再 rename，POSIX rename 原子替换，避免轮询方读到半截 JSON
  const tmp = path.join(jobDir(state.id), `state.${randomUUID()}.tmp`);
  await writeFile(tmp, JSON.stringify(state));
  await rename(tmp, statePath(state.id));
}

export async function readState(id: string): Promise<JobState | null> {
  try {
    const raw = await readFile(statePath(id), 'utf8');
    return JSON.parse(raw) as JobState;
  } catch {
    return null;
  }
}

let rootEnsured = false;
let sweeperStarted = false;

async function ensureRoot(): Promise<void> {
  if (rootEnsured) return;
  // 多 worker 下禁止清空根目录：那会删掉其他 worker 已创建的任务。
  // 过期任务交给 sweepOnce 按目录单独清理。
  await mkdir(TMP_ROOT, { recursive: true });
  rootEnsured = true;
}

/** 清理过期任务目录；基于目录 mtime，可被任意 worker 安全重复执行 */
async function sweepOnce(): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(TMP_ROOT);
  } catch {
    return;
  }
  const now = Date.now();
  await Promise.all(
    entries.map(async (id) => {
      const state = await readState(id).catch(() => null);
      const ref = state?.finishedAt ?? state?.createdAt ?? 0;
      // 已结束且超 TTL，或创建时间异常（兜底）超过 TTL*2，一律清理
      const expired =
        (state?.finishedAt != null && now - state.finishedAt > TTL_MS) ||
        now - ref > TTL_MS * 2;
      if (expired) {
        await rm(jobDir(id), { recursive: true, force: true }).catch(() => undefined);
      }
    }),
  );
}

function startSweeper(): void {
  if (sweeperStarted) return;
  sweeperStarted = true;
  const timer = setInterval(() => {
    sweepOnce().catch(() => undefined);
  }, SWEEP_INTERVAL_MS);
  timer.unref?.();
}

export async function createJob(params: {
  buffer: Buffer;
  originalName: string;
  target: FormatId;
}): Promise<JobState> {
  await ensureRoot();
  startSweeper();
  const id = randomUUID();
  const dir = jobDir(id);
  await mkdir(dir, { recursive: true });

  // 输入先落盘，worker（即使是不同进程）也能读到
  await writeFile(inputPathOf(id), params.buffer);

  const state: JobState = {
    id,
    status: 'processing',
    progress: 2,
    stage: 'uploading',
    stageLabel: '文件已上传，等待处理',
    error: null,
    result: null,
    createdAt: Date.now(),
    finishedAt: null,
    sourceName: params.originalName,
    sourceFormat: null,
    targetFormat: params.target,
  };
  await writeState(state);

  // 后台执行（只在当前 worker 内运行；状态通过磁盘共享给轮询/下载请求）
  void executeJob(state.id, params.originalName, params.target);
  return state;
}

async function executeJob(id: string, originalName: string, target: FormatId): Promise<void> {
  const startedAt = Date.now();
  let buffer: Buffer;
  try {
    buffer = await readFile(inputPathOf(id));
  } catch {
    return;
  }

  const patch = async (partial: Partial<JobState>): Promise<void> => {
    const current = await readState(id);
    if (!current) return;
    await writeState({ ...current, ...partial });
  };

  try {
    const result = await runConvert({
      buffer,
      originalName,
      target,
      onProgress: async (percent, stage, label) => {
        const current = await readState(id);
        if (!current || current.status !== 'processing') return;
        await writeState({
          ...current,
          progress: Math.max(current.progress, Math.min(99, percent)),
          stage,
          stageLabel: label || current.stageLabel,
        });
      },
    });

    const outPath = outputPathOf(id, target);
    await writeFile(outPath, result.buffer);

    const info: JobResultInfo = {
      filename: result.filename,
      size: result.buffer.length,
      mime: result.mime,
      sourceFormat: result.sourceFormat,
      targetFormat: target,
      meta: result.meta,
      engine: result.engine,
      elapsedMs: Date.now() - startedAt,
    };

    await patch({
      status: 'done',
      progress: 100,
      stage: 'done',
      stageLabel: '转换完成',
      result: info,
      sourceFormat: result.sourceFormat,
      finishedAt: Date.now(),
    });

    // 输入文件在成功后删除，只保留产物
    await rm(inputPathOf(id), { force: true }).catch(() => undefined);
  } catch (err) {
    const message = err instanceof Error ? err.message : '转换失败，请重试';
    await patch({
      status: 'error',
      stage: 'error',
      stageLabel: '转换失败',
      error: message,
      finishedAt: Date.now(),
    });
  }
}

/** 供下载路由读取产物 */
export async function getJobArtifact(id: string): Promise<{
  state: JobState;
  outputPath: string;
} | null> {
  const state = await readState(id);
  if (!state) return null;
  return { state, outputPath: outputPathOf(id, state.targetFormat) };
}
