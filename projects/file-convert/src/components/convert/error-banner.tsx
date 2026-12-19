'use client';

import { AlertTriangle, X } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onDismiss: () => void;
}

export function ErrorBanner({ message, onDismiss }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rise-in flex items-start gap-3 rounded-lg border border-rose-500/30 bg-rose-500/[0.07] p-4"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-rose-300">转换失败</p>
        <p className="mt-1 break-words text-sm leading-relaxed text-rose-200/80">{message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="关闭错误提示"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-rose-400/70 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
