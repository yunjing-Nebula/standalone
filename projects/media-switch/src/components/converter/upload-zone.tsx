'use client';

import { useCallback, useRef, useState } from 'react';
import { CloudUpload, FileAudio, FileVideo, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatBytes, upperExt } from '@/lib/media/format';
import type { LocalUpload } from './types';

interface UploadZoneProps {
  localUploads: LocalUpload[];
  maxFileSizeBytes: number;
  onFiles: (files: File[]) => void;
  onRemove: (clientId: string) => void;
  disabled?: boolean;
}

const VIDEO_EXTS = [
  'mp4',
  'mov',
  'mkv',
  'avi',
  'webm',
  'ts',
  'flv',
  'wmv',
  'm4v',
  'mpg',
  'mpeg',
  '3gp',
  'ogv',
  'vob',
];
const AUDIO_EXTS = [
  'mp3',
  'wav',
  'aac',
  'flac',
  'ogg',
  'm4a',
  'opus',
  'wma',
  'aiff',
  'aif',
  'amr',
];

const ACCEPT_ATTR = [...VIDEO_EXTS, ...AUDIO_EXTS]
  .map(e => `.${e}`)
  .join(',');

export function UploadZone({
  localUploads,
  maxFileSizeBytes,
  onFiles,
  onRemove,
  disabled,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (disabled) return;
      const dropped = Array.from(e.dataTransfer.files);
      if (dropped.length) onFiles(dropped);
    },
    [disabled, onFiles],
  );

  const uploading = localUploads.filter(u => u.status === 'uploading');
  const failed = localUploads.filter(u => u.status === 'error');

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="上传音视频文件，支持拖拽与点击选择，可多选"
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={e => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={e => {
          e.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragLeave={e => {
          e.preventDefault();
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) setDragging(false);
        }}
        onDragOver={e => e.preventDefault()}
        onDrop={handleDrop}
        className={cn(
          'group relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center transition-colors duration-200',
          'hover:border-signal/60 hover:bg-signal/[0.04]',
          dragging && 'dropzone-active',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="hidden"
          onChange={e => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) onFiles(files);
            e.target.value = '';
          }}
        />
        <div
          className={cn(
            'flex h-12 w-12 items-center justify-center rounded-full border border-signal/30 bg-signal/10 text-signal transition-transform duration-200',
            'group-hover:scale-105',
          )}
        >
          <CloudUpload className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">
            拖拽文件到此处，或<span className="text-signal">点击选择</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            支持多文件批量上传 · 视频 / 音频 · 单文件最大{' '}
            {formatBytes(maxFileSizeBytes)}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {['MP4', 'MOV', 'MKV', 'AVI', 'WEBM', 'MP3', 'WAV', 'FLAC', 'AAC'].map(
            tag => (
              <span
                key={tag}
                className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
              >
                {tag}
              </span>
            ),
          )}
        </div>
      </div>

      {(uploading.length > 0 || failed.length > 0) && (
        <ul className="space-y-2">
          {localUploads.map(item => (
            <li
              key={item.clientId}
              className="flex items-center gap-3 rounded-lg border border-white/8 bg-card px-3 py-2.5"
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
                  item.kind === 'video'
                    ? 'border-sky-400/25 bg-sky-400/10 text-sky-300'
                    : 'border-violet-400/25 bg-violet-400/10 text-violet-300',
                )}
              >
                {item.status === 'uploading' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : item.kind === 'video' ? (
                  <FileVideo className="h-4 w-4" />
                ) : (
                  <FileAudio className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">
                  {item.file.name}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  {item.status === 'error' ? (
                    <span className="text-[11px] text-destructive">
                      {item.error || '上传失败'}
                    </span>
                  ) : (
                    <>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-signal transition-[width] duration-200"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <span className="tabular w-9 text-right text-[11px] text-muted-foreground">
                        {item.progress}%
                      </span>
                    </>
                  )}
                  <span className="tabular hidden text-[10px] text-muted-foreground sm:inline">
                    {formatBytes(item.file.size)} · {upperExt(item.file.name)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label={`移除 ${item.file.name}`}
                onClick={() => onRemove(item.clientId)}
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-white/8 hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
