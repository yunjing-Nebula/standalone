'use client';

import { FileSpreadsheet, FileText, File as FileIcon, X } from 'lucide-react';
import { FormatBadge } from './format-badge';
import { formatBytes } from '@/lib/convert/formats';
import type { FormatId } from '@/lib/convert/types';
import { cn } from '@/lib/utils';

interface FileCardProps {
  name: string;
  size: number;
  format: FormatId | null;
  legacy?: boolean;
  onRemove: () => void;
  disabled?: boolean;
}

function FileGlyph({ format }: { format: FormatId | null }) {
  const cls = 'h-4 w-4 text-zinc-500';
  if (format === 'pdf' || format === 'docx' || format === 'txt' || format === 'md') {
    return <FileText className={cls} />;
  }
  if (format === 'xlsx' || format === 'csv' || format === 'json') {
    return <FileSpreadsheet className={cls} />;
  }
  return <FileIcon className={cls} />;
}

export function FileCard({ name, size, format, legacy, onRemove, disabled }: FileCardProps) {
  return (
    <div
      className={cn(
        'rise-in flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3',
        disabled && 'opacity-70',
      )}
    >
      {format ? (
        <FormatBadge format={format} size="lg" tone={legacy ? 'muted' : 'zinc'} />
      ) : (
        <span className="inline-flex h-10 w-12 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900">
          <FileGlyph format={format} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-100" title={name}>
          {name}
        </p>
        <p className="mt-0.5 font-mono text-xs text-zinc-500">
          {formatBytes(size)}
          {legacy && <span className="ml-2 text-amber-400/90">旧版格式 · 将自动升级转换</span>}
          {!format && <span className="ml-2 text-rose-400">未识别格式</span>}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label="移除文件"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-rose-400 disabled:pointer-events-none"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
