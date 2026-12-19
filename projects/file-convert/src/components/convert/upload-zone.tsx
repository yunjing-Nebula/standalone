'use client';

import { useRef, useState, type DragEvent } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface UploadZoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
  busy?: boolean;
}

export function UploadZone({ onFile, disabled, busy }: UploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="上传文件，支持拖拽或点击选择"
      onClick={() => !disabled && !busy && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled && !busy) inputRef.current?.click();
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepth.current += 1;
        if (!disabled) setDragging(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) setDragging(false);
      }}
      onDrop={handleDrop}
      className={cn(
        'group relative flex min-h-[260px] cursor-pointer flex-col items-center justify-center gap-4 rounded-lg border border-dashed px-6 py-10 text-center transition-all duration-200',
        'border-zinc-700/80 bg-zinc-900/40',
        dragging
          ? 'border-amber-400 bg-amber-400/[0.07] shadow-[0_0_0_1px_rgba(251,191,36,0.4),0_0_40px_-8px_rgba(251,191,36,0.35)]'
          : 'hover:border-zinc-500 hover:bg-zinc-900/70',
        disabled && 'pointer-events-none opacity-50',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />

      <div
        className={cn(
          'flex h-14 w-14 items-center justify-center rounded-md border transition-transform duration-200',
          dragging
            ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
            : 'border-zinc-700 bg-zinc-800/70 text-zinc-400 group-hover:text-amber-300',
          dragging ? 'scale-105' : 'group-hover:scale-105',
        )}
      >
        {busy ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : (
          <FileUp className="h-6 w-6" />
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-zinc-100">
          {dragging ? '松开即可投料' : '拖拽文件到此处，或点击选择'}
        </p>
        <p className="font-mono text-xs text-zinc-500">
          PDF / DOCX / XLSX / CSV / JSON / TXT / HTML / MD · 单文件上限 30MB
        </p>
      </div>

      <div className="pointer-events-none absolute inset-x-6 bottom-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-600">
        <span>INPUT</span>
        <span>WAITING FOR BILLET</span>
      </div>
    </div>
  );
}
