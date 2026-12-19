/** 前端使用的媒体类型（与后端 wire 结构对应） */

export type JobMode = 'convert' | 'extract' | 'compress';
export type JobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'error'
  | 'canceled';
export type MediaKind = 'video' | 'audio';
export type Preset = 'original' | 'high' | 'medium' | 'low';

export interface ProbeInfo {
  durationSec: number;
  formatName: string;
  sizeBytes: number;
  bitRate: number;
  hasVideo: boolean;
  hasAudio: boolean;
  video?: {
    codec: string;
    width: number;
    height: number;
    frameRate: number;
    bitRate: number;
  };
  audio?: {
    codec: string;
    sampleRate: number;
    channels: number;
    bitRate: number;
  };
}

export interface UploadedFile {
  id: string;
  originalName: string;
  ext: string;
  sizeBytes: number;
  mimeType: string;
  kind: MediaKind;
  path: string;
  probe: ProbeInfo | null;
  createdAt: number;
  expireAt: number;
}

export interface ProgressStats {
  percent: number;
  fps: number;
  speed: number;
  bitrateKbps: number;
  outTimeSec: number;
}

export interface ConvertJob {
  id: string;
  fileId: string;
  fileName: string;
  options: {
    mode: JobMode;
    targetFormat: string;
    preset: Preset;
    resolution: string;
    fps: number;
    videoBitrate: number;
    audioBitrate: number;
    sampleRate: number;
  };
  status: JobStatus;
  progress: ProgressStats;
  outputPath: string | null;
  outputName: string | null;
  outputSize: number;
  error: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  expireAt: number | null;
}

export interface QueueStats {
  total: number;
  queued: number;
  processing: number;
  completed: number;
  error: number;
  canceled: number;
  activeWorkers: number;
  maxConcurrency: number;
}

export interface FormatOption {
  value: string;
  label: string;
  kind: MediaKind;
}

export interface PresetOption {
  value: Preset;
  label: string;
  desc: string;
}

export interface ResolutionOption {
  value: string;
  label: string;
  height: number;
}

export interface ServerConfig {
  ffmpeg: { available: boolean; version: string };
  limits: {
    maxFileSizeBytes: number;
    maxConcurrency: number;
    fileTtlMinutes: number;
  };
  formats: {
    video: FormatOption[];
    audio: FormatOption[];
  };
  presets: PresetOption[];
  resolutions: ResolutionOption[];
  ranges: {
    videoBitrates: number[];
    audioBitrates: number[];
    sampleRates: number[];
    fps: number[];
  };
  state: {
    files: UploadedFile[];
    jobs: ConvertJob[];
    stats: QueueStats;
  };
}

export interface Snapshot {
  jobs: ConvertJob[];
  files: UploadedFile[];
  stats: QueueStats;
}
