'use client';

import {
  Clock,
  FileAudio,
  FileVideo,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { formatBytes, formatDuration, upperExt } from '@/lib/media/format';
import type { UploadedFile } from '@/lib/media/types';

interface FileListProps {
  files: UploadedFile[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onRemove: (id: string) => void;
}

export function FileList({
  files,
  selectedIds,
  onToggle,
  onToggleAll,
  onRemove,
}: FileListProps) {
  const allSelected = files.length > 0 && files.every(f => selectedIds.has(f.id));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
          <Checkbox
            checked={allSelected}
            onCheckedChange={onToggleAll}
            aria-label="全选文件"
          />
          已上传 {files.length} 个文件
          {selectedIds.size > 0 && (
            <span className="tabular text-signal">· 已选 {selectedIds.size}</span>
          )}
        </label>
      </div>

      <ul className="space-y-1.5">
        {files.map(file => {
          const checked = selectedIds.has(file.id);
          return (
            <li
              key={file.id}
              className={cn(
                'group flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                checked
                  ? 'border-signal/40 bg-signal/[0.06]'
                  : 'border-white/8 bg-card hover:border-white/15',
              )}
            >
              <Checkbox
                checked={checked}
                onCheckedChange={() => onToggle(file.id)}
                aria-label={`选择 ${file.originalName}`}
              />
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
                  file.kind === 'video'
                    ? 'border-sky-400/25 bg-sky-400/10 text-sky-300'
                    : 'border-violet-400/25 bg-violet-400/10 text-violet-300',
                )}
              >
                {file.kind === 'video' ? (
                  <FileVideo className="h-4 w-4" />
                ) : (
                  <FileAudio className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">
                  {file.originalName}
                </p>
                <div className="tabular mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted-foreground">
                  <span className="rounded bg-white/6 px-1 py-px font-medium">
                    {upperExt(file.originalName)}
                  </span>
                  <span>{formatBytes(file.sizeBytes)}</span>
                  {file.probe?.durationSec ? (
                    <span>{formatDuration(file.probe.durationSec)}</span>
                  ) : null}
                  {file.probe?.video ? (
                    <span>
                      {file.probe.video.width}×{file.probe.video.height}
                      {file.probe.video.frameRate
                        ? ` · ${Math.round(file.probe.video.frameRate)}fps`
                        : ''}
                    </span>
                  ) : null}
                  {file.probe?.audio ? (
                    <span>
                      {file.probe.audio.sampleRate
                        ? `${Math.round(file.probe.audio.sampleRate / 1000)}kHz`
                        : ''}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                aria-label={`删除文件 ${file.originalName}`}
                onClick={() => onRemove(file.id)}
                className="rounded p-1.5 text-muted-foreground opacity-0 transition-all hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>

      <p className="flex items-center gap-1.5 px-0.5 text-[10.5px] text-muted-foreground/80">
        <Clock className="h-3 w-3" />
        上传文件与转换产物将在保留期后自动从服务器删除
      </p>
    </div>
  );
}
