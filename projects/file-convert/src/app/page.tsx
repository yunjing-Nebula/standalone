'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Gauge, ShieldCheck, Wrench } from 'lucide-react';
import { UploadZone } from '@/components/convert/upload-zone';
import { FileCard } from '@/components/convert/file-card';
import { ConversionPanel } from '@/components/convert/conversion-panel';
import { ProgressPanel } from '@/components/convert/progress-panel';
import { ResultCard } from '@/components/convert/result-card';
import { ErrorBanner } from '@/components/convert/error-banner';
import { FormatMatrix } from '@/components/convert/format-matrix';
import { detectClient, MAX_FILE_SIZE } from '@/lib/convert/client-detect';
import type { FormatId, ProgressStage } from '@/lib/convert/types';
import { FORMATS, formatBytes, supportedTargets } from '@/lib/convert/formats';

type Phase = 'idle' | 'ready' | 'running' | 'done' | 'error';

interface JobResultInfo {
  filename: string;
  size: number;
  mime: string;
  sourceFormat: FormatId;
  targetFormat: FormatId;
  meta: Record<string, string | number>;
  engine: string;
  elapsedMs: number;
}

const PREFERRED_TARGETS: Partial<Record<FormatId, FormatId>> = {
  pdf: 'docx',
  docx: 'pdf',
  xlsx: 'csv',
  csv: 'xlsx',
  json: 'xlsx',
  txt: 'pdf',
  html: 'pdf',
  md: 'html',
};

