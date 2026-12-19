'use client';

import { Check, Loader2 } from 'lucide-react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '@/lib/utils';
import type { ProgressStage } from '@/lib/convert/types';

interface ProgressPanelProps {
  percent: number;
  stage: ProgressStage;
  label: string;
}

const STEPS: Array<{ key: ProgressStage | 'idle'; label: string }> = [
  { key: 'uploading', label: '接收文件' },
  { key: 'parsing', label: '解析源格式' },
  { key: 'converting', label: '引擎转换' },
  { key: 'packaging', label: '封装输出' },
  { key: 'done', label: '完成' },
];

const STAGE_ORDER: ProgressStage[] = ['uploading', 'parsing', 'converting', 'packaging', 'done'];

export function ProgressPanel({ percent, stage, label }: ProgressPanelProps) {
  const activeIdx = STAGE_ORDER.indexOf(stage);

  return (
    <div className="rise-in rounded-lg border border-zinc-800 bg-[#101014]/90 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-500">
          Conversion Run
        </h2>
        <span className="font-mono text-sm font-semibold text-amber-300">
          {String(Math.round(percent)).padStart(3, '0')}%
        </span>
      </div>

      <ProgressPrimitive.Root className="relative h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <ProgressPrimitive.Indicator
          className="h-full rounded-full bg-amber-400 transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${100 - percent}%)` }}
        />
      </ProgressPrimitive.Root>

      <p className="mt-3 truncate text-sm text-zinc-300" title={label}>
        {label}
      </p>

      <div className="mt-5 flex items-center justify-between">
        {STEPS.map((step, idx) => {
          const state =
            idx < activeIdx || stage === 'done'
              ? 'done'
              : idx === activeIdx
                ? 'active'
                : 'wait';
          return (
            <div key={step.key} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[10px] transition-colors',
                    state === 'done' &&
                      'border-emerald-500/60 bg-emerald-500/15 text-emerald-400',
                    state === 'active' &&
                      'border-amber-400/70 bg-amber-400/15 text-amber-300',
                    state === 'wait' && 'border-zinc-800 bg-zinc-900 text-zinc-600',
                  )}
                >
                  {state === 'done' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : state === 'active' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span
                  className={cn(
                    'whitespace-nowrap text-[10px]',
                    state === 'wait' ? 'text-zinc-600' : 'text-zinc-300',
                  )}
                >
                  {step.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'mx-2 mb-5 h-px flex-1 transition-colors',
                    idx < activeIdx || stage === 'done'
                      ? 'bg-emerald-500/50'
                      : 'bg-zinc-800',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
