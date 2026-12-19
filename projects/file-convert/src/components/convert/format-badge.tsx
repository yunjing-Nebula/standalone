import { cn } from '@/lib/utils';
import { FORMATS } from '@/lib/convert/formats';
import type { FormatId } from '@/lib/convert/types';

interface FormatBadgeProps {
  format: FormatId;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'zinc' | 'amber' | 'muted';
  className?: string;
}

const SIZES = {
  sm: 'h-6 px-1.5 text-[10px]',
  md: 'h-8 px-2 text-xs',
  lg: 'h-10 px-3 text-sm',
};

const TONES = {
  zinc: 'bg-zinc-800/80 text-zinc-200 border-zinc-700',
  amber: 'bg-amber-400/15 text-amber-300 border-amber-400/40',
  muted: 'bg-zinc-900/60 text-zinc-500 border-zinc-800',
};

export function FormatBadge({ format, size = 'md', tone = 'zinc', className }: FormatBadgeProps) {
  const meta = FORMATS[format];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md border font-mono font-semibold tracking-wider',
        SIZES[size],
        TONES[tone],
        className,
      )}
      title={meta.label}
    >
      {meta.badge}
    </span>
  );
}
