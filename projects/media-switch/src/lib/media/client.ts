'use client';

import type { ConvertJob, JobMode, Preset, ServerConfig, Snapshot, UploadedFile } from './types';

/** 部署在 Nebula Hub 子路径下时的统一前缀 */
const API_BASE = '/tools/media-switch';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as unknown;
  if (!res.ok) {
    const message =
      (data as { error?: string })?.error || `请求失败（${res.status}）`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchConfig(): Promise<ServerConfig> {
  const res = await fetch(`${API_BASE}/api/config`, { cache: 'no-store' });
  return parseJson<ServerConfig>(res);
}

export interface UploadHandlers {
  onProgress?: (percent: number) => void;
}

/** XHR 上传以获得真实上传进度 */
export function uploadFile(
  file: File,
  handlers: UploadHandlers = {},
): Promise<{ file: UploadedFile }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/upload`);
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = event => {
      if (event.lengthComputable) {
        handlers.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: unknown = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // 忽略解析错误
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as { file: UploadedFile });
      } else {
        reject(
          new Error(
            (data as { error?: string })?.error ||
              `上传失败（${xhr.status}）`,
          ),
        );
      }
    };
    xhr.onerror = () => reject(new Error('网络错误，上传中断'));
    xhr.send(file);
  });
}

export interface CreateJobsPayload {
  fileIds: string[];
  mode: JobMode;
  targetFormat: string;
  preset: Preset;
  resolution: string;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
  sampleRate: number;
}

export async function createJobs(
  payload: CreateJobsPayload,
): Promise<{
  created: Array<{ ok: boolean; job?: ConvertJob; error?: string }>;
  jobs: ConvertJob[];
}> {
  const res = await fetch(`${API_BASE}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function cancelJob(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}/actions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'cancel' }),
  });
  await parseJson(res);
}

export async function deleteJob(jobId: string): Promise<Snapshot> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`, { method: 'DELETE' });
  return parseJson<Snapshot>(res);
}

export async function deleteFile(fileId: string): Promise<Snapshot> {
  const res = await fetch(`${API_BASE}/api/files/${fileId}`, { method: 'DELETE' });
  return parseJson<Snapshot>(res);
}

export async function clearAll(): Promise<Snapshot> {
  const res = await fetch(`${API_BASE}/api/files?scope=all`, { method: 'DELETE' });
  return parseJson<Snapshot>(res);
}

export async function clearCompleted(): Promise<Snapshot> {
  const res = await fetch(`${API_BASE}/api/files?scope=completed`, { method: 'DELETE' });
  return parseJson<Snapshot>(res);
}

export function downloadUrl(jobId: string): string {
  return `${API_BASE}/api/download/${jobId}`;
}

export function batchDownloadUrl(jobIds: string[]): string {
  return `${API_BASE}/api/download/batch?ids=${encodeURIComponent(jobIds.join(','))}`;
}

/** 订阅 SSE；返回取消订阅函数 */
export function subscribeEvents(onSnapshot: (s: Snapshot) => void): () => void {
  const controller = new AbortController();
  let closed = false;

  const connect = (): void => {
    if (closed) return;
    const es = new EventSource(`${API_BASE}/api/events`);
    const stop = onSnapshot;
    es.addEventListener('update', ev => {
      try {
        stop(JSON.parse((ev as MessageEvent).data) as Snapshot);
      } catch {
        // 忽略坏帧
      }
    });
    es.onerror = () => {
      es.close();
      // 断线 2.5s 后重连
      setTimeout(connect, 2500);
    };
    controller.signal.addEventListener('abort', () => es.close());
  };

  connect();

  return () => {
    closed = true;
    controller.abort();
  };
}
