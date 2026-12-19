'use client';

import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  CheckSquare,
  Download,
  FileAudio,
  FileVideo,
  Hourglass,
  Loader2,
  Radio,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatBytes, formatTimecode, formatBitrate } from '@/lib/media/format';
import type { ConvertJob, JobStatus, QueueStats } from '@/lib/media/types';

interface TaskListProps {
  jobs: ConvertJob[];
  stats: QueueStats | null;
  onDownload: (job: ConvertJob) => void;
  onBatchDownload: () => void;
  onCancel: (job: ConvertJob) => void;
  onDelete: (job: ConvertJob) => void;
  onClearFinished: () => void;
}

const STATUS_META: Record<
  JobStatus,
  { label: string; className: string; icon: typeof Hourglass }
> = {
  queued: {
    label: '排队中',
    className: 'text-zinc-400 border-white/15 bg-white/5',
    icon: Hourglass,
  },
  processing: {
    label: '转码中',
    className: 'text-signal border-signal/30 bg-signal/10',
    icon: Loader2,
  },
  completed: {
    label: '已完成',
    className: 'text-success border-success/30 bg-success/10',
    icon: CheckCircle2,
  },
  error: {
    label: '失败',
    className: 'text-destructive border-destructive/30 bg-destructive/10',
    icon: AlertTriangle,
  },
  canceled: {
    label: '已取消',
    className: 'text-zinc-400 border-white/15 bg-white/5',
    icon: Ban,
  },
};

const MODE_LABEL = {
  convert: '互转',
  extract: '提取音频',
  compress: '压缩',
} as const;