export default function Home() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<FormatId | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [target, setTarget] = useState<FormatId | null>(null);
  const [percent, setPercent] = useState(0);
  const [stage, setStage] = useState<ProgressStage>('pending');
  const [stageLabel, setStageLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<JobResultInfo | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [health, setHealth] = useState<{ libreoffice: boolean } | null>(null);

  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollStart = useRef(0);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { engines?: { libreoffice: boolean } }) =>
        setHealth({ libreoffice: Boolean(d.engines?.libreoffice) }),
      )
      .catch(() => setHealth({ libreoffice: false }));
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, []);

  const reset = useCallback(() => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    setPhase('idle');
    setFile(null);
    setSource(null);
    setLegacy(false);
    setTarget(null);
    setPercent(0);
    setStage('pending');
    setStageLabel('');
    setError(null);
    setResult(null);
    setJobId(null);
  }, []);

  const handleFile = useCallback(async (picked: File) => {
    if (picked.size > MAX_FILE_SIZE) {
      setError(`文件过大（${formatBytes(picked.size)}），单文件上限 30MB`);
      setPhase('error');
      return;
    }
    setError(null);
    setResult(null);
    setFile(picked);
    setPhase('ready');
    const detected = await detectClient(picked);
    setSource(detected.format);
    setLegacy(detected.legacy);
    if (detected.format) {
      const preferred = PREFERRED_TARGETS[detected.format];
      const targets = supportedTargets(detected.format);
      setTarget(preferred && targets.includes(preferred) ? preferred : targets[0] ?? null);
    } else {
      setTarget(null);
    }
  }, []);

  const pollStatus = useCallback((id: string, attempt: number) => {
    pollTimer.current = setTimeout(async () => {
      try {
        const resp = await fetch(`/api/convert/${id}`, { cache: 'no-store' });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error ?? '状态查询失败');

        setPercent(data.progress ?? 0);
        setStage(data.stage);
        if (data.stageLabel) setStageLabel(data.stageLabel);

        if (data.status === 'done' && data.result) {
          setResult(data.result as JobResultInfo);
          setPercent(100);
          setStage('done');
          setPhase('done');
          return;
        }
        if (data.status === 'error') {
          setError(data.error ?? '转换失败');
          setStage('error');
          setPhase('error');
          return;
        }
      } catch (err) {
        if (Date.now() - pollStart.current > 120_000) {
          setError(`转换超时：${(err as Error).message}。请重试或更换文件`);
          setPhase('error');
          return;
        }
      }
      pollStatus(id, attempt + 1);
    }, attempt < 8 ? 600 : 1200);
  }, []);

  const handleConvert = useCallback(() => {
    if (!file || !target) return;
    setError(null);
    setResult(null);
    setPhase('running');
    setPercent(4);
    setStage('uploading');
    setStageLabel('正在上传文件');

    const form = new FormData();
    form.append('file', file);
    form.append('target', target);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/convert');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const uploadPct = (e.loaded / e.total) * 12;
        setPercent(Math.max(4, uploadPct));
        if (uploadPct >= 12) setStageLabel('文件已上传，等待引擎响应');
      }
    };
    xhr.onerror = () => {
      setError('网络错误，无法连接转换服务');
      setPhase('error');
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.id) {
        setJobId(xhr.response.id as string);
        pollStart.current = Date.now();
        setPercent(14);
        pollStatus(xhr.response.id as string, 0);
      } else {
        const msg =
          xhr.response?.error ?? `服务返回错误（${xhr.status}），请稍后重试`;
        setError(msg);
        setPhase('error');
      }
    };
    xhr.send(form);
  }, [file, target, pollStatus]);

  const busy = phase === 'running';
  const sourceMeta = source ? FORMATS[source] : null;
  const targetMeta = target ? FORMATS[target] : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* 顶部仪表条 */}
      <header className="mb-8 flex items-center justify-between border-b border-zinc-800/80 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-amber-400/40 bg-amber-400/10">
            <Wrench className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-50">
              ForgeConvert
              <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-widest text-zinc-500">
                v1.0
              </span>
            </h1>
            <p className="font-mono text-[11px] text-zinc-500">
              精密文件转换台 · PRECISION FILE FOUNDRY
            </p>
          </div>
        </div>
        <div className="hidden items-center gap-5 font-mono text-[10px] uppercase tracking-wider text-zinc-500 sm:flex">
          <span className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                health === null
                  ? 'bg-zinc-600'
                  : health.libreoffice
                    ? 'pulse-dot-green bg-emerald-400'
                    : 'bg-amber-400'
              }`}
            />
            ENGINE {health === null ? '...' : health.libreoffice ? 'ONLINE' : 'SAFE-MODE'}
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            15MIN AUTO-PURGE
          </span>
        </div>
      </header>

      {/* 主工作区 */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          {phase === 'idle' && (
            <UploadZone onFile={handleFile} />
          )}
          {(phase === 'ready' || phase === 'running' || phase === 'error' || phase === 'done') && file && (
            <FileCard
              name={file.name}
              size={file.size}
              format={source}
              legacy={legacy}
              onRemove={reset}
              disabled={busy}
            />
          )}
          {phase !== 'idle' && !busy && phase !== 'done' && (
            <button
              type="button"
              onClick={reset}
              className="font-mono text-xs text-zinc-500 transition-colors hover:text-amber-300"
            >
              ← 重新选择文件
            </button>
          )}

          {busy && <ProgressPanel percent={percent} stage={stage} label={stageLabel} />}
          {phase === 'error' && error && (
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          )}
          {phase === 'done' && result && jobId && (
            <ResultCard
              filename={result.filename}
              size={result.size}
              sourceFormat={result.sourceFormat}
              targetFormat={result.targetFormat}
              meta={result.meta}
              engine={result.engine}
              elapsedMs={result.elapsedMs}
              downloadUrl={`/api/download/${jobId}`}
              onReset={reset}
            />
          )}
        </section>

        <aside className="lg:col-span-5">
          {phase === 'done' && result ? (
            <div className="flex h-full flex-col gap-4 rounded-lg border border-zinc-800 bg-[#101014]/90 p-5">
              <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                Run Log
              </h2>
              <div className="space-y-2 font-mono text-xs">
                <LogLine ok label="RECEIVE" value={`${sourceMeta?.badge ?? '???'} ${file?.name ?? ''}`} />
                <LogLine ok label="DETECT" value={sourceMeta?.label ?? '--'} />
                <LogLine ok label="ENGINE" value={result.engine} />
                <LogLine ok label="OUTPUT" value={`${targetMeta?.badge ?? '???'} · ${formatBytes(result.size)}`} />
                <LogLine ok label="ELAPSED" value={`${(result.elapsedMs / 1000).toFixed(2)}s`} />
              </div>
              <button
                type="button"
                onClick={reset}
                className="mt-auto h-10 rounded-md border border-zinc-700 text-sm font-medium text-zinc-300 transition-colors hover:bg-zinc-800"
              >
                开始新的转换
              </button>
            </div>
          ) : (
            <ConversionPanel
              source={source}
              target={target}
              onTargetChange={setTarget}
              onConvert={handleConvert}
              busy={busy}
            />
          )}
        </aside>
      </div>

      {/* 能力说明 */}
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {[
          { icon: Gauge, title: '服务端引擎', desc: 'pdf.js 坐标表格识别 · LibreOffice 原生排版 · PDFKit 中文排版' },
          { icon: Cpu, title: '56 条转换通路', desc: 'PDF / Word / Excel / CSV / JSON / TXT / HTML / Markdown 互转' },
          { icon: ShieldCheck, title: '临时文件自清', desc: '输出保留 15 分钟自动删除，单文件上限 30MB' },
        ].map((item) => (
          <div
            key={item.title}
            className="flex gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/30 p-4"
          >
            <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400/80" />
            <div>
              <p className="text-sm font-medium text-zinc-200">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 格式矩阵 */}
      <div className="mt-6">
        <FormatMatrix />
      </div>

      <footer className="mt-8 border-t border-zinc-800/60 pt-5 text-center font-mono text-[10px] uppercase tracking-widest text-zinc-600">
        ForgeConvert · All conversion runs on server · files auto-purged
      </footer>
    </main>
  );
}

function LogLine({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-zinc-600">{label}</span>
      <span className={ok ? 'text-emerald-400' : 'text-zinc-400'}>
        {ok ? '✓' : '·'}
      </span>
      <span className="min-w-0 flex-1 truncate text-zinc-400">{value}</span>
    </div>
  );
}
