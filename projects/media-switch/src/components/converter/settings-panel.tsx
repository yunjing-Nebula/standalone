'use client';

import {
  ArrowLeftRight,
  ChevronDown,
  FileAudio,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  FormatOption,
  JobMode,
  Preset,
  PresetOption,
  ResolutionOption,
  UploadedFile,
} from '@/lib/media/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';

export interface SettingsState {
  mode: JobMode;
  targetFormat: string;
  preset: Preset;
  resolution: string;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
  sampleRate: number;
}

interface SettingsPanelProps {
  settings: SettingsState;
  onChange: (patch: Partial<SettingsState>) => void;
  videoFormats: FormatOption[];
  audioFormats: FormatOption[];
  presets: PresetOption[];
  resolutions: ResolutionOption[];
  ranges: {
    videoBitrates: number[];
    audioBitrates: number[];
    sampleRates: number[];
    fps: number[];
  };
  files: UploadedFile[];
  selectedIds: Set<string>;
  advancedOpen: boolean;
  onAdvancedOpenChange: (open: boolean) => void;
}

const MODE_TABS: {
  value: JobMode;
  label: string;
  icon: typeof Video;
}[] = [
  { value: 'convert', label: '格式互转', icon: ArrowLeftRight },
  { value: 'extract', label: '提取音频', icon: FileAudio },
  { value: 'compress', label: '视频压缩', icon: Video },
];

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </span>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; desc?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/8 bg-black/20 p-1">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          title={opt.desc}
          className={cn(
            'rounded-md px-2 py-1.5 text-xs font-medium transition-colors duration-150',
            value === opt.value
              ? 'bg-signal text-signal-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-white/6 hover:text-foreground',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPanel({
  settings,
  onChange,
  videoFormats,
  audioFormats,
  presets,
  resolutions,
  ranges,
  files,
  selectedIds,
  advancedOpen,
  onAdvancedOpenChange,
}: SettingsPanelProps) {
  const isAudioTarget = audioFormats.some(f => f.value === settings.targetFormat);
  const selectedFiles = files.filter(f => selectedIds.has(f.id));
  const hasVideoSource =
    selectedFiles.length > 0 && selectedFiles.some(f => f.kind === 'video');
  // 未选择文件时默认按视频源展示全部参数
  const assumeVideo = selectedFiles.length === 0 || hasVideoSource;
  const showVideoParams =
    settings.mode !== 'extract' && !isAudioTarget && assumeVideo;
  const showAudioParams = isAudioTarget || settings.mode === 'extract';

  const formats =
    settings.mode === 'extract'
      ? audioFormats
      : showVideoParams
        ? [...videoFormats, ...audioFormats]
        : audioFormats;

  return (
    <div className="space-y-5">
      {/* 模式 */}
      <div>
        <FieldLabel>处理模式</FieldLabel>
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/8 bg-black/20 p-1">
          {MODE_TABS.map(tab => {
            const Icon = tab.icon;
            const active = settings.mode === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  const nextMode = tab.value;
                  const patch: Partial<SettingsState> = { mode: nextMode };
                  if (nextMode === 'extract' && !isAudioTarget) {
                    patch.targetFormat = 'mp3';
                  }
                  if (nextMode === 'compress' && isAudioTarget) {
                    patch.targetFormat = 'mp4';
                  }
                  onChange(patch);
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors duration-150',
                  active
                    ? 'bg-signal text-signal-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-white/6 hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 目标格式 */}
      <div>
        <FieldLabel>
          {settings.mode === 'extract' ? '输出音频格式' : '目标格式'}
        </FieldLabel>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {formats.map(fmt => {
            const active = settings.targetFormat === fmt.value;
            return (
              <button
                key={fmt.value}
                type="button"
                onClick={() => onChange({ targetFormat: fmt.value })}
                className={cn(
                  'relative rounded-lg border px-2 py-2.5 text-center transition-all duration-150',
                  active
                    ? 'border-signal/70 bg-signal/10 text-signal'
                    : 'border-white/8 bg-white/[0.02] text-muted-foreground hover:border-white/20 hover:text-foreground',
                )}
              >
                <span className="tabular block text-sm font-semibold">
                  {fmt.label}
                </span>
                <span className="mt-0.5 block text-[10px] opacity-70">
                  {fmt.kind === 'video' ? '视频' : '音频'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 质量预设（视频才有意义） */}
      {!showAudioParams && (
        <div>
          <FieldLabel>质量预设</FieldLabel>
          <Segmented<Preset>
            options={presets.map(p => ({ value: p.value, label: p.label, desc: p.desc }))}
            value={settings.preset}
            onChange={v => onChange({ preset: v })}
          />
        </div>
      )}

      {/* 高级参数 */}
      <div className="rounded-lg border border-white/8 bg-black/15">
        <button
          type="button"
          onClick={() => onAdvancedOpenChange(!advancedOpen)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left"
          aria-expanded={advancedOpen}
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5 text-signal" />
            编码参数
            <span className="text-[10px] font-normal text-muted-foreground">
              {advancedOpen ? '' : summaryOf(settings, showVideoParams, showAudioParams)}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-muted-foreground transition-transform duration-200',
              advancedOpen && 'rotate-180',
            )}
          />
        </button>

        {advancedOpen && (
          <div className="space-y-4 border-t border-white/8 px-3 py-3.5">
            {showVideoParams && (
              <>
                <div>
                  <FieldLabel>分辨率</FieldLabel>
                  <Select
                    value={settings.resolution}
                    onValueChange={v => onChange({ resolution: v })}
                  >
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue placeholder="选择分辨率" />
                    </SelectTrigger>
                    <SelectContent>
                      {resolutions.map(r => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                          {r.height > 0 && (
                            <span className="tabular ml-2 text-[10px] text-muted-foreground">
                              ≤{r.height}px
                            </span>
                          )}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel>视频码率</FieldLabel>
                    <Select
                      value={String(settings.videoBitrate)}
                      onValueChange={v => onChange({ videoBitrate: Number(v) })}
                    >
                      <SelectTrigger className="h-9 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ranges.videoBitrates.map(b => (
                          <SelectItem key={b} value={String(b)}>
                            {b === 0 ? 'CRF 自动' : `${b} kbps`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel>帧率</FieldLabel>
                    <Select
                      value={String(settings.fps)}
                      onValueChange={v => onChange({ fps: Number(v) })}
                    >
                      <SelectTrigger className="h-9 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ranges.fps.map(f => (
                          <SelectItem key={f} value={String(f)}>
                            {f === 0 ? '保持源帧率' : `${f} fps`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>音频码率</FieldLabel>
                <Select
                  value={String(settings.audioBitrate)}
                  onValueChange={v => onChange({ audioBitrate: Number(v) })}
                >
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ranges.audioBitrates.map(b => (
                      <SelectItem key={b} value={String(b)}>
                        {b === 192 ? '192 kbps（默认）' : `${b} kbps`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <FieldLabel>采样率</FieldLabel>
                <Select
                  value={String(settings.sampleRate)}
                  onValueChange={v => onChange({ sampleRate: Number(v) })}
                >
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ranges.sampleRates.map(s => (
                      <SelectItem key={s} value={String(s)}>
                        {s === 0
                          ? '保持源采样率'
                          : s >= 1000
                            ? `${s / 1000} kHz`
                            : `${s} Hz`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showAudioParams && settings.targetFormat === 'mp3' && (
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <Checkbox checked disabled className="opacity-60" />
                提取模式将丢弃视频轨（-vn），仅保留音频流
              </label>
            )}
            {showVideoParams && settings.resolution !== 'original' && (
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                缩放仅在目标分辨率小于源分辨率时生效，宽高比保持不变，自动补齐为偶数像素。
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function summaryOf(
  s: SettingsState,
  showVideo: boolean,
  showAudio: boolean,
): string {
  const parts: string[] = [];
  if (showVideo) {
    parts.push(s.resolution === 'original' ? '原始分辨率' : `${s.resolution}p`);
    parts.push(s.videoBitrate ? `${s.videoBitrate}kbps` : 'CRF');
    parts.push(s.fps ? `${s.fps}fps` : '源帧率');
  }
  if (showAudio) {
    parts.push(`${s.audioBitrate}kbps`);
    if (s.sampleRate) parts.push(`${s.sampleRate / 1000}kHz`);
  }
  return parts.join(' · ');
}
