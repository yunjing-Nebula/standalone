/**
 * 媒体转码服务的全局配置与类型定义。
 * 所有运行期路径、大小限制均从环境变量读取，禁止硬编码。
 */

export type JobMode = 'convert' | 'extract' | 'compress';
export type JobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'error'
  | 'canceled';
export type MediaKind = 'video' | 'audio';
export type Preset = 'original' | 'high' | 'medium' | 'low';

export interface ResolutionOption {
  value: string;
  label: string;
  /** 长边像素高度，0 表示保持原始 */
  height: number;
}

export interface JobOptions {
  mode: JobMode;
  targetFormat: string;
  preset: Preset;
  /** 目标分辨率标识：original / 1080 / 720 / 480 / 360 */
  resolution: string;
  fps: number;
  /** 视频码率 kbps，0 表示由 CRF 控制 */
  videoBitrate: number;
  /** 音频码率 kbps */
  audioBitrate: number;
  /** 采样率 Hz，0 表示保持源 */
  sampleRate: number;
}

export interface ProbeStream {
  codecType: 'video' | 'audio' | 'data' | 'subtitle' | 'attachment';
  codecName: string;
  width?: number;
  height?: number;
  bitRate?: number;
  sampleRate?: number;
  channels?: number;
  frameRate?: number;
}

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
  options: JobOptions;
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

export interface ServerConfig {
  maxFileSizeBytes: number;
  maxConcurrency: number;
  fileTtlMs: number;
  sweepIntervalMs: number;
  ffmpegPath: string;
  ffprobePath: string;
  ffmpegVersion: string;
}

const GB = 1024 * 1024 * 1024;

export const MAX_FILE_SIZE =
  Number(process.env.MEDIA_MAX_FILE_SIZE_MB ?? 500) * 1024 * 1024 ||
  500 * 1024 * 1024;

export const MAX_CONCURRENCY = Number(
  process.env.MEDIA_MAX_CONCURRENCY ?? 2,
);

/** 上传文件与产物的保留时长（毫秒），默认 30 分钟 */
export const FILE_TTL_MS = Number(
  process.env.MEDIA_FILE_TTL_MINUTES ?? 30,
) * 60 * 1000;

export const SWEEP_INTERVAL_MS = Number(
  process.env.MEDIA_SWEEP_INTERVAL_SECONDS ?? 60,
) * 1000;

export const VIDEO_FORMATS = [
  { value: 'mp4', label: 'MP4', kind: 'video' as const },
  { value: 'mov', label: 'MOV', kind: 'video' as const },
  { value: 'mkv', label: 'MKV', kind: 'video' as const },
  { value: 'webm', label: 'WebM', kind: 'video' as const },
  { value: 'avi', label: 'AVI', kind: 'video' as const },
  { value: 'ts', label: 'TS', kind: 'video' as const },
];

export const AUDIO_FORMATS = [
  { value: 'mp3', label: 'MP3', kind: 'audio' as const },
  { value: 'wav', label: 'WAV', kind: 'audio' as const },
  { value: 'aac', label: 'AAC', kind: 'audio' as const },
  { value: 'flac', label: 'FLAC', kind: 'audio' as const },
  { value: 'ogg', label: 'OGG', kind: 'audio' as const },
  { value: 'm4a', label: 'M4A', kind: 'audio' as const },
];

export const ALL_FORMAT_EXTENSIONS: string[] = [
  ...VIDEO_FORMATS.map(f => f.value),
  ...AUDIO_FORMATS.map(f => f.value),
];

/** 可被上传组件接受的常见容器扩展名（用于 input accept 与基础校验） */
export const ACCEPTED_UPLOAD_EXTS = new Set([
  ...ALL_FORMAT_EXTENSIONS,
  'flv',
  'wmv',
  'm4v',
  'mpg',
  'mpeg',
  '3gp',
  'rmvb',
  'rm',
  'vob',
  'ogv',
  'opus',
  'wma',
  'aiff',
  'aif',
  'amr',
]);

export const RESOLUTION_OPTIONS: ResolutionOption[] = [
  { value: 'original', label: '原始分辨率', height: 0 },
  { value: '1080', label: '1080p', height: 1080 },
  { value: '720', label: '720p', height: 720 },
  { value: '480', label: '480p', height: 480 },
  { value: '360', label: '360p', height: 360 },
];

export const PRESET_OPTIONS: {
  value: Preset;
  label: string;
  desc: string;
}[] = [
  { value: 'original', label: '保持', desc: '沿用源质量' },
  { value: 'high', label: '高质量', desc: '低压缩 / 大体积' },
  { value: 'medium', label: '均衡', desc: '体积与质量平衡' },
  { value: 'low', label: '高压缩', desc: '小体积优先' },
];

/**
 * 容器格式 -> 音视频编码器映射。
 * 全部基于部署环境 ffmpeg 6.x 实际可用的编码器（libx264/libx265/libvpx-vp9 等）。
 */
export const CONTAINER_CODECS: Record<
  string,
  { video: string; audio: string; extra?: string[] }
> = {
  mp4: { video: 'libx264', audio: 'aac' },
  mov: { video: 'libx264', audio: 'aac' },
  mkv: { video: 'libx264', audio: 'aac' },
  webm: { video: 'libvpx-vp9', audio: 'libopus', extra: ['-deadline', 'realtime', '-cpu-used', '4'] },
  avi: { video: 'mpeg4', audio: 'libmp3lame' },
  ts: { video: 'libx264', audio: 'aac', extra: ['-bsf:v', 'h264_mp4toannexb'] },
  mp3: { video: '', audio: 'libmp3lame' },
  wav: { video: '', audio: 'pcm_s16le' },
  aac: { video: '', audio: 'aac' },
  flac: { video: '', audio: 'flac' },
  ogg: { video: '', audio: 'libvorbis' },
  m4a: { video: '', audio: 'aac' },
};

/** 预设对应的 CRF（越小质量越高）与音频码率 */
export const PRESET_ENCODING: Record<
  Preset,
  { crf: number; audioBitrate: number; x264Preset: string }
> = {
  original: { crf: 18, audioBitrate: 256, x264Preset: 'medium' },
  high: { crf: 20, audioBitrate: 192, x264Preset: 'medium' },
  medium: { crf: 23, audioBitrate: 128, x264Preset: 'fast' },
  low: { crf: 28, audioBitrate: 96, x264Preset: 'veryfast' },
};

export const COMMON_VIDEO_BITRATES = [0, 8000, 5000, 2500, 1200, 800];
export const COMMON_AUDIO_BITRATES = [320, 256, 192, 128, 96, 64];
export const COMMON_SAMPLE_RATES = [0, 48000, 44100, 32000, 22050, 16000];
export const COMMON_FPS = [0, 60, 30, 25, 24];

/** 服务端运行时文件根目录：默认 <workspace>/.media-data，可通过环境变量覆盖 */
export function getDataRoot(): string {
  return (
    process.env.MEDIA_DATA_ROOT ||
    `${process.env.COZE_WORKSPACE_PATH || process.cwd()}/.media-data`
  );
}

export const SIZE_LIMIT_HINT = `${Math.round(MAX_FILE_SIZE / GB * 10) / 10} GB`;
