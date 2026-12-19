'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AudioLines,
  Cpu,
  Eraser,
  Loader2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UploadZone } from './upload-zone';
import { FileList } from './file-list';
import { SettingsPanel, type SettingsState } from './settings-panel';
import { TaskList } from './task-list';
import type { LocalUpload } from './types';
import {
  batchDownloadUrl,
  cancelJob,
  clearAll,
  clearCompleted,
  createJobs,
  deleteFile,
  deleteJob,
  downloadUrl,
  fetchConfig,
  subscribeEvents,
  uploadFile,
} from '@/lib/media/client';
import type {
  ConvertJob,
  QueueStats,
  ServerConfig,
  Snapshot,
  UploadedFile,
} from '@/lib/media/types';

let clientSeq = 0;

const DEFAULT_SETTINGS: SettingsState = {
  mode: 'convert',
  targetFormat: 'mp4',
  preset: 'medium',
  resolution: 'original',
  fps: 0,
  videoBitrate: 0,
  audioBitrate: 192,
  sampleRate: 0,
};

export function ConverterApp() {
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [jobs, setJobs] = useState<ConvertJob[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [localUploads, setLocalUploads] = useState<LocalUpload[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const filesRef = useRef(files);
  filesRef.current = files;

  // 初次加载配置与服务端状态
  useEffect(() => {
    let alive = true;
    fetchConfig()
      .then(cfg => {
        if (!alive) return;
        setConfig(cfg);
        setFiles(cfg.state.files);
        setJobs(cfg.state.jobs);
        setStats(cfg.state.stats);
      })
      .catch(() => toast.error('无法连接转码服务，请刷新重试'));
    return () => {
      alive = false;
    };
  }, []);

  // SSE 订阅状态（断线自动重连），同时每 15s 轮询兜底
  useEffect(() => {
    const apply = (snap: Partial<Snapshot>) => {
      if (snap.jobs) setJobs(snap.jobs);
      if (snap.files) setFiles(snap.files);
      if (snap.stats) setStats(snap.stats);
    };
    const unsubscribe = subscribeEvents(apply);
    const fallback = setInterval(() => {
      fetch('/tools/media-switch/api/jobs')
        .then(r => r.json())
        .then((data: Partial<Snapshot>) =>
          apply({
            jobs: data.jobs ?? [],
            files: data.files ?? filesRef.current,
            stats: data.stats ?? undefined,
          }),
        )
        .catch(() => undefined);
    }, 15_000);
    return () => {
      unsubscribe();
      clearInterval(fallback);
    };
  }, []);

  const patchSettings = useCallback((patch: Partial<SettingsState>) => {
    setSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const detectKind = (file: File): 'video' | 'audio' =>
    file.type.startsWith('audio/') ? 'audio' : 'video';

  const handleFiles = useCallback((incoming: File[]) => {
    const max = config?.limits.maxFileSizeBytes ?? 0;
    const accepted: LocalUpload[] = [];
    for (const file of incoming) {
      if (max && file.size > max) {
        toast.error(`${file.name} 超过大小上限，已跳过`);
        continue;
      }
      accepted.push({
        clientId: `local-${Date.now()}-${clientSeq++}`,
        file,
        kind: detectKind(file),
        progress: 0,
        status: 'uploading',
      });
    }
    if (accepted.length === 0) return;
    setLocalUploads(prev => [...prev, ...accepted]);

    accepted.forEach(item => {
      const update = (patch: Partial<LocalUpload>) =>
        setLocalUploads(prev =>
          prev.map(u => (u.clientId === item.clientId ? { ...u, ...patch } : u)),
        );
      void uploadFile(item.file, {
        onProgress: percent => update({ progress: percent }),
      })
        .then(({ file }) => {
          update({ status: 'done', progress: 100, serverId: file.id });
          setFiles(prev =>
            prev.some(f => f.id === file.id) ? prev : [...prev, file],
          );
          setSelectedIds(prev => new Set(prev).add(file.id));
          setTimeout(() => {
            setLocalUploads(prev =>
              prev.filter(u => u.clientId !== item.clientId),
            );
          }, 800);
        })
        .catch((err: Error) => {
          update({ status: 'error', error: err.message });
          toast.error(`${item.file.name}：${err.message}`);
        });
    });
  }, [config]);

  const removeLocalUpload = useCallback((clientId: string) => {
    setLocalUploads(prev => prev.filter(u => u.clientId !== clientId));
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev =>
      prev.size === files.length ? new Set() : new Set(files.map(f => f.id)),
    );
  }, [files]);

  const handleRemoveFile = useCallback(async (id: string) => {
    const file = filesRef.current.find(f => f.id === id);
    try {
      const snap = await deleteFile(id);
      setFiles(snap.files);
      setJobs(snap.jobs);
      setStats(snap.stats);
      setSelectedIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast.success(`已删除 ${file?.originalName ?? '文件'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }, []);

  const hasActiveJobs = useMemo(
    () => jobs.some(j => j.status === 'queued' || j.status === 'processing'),
    [jobs],
  );

  const selectedFiles = useMemo(
    () => files.filter(f => selectedIds.has(f.id)),
    [files, selectedIds],
  );

  const handleStart = useCallback(async () => {
    if (selectedFiles.length === 0) {
      toast.warning('请先上传并选择至少一个文件');
      return;
    }
    setSubmitting(true);
    try {
      const res = await createJobs({
        fileIds: selectedFiles.map(f => f.id),
        ...settings,
      });
      const failed = res.created.filter(c => !c.ok);
      const okCount = res.created.length - failed.length;
      if (okCount > 0) {
        toast.success(`已加入 ${okCount} 个转码任务`);
      }
      if (failed.length > 0) {
        failed.forEach(item => toast.error(item.error ?? '任务创建失败'));
      }
      setJobs(res.jobs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建任务失败');
    } finally {
      setSubmitting(false);
    }
  }, [selectedFiles, settings]);

  const handleCancelJob = useCallback(async (job: ConvertJob) => {
    try {
      await cancelJob(job.id);
      toast('任务取消中…');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '取消失败');
    }
  }, []);

  const handleDeleteJob = useCallback(async (job: ConvertJob) => {
    try {
      const snap = await deleteJob(job.id);
      setJobs(snap.jobs);
      setStats(snap.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }, []);

  const handleDownload = useCallback((job: ConvertJob) => {
    const a = document.createElement('a');
    a.href = downloadUrl(job.id);
    a.download = job.outputName ?? '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, []);

  const completedJobs = useMemo(
    () => jobs.filter(j => j.status === 'completed'),
    [jobs],
  );

  const handleBatchDownload = useCallback(() => {
    if (completedJobs.length === 0) return;
    const a = document.createElement('a');
    a.href = batchDownloadUrl(completedJobs.map(j => j.id));
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [completedJobs]);

  const handleClearFinished = useCallback(async () => {
    try {
      const snap = await clearCompleted();
      setJobs(snap.jobs);
      setStats(snap.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清除失败');
    }
  }, []);

  const handleClearAll = useCallback(async () => {
    if (files.length === 0 && jobs.length === 0) return;
    try {
      const snap = await clearAll();
      setFiles(snap.files);
      setJobs(snap.jobs);
      setStats(snap.stats);
      setSelectedIds(new Set());
      setLocalUploads([]);
      toast.success('已清空全部文件与任务');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清空失败');
    }
  }, [files.length, jobs.length]);

  const ffmpegOk = config?.ffmpeg.available ?? true;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* 顶栏 */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-signal/30 bg-signal/10">
            <AudioLines className="h-5 w-5 text-signal" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              MediaForge
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                音视频转码工作台
              </span>
            </h1>
            <p className="text-[11px] text-muted-foreground">
              ffmpeg 引擎 · 格式互转 / 提取音频 / 压缩调参 / 批量处理
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              ffmpegOk
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-destructive/30 bg-destructive/10 text-destructive'
            }`}
          >
            <Cpu className="h-3 w-3" />
            ffmpeg {config ? config.ffmpeg.version : '…'}
          </span>
          {files.length + jobs.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs text-muted-foreground hover:text-destructive"
              onClick={handleClearAll}
            >
              <Eraser className="h-3.5 w-3.5" />
              清空
            </Button>
          )}
        </div>
      </header>

      {/* 主体双栏 */}
      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左：控制台 */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-white/8 bg-card/70 p-5 backdrop-blur">
            <h2 className="mb-3 text-[13px] font-semibold">1 · 添加文件</h2>
            <UploadZone
              localUploads={localUploads}
              maxFileSizeBytes={config?.limits.maxFileSizeBytes ?? 500 * 1024 * 1024}
              onFiles={handleFiles}
              onRemove={removeLocalUpload}
            />
            {files.length > 0 && (
              <div className="mt-4">
                <FileList
                  files={files}
                  selectedIds={selectedIds}
                  onToggle={toggleSelect}
                  onToggleAll={toggleSelectAll}
                  onRemove={handleRemoveFile}
                />
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/8 bg-card/70 p-5 backdrop-blur">
            <h2 className="mb-4 text-[13px] font-semibold">2 · 输出设置</h2>
            {config && (
              <SettingsPanel
                settings={settings}
                onChange={patchSettings}
                videoFormats={config.formats.video}
                audioFormats={config.formats.audio}
                presets={config.presets}
                resolutions={config.resolutions}
                ranges={config.ranges}
                files={files}
                selectedIds={selectedIds}
                advancedOpen={advancedOpen}
                onAdvancedOpenChange={setAdvancedOpen}
              />
            )}
          </section>

          <div className="flex items-center gap-3">
            <Button
              size="lg"
              className="h-11 flex-1 text-sm font-semibold"
              disabled={
                !config ||
                submitting ||
                selectedFiles.length === 0 ||
                hasActiveJobs
              }
              onClick={handleStart}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {hasActiveJobs
                ? '有任务正在处理…'
                : selectedFiles.length > 0
                  ? `开始转码（${selectedFiles.length} 个文件）`
                  : '选择文件后开始'}
            </Button>
          </div>
          {hasActiveJobs && (
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-signal" />
              队列运行中：新任务将等待当前任务完成后自动开始，或先取消进行中的任务
            </p>
          )}
        </div>

        {/* 右：任务监视器 */}
        <div className="lg:col-span-7 lg:min-h-[640px]">
          <TaskList
            jobs={jobs}
            stats={stats}
            onDownload={handleDownload}
            onBatchDownload={handleBatchDownload}
            onCancel={handleCancelJob}
            onDelete={handleDeleteJob}
            onClearFinished={handleClearFinished}
          />
        </div>
      </div>

      {/* 页脚 */}
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-4 text-[10.5px] text-muted-foreground/70">
        <span className="tabular">
          服务端本地转码 · 最大并发 {config?.limits.maxConcurrency ?? 2} ·
          单文件上限{' '}
          {config
            ? `${Math.round(config.limits.maxFileSizeBytes / 1024 / 1024)}MB`
            : '--'}
        </span>
        <span>
          临时文件与产物保留 {config?.limits.fileTtlMinutes ?? 30} 分钟后自动删除
        </span>
      </footer>
    </div>
  );
}
