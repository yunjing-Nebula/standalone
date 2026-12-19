'use client';

import { useState } from 'react';
import { CheckCircle2, Download, Loader2, RotateCcw, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormatBadge } from './format-badge';
import { FORMATS, formatBytes } from '@/lib/convert/formats';
import type { ConvertMeta, FormatId } from '@/lib/convert/types';

interface ResultCardProps {
  filename: string;
  size: number;
  sourceFormat: FormatId;
  targetFormat: FormatId;
  meta: ConvertMeta;
  engine: string;
  elapsedMs: number;
  downloadUrl: string;
  onReset: () => void;
}

const META_LABELS: Array<{ key: string; label: string; unit?: string }> = [
  { key: 'pages', label: '页数' },
  { key: 'sheets', label: '工作表' },
  { key: 'tables', label: '表格' },
  { key: 'rows', label: '数据行' },
  { key: 'columns', label: '列数' },
  { key: 'blocks', label: '内容块' },
  { key: 'chars', label: '字符数' },
];

const ENGINE_NAMES: Record<string, string> = {
  libreoffice: 'LibreOffice 原生引擎',
  pdfkit: '内置 PDF 排版引擎',
  docx: '内置 Word 生成引擎',
  'html-to-docx': 'HTML 兼容引擎',
  sheetjs: 'SheetJS 表格引擎',
  forgeconvert: 'ForgeConvert 引擎',
};

export function ResultCard({
  filename,
  size,
  sourceFormat,
  targetFormat,
  meta,
  engine,
  elapsedMs,
  downloadUrl,
  onReset,
}: ResultCardProps) {
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState<string | null>(null);
  const metas = META_LABELS.filter((m) => meta[m.key] !== undefined && meta[m.key] !== '');

  const handleDownload = async (): Promise<void> => {
    if (downloading) return;
    setDownloading(true);
    setDlError(null);
    try {
      const resp = await fetch(downloadUrl);
      if (!resp.ok) throw new Error(`下载失败（${resp.status}）`);
      const blob = await resp.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setDlError(err instanceof Error ? err.message : '下载失败，请重试');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rise-in overflow-hidden rounded-lg border border-emerald-500/30 bg-[#101014]/90">
      <div className="flex items-center gap-2 border-b border-emerald-500/20 bg-emerald-500/[0.07] px-5 py-3">
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        <span className="text-sm font-semibold text-emerald-300">转换完成</span>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-widest text-emerald-500/70">
          OUTPUT READY
        </span>
      </div>

      <div className="space-y-5 p-5">
        <div className="flex items-center gap-3">
          <FormatBadge format={sourceFormat} size="md" tone="muted" />
          <span className="font-mono text-xs text-zinc-500">→</span>
          <FormatBadge format={targetFormat} size="md" tone="amber" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-zinc-100" title={filename}>
              {filename}
            </p>
            <p className="mt-0.5 font-mono text-xs text-zinc-500">
              {formatBytes(size)} · {(elapsedMs / 1000).toFixed(1)}s · {FORMATS[targetFormat].label}
            </p>
          </div>
        </div>

        {metas.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {metas.slice(0, 4).map((m) => (
              <div key={m.key} className="rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2">
                <p className="font-mono text-base font-semibold text-zinc-100">{String(meta[m.key])}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">{m.label}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-600">
          <Cpu className="h-3 w-3" />
          {ENGINE_NAMES[engine] ?? engine}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            size="lg"
            onClick={handleDownload}
            disabled={downloading}
            className="h-11 flex-1 bg-amber-400 font-semibold text-zinc-950 hover:bg-amber-300"
          >
            {downloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在下载…
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                下载文件
              </>
            )}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={onReset}
            className="h-11 border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 sm:w-36"
          >
            <RotateCcw className="h-4 w-4" />
            再转一个
          </Button>
        </div>
        {dlError && <p className="text-xs text-red-400">{dlError}</p>}
        <p className="text-center font-mono text-[10px] text-zinc-600">
          下载链接 15 分钟内有效
        </p>
      </div>
    </div>
  );
}