export function TaskList({
  jobs,
  stats,
  onDownload,
  onBatchDownload,
  onCancel,
  onDelete,
  onClearFinished,
}: TaskListProps) {
  const completedJobs = jobs.filter(j => j.status === 'completed');
  const activeCount = stats
    ? stats.queued + stats.processing
    : jobs.filter(j => j.status === 'queued' || j.status === 'processing').length;

  return (
    <section className="flex h-full min-h-0 flex-col rounded-2xl border border-white/8 bg-card/70 backdrop-blur">
      {/* 头部 */}
      <header className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {activeCount > 0 && (
              <span className="rec-dot absolute inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
            )}
            <span
              className={cn(
                'relative inline-flex h-2.5 w-2.5 rounded-full',
                activeCount > 0 ? 'bg-destructive' : 'bg-success',
              )}
            />
          </span>
          <h2 className="text-sm font-semibold tracking-tight">任务监视器</h2>
          {stats && (
            <span className="tabular hidden text-[11px] text-muted-foreground sm:inline">
              并发 {stats.activeWorkers}/{stats.maxConcurrency}
              {stats.queued > 0 && ` · 排队 ${stats.queued}`}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {completedJobs.length > 0 && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-8 border-signal/40 bg-signal/10 text-xs text-signal hover:bg-signal/20 hover:text-signal"
                onClick={onBatchDownload}
              >
                <Archive className="h-3.5 w-3.5" />
                打包下载{completedJobs.length > 1 ? ` (${completedJobs.length})` : ''}
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="清除已结束的任务"
                    className="h-8 w-8 text-muted-foreground"
                    onClick={onClearFinished}
                  >
                    <CheckSquare className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>清除已完成 / 失败 / 取消的任务</TooltipContent>
              </Tooltip>
            </>
          )}
        </div>
      </header>

      {/* 列表 */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {jobs.length === 0 ? <EmptyState /> : (
          <ul className="space-y-2.5" aria-live="polite">
            {jobs.map(job => (
              <TaskRow
                key={job.id}
                job={job}
                onDownload={onDownload}
                onCancel={onCancel}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/8 bg-black/30">
        <Radio className="h-6 w-6 text-muted-foreground/60" />
      </div>
      <div>
        <p className="text-sm font-medium text-muted-foreground">监视器待机</p>
        <p className="mt-1 text-xs text-muted-foreground/70">
          上传文件并选择输出格式后，转码任务将在此实时显示
        </p>
      </div>
    </div>
  );
}

function TaskRow({
  job,
  onDownload,
  onCancel,
  onDelete,
}: {
  job: ConvertJob;
  onDownload: (job: ConvertJob) => void;
  onCancel: (job: ConvertJob) => void;
  onDelete: (job: ConvertJob) => void;
}) {
  const meta = STATUS_META[job.status];
  const StatusIcon = meta.icon;
  const isVideoTarget = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'ts'].includes(
    job.options.targetFormat,
  );
  const active = job.status === 'queued' || job.status === 'processing';

  return (
    <li
      className={cn(
        'rounded-xl border bg-black/20 px-4 py-3.5 transition-colors',
        job.status === 'processing' && 'border-signal/25',
        job.status === 'completed' && 'border-white/8',
        job.status === 'error' && 'border-destructive/25',
        (job.status === 'queued' || job.status === 'canceled') &&
          'border-white/8',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
            isVideoTarget
              ? 'border-sky-400/25 bg-sky-400/10 text-sky-300'
              : 'border-violet-400/25 bg-violet-400/10 text-violet-300',
          )}
        >
          {isVideoTarget ? (
            <FileVideo className="h-4 w-4" />
          ) : (
            <FileAudio className="h-4 w-4" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {job.fileName}
              </p>
              <div className="tabular mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                <span className="rounded bg-white/6 px-1.5 py-px">
                  {MODE_LABEL[job.options.mode]}
                </span>
                <span className="font-semibold text-signal">
                  → {job.options.targetFormat.toUpperCase()}
                </span>
                {job.options.mode !== 'extract' && isVideoTarget && (
                  <span>
                    {job.options.resolution === 'original'
                      ? '原始分辨率'
                      : `${job.options.resolution}p`}
                  </span>
                )}
                {isVideoTarget
                  ? job.options.videoBitrate > 0 && (
                      <span>{job.options.videoBitrate}kbps</span>
                    )
                  : job.options.audioBitrate > 0 && (
                      <span>{job.options.audioBitrate}kbps</span>
                    )}
              </div>
            </div>

            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                meta.className,
              )}
            >
              <StatusIcon
                className={cn(
                  'h-3 w-3',
                  job.status === 'processing' && 'animate-spin',
                )}
              />
              {meta.label}
            </span>
          </div>

          {/* 进度区 */}
          {active && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="tabular text-muted-foreground">
                  {job.status === 'processing'
                    ? formatTimecode(job.progress.outTimeSec)
                    : '等待空闲转码通道'}
                </span>
                <span className="tabular font-semibold text-signal">
                  {job.status === 'processing'
                    ? `${Math.floor(job.progress.percent)}%`
                    : ''}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-300 ease-out',
                    job.status === 'processing' ? 'bg-signal' : 'bg-zinc-600',
                  )}
                  style={{
                    width:
                      job.status === 'queued'
                        ? '4%'
                        : `${job.progress.percent}%`,
                  }}
                />
              </div>
              {job.status === 'processing' && (
                <div className="tabular mt-1.5 flex justify-between text-[10px] text-muted-foreground/80">
                  <span>
                    {job.progress.fps > 0
                      ? `${job.progress.fps.toFixed(0)} fps`
                      : '—'}
                  </span>
                  <span>
                    {job.progress.speed > 0
                      ? `${job.progress.speed.toFixed(1)}x`
                      : '—'}
                  </span>
                  <span>
                    {job.progress.bitrateKbps > 0
                      ? formatBitrate(job.progress.bitrateKbps)
                      : '—'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 完成信息 */}
          {job.status === 'completed' && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="tabular truncate text-[10.5px] text-muted-foreground">
                {job.outputName} · {formatBytes(job.outputSize)}
              </span>
              <Button
                size="sm"
                className="h-7 gap-1.5 bg-success/15 px-2.5 text-xs text-success hover:bg-success/25 hover:text-success"
                onClick={() => onDownload(job)}
              >
                <Download className="h-3.5 w-3.5" />
                下载
              </Button>
            </div>
          )}

          {/* 错误信息 */}
          {job.status === 'error' && (
            <div className="mt-2.5 flex items-start justify-between gap-2">
              <p className="flex min-w-0 items-start gap-1.5 text-[10.5px] leading-relaxed text-destructive/90">
                <XCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span className="line-clamp-3 break-all">{job.error}</span>
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2 text-xs text-muted-foreground"
                onClick={() => onDelete(job)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          {/* 取消 / 删除（进行中或已取消） */}
          {(job.status === 'processing' ||
            job.status === 'queued' ||
            job.status === 'canceled') && (
            <div className="mt-2.5 flex items-center justify-between">
              <span className="tabular text-[10px] text-muted-foreground/60">
                {job.status === 'canceled' && '任务已终止，未生成产物'}
              </span>
              {job.status === 'processing' || job.status === 'queued' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => onCancel(job)}
                >
                  <Ban className="h-3.5 w-3.5" />
                  取消任务
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="删除任务记录"
                  className="h-7 w-7 p-0 text-muted-foreground"
                  onClick={() => onDelete(job)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
