'use client';

import { ArrowRight, Play, Loader2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { FormatBadge } from './format-badge';
import { FORMATS, routeHint, supportedTargets } from '@/lib/convert/formats';
import type { FormatId } from '@/lib/convert/types';

interface ConversionPanelProps {
  source: FormatId | null;
  target: FormatId | null;
  onTargetChange: (target: FormatId) => void;
  onConvert: () => void;
  busy: boolean;
}

export function ConversionPanel({
  source,
  target,
  onTargetChange,
  onConvert,
  busy,
}: ConversionPanelProps) {
  const targets = source ? supportedTargets(source) : [];

  return (
    <div className="flex h-full flex-col gap-6 rounded-lg border border-zinc-800 bg-[#101014]/90 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-500">
          Conversion Spec
        </h2>
        <span className="font-mono text-[10px] text-zinc-600">STEP 02</span>
      </div>

      {/* 源 → 目标 */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            源格式 · 自动识别
          </label>
          <div className="flex h-11 items-center gap-3 rounded-md border border-zinc-800 bg-zinc-900/50 px-3">
            {source ? (
              <>
                <FormatBadge format={source} size="md" tone="muted" />
                <span className="text-sm text-zinc-300">{FORMATS[source].label}</span>
              </>
            ) : (
              <span className="text-sm text-zinc-600">等待文件输入…</span>
            )}
          </div>
        </div>

        <div className="flex justify-center text-zinc-600">
          <ArrowRight className="h-4 w-4 rotate-90" />
        </div>

        <div className="space-y-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            目标格式
          </label>
          <Select
            value={target ?? undefined}
            onValueChange={(v) => onTargetChange(v as FormatId)}
            disabled={!source || busy}
          >
            <SelectTrigger className="h-11 w-full border-zinc-700 bg-zinc-900/70 text-sm focus:ring-amber-400/40">
              <SelectValue placeholder={source ? '选择目标格式' : '请先上传文件'} />
            </SelectTrigger>
            <SelectContent className="max-h-80 border-zinc-800 bg-[#16161b]">
              {targets.map((id) => (
                <SelectItem key={id} value={id} className="focus:bg-amber-400/10 focus:text-amber-200">
                  <span className="flex items-center gap-2.5">
                    <FormatBadge format={id} size="sm" tone="muted" />
                    <span>
                      <span className="text-sm text-zinc-200">{FORMATS[id].label}</span>
                      {source && routeHint(source, id) && (
                        <span className="ml-2 text-xs text-zinc-500">{routeHint(source, id)}</span>
                      )}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {source && target && target !== source && (
          <p className="rounded-md border border-zinc-800/80 bg-zinc-900/40 px-3 py-2 text-xs leading-relaxed text-zinc-500">
            {routeHint(source, target) ?? FORMATS[target].desc}
          </p>
        )}
      </div>

      <div className="mt-auto space-y-3 pt-2">
        <Button
          size="lg"
          onClick={onConvert}
          disabled={!source || !target || busy}
          className="h-11 w-full bg-amber-400 text-base font-semibold text-zinc-950 hover:bg-amber-300"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              转换进行中
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-zinc-950" />
              开始转换
            </>
          )}
        </Button>
        <p className="text-center font-mono text-[10px] text-zinc-600">
          全程在服务端完成 · 结果保留 15 分钟后自动清理
        </p>
      </div>
    </div>
  );
}
