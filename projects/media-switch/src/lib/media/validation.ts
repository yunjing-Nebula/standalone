/** 转码参数校验：在入队前快速拒绝不支持的组合 */
import {
  ALL_FORMAT_EXTENSIONS,
  CONTAINER_CODECS,
  VIDEO_FORMATS,
  type JobOptions,
  type JobMode,
  type Preset,
  type ProbeInfo,
} from './config';

const VALID_MODES: JobMode[] = ['convert', 'extract', 'compress'];
const VALID_PRESETS: Preset[] = ['original', 'high', 'medium', 'low'];
const VALID_RESOLUTIONS = ['original', '1080', '720', '480', '360'];

export class ValidationError extends Error {
  status = 400;
}

function intField(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new ValidationError(`参数 ${name} 必须是数字`);
  }
  return Math.round(n);
}

/** 解析并校验 POST /api/jobs 的请求体 */
export function parseJobOptions(body: unknown): {
  mode: JobMode;
  targetFormat: string;
  options: JobOptions;
} {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('请求体格式错误');
  }
  const b = body as Record<string, unknown>;

  const mode = String(b.mode ?? 'convert') as JobMode;
  if (!VALID_MODES.includes(mode)) {
    throw new ValidationError('不支持的转换模式');
  }

  const targetFormat = String(b.targetFormat ?? '').toLowerCase().trim();
  if (!ALL_FORMAT_EXTENSIONS.includes(targetFormat)) {
    throw new ValidationError(`不支持的目标格式：${targetFormat || '空'}`);
  }
  if (!CONTAINER_CODECS[targetFormat]) {
    throw new ValidationError(`目标格式 ${targetFormat} 缺少编码器配置`);
  }

  const preset = String(b.preset ?? 'medium') as Preset;
  if (!VALID_PRESETS.includes(preset)) {
    throw new ValidationError('无效的质量预设');
  }

  const resolution = String(b.resolution ?? 'original');
  if (!VALID_RESOLUTIONS.includes(resolution)) {
    throw new ValidationError('无效的分辨率选项');
  }

  const fps = intField(b.fps ?? 0, 'fps');
  const videoBitrate = intField(b.videoBitrate ?? 0, 'videoBitrate');
  const audioBitrate = intField(b.audioBitrate ?? 0, 'audioBitrate');
  const sampleRate = intField(b.sampleRate ?? 0, 'sampleRate');

  if (fps < 0 || fps > 240) throw new ValidationError('帧率取值范围 0-240');
  if (videoBitrate < 0 || videoBitrate > 100000) {
    throw new ValidationError('视频码率超出允许范围');
  }
  if (audioBitrate < 0 || audioBitrate > 1024) {
    throw new ValidationError('音频码率取值范围 0-1024 kbps');
  }
  if (
    sampleRate !== 0 &&
    ![8000, 16000, 22050, 32000, 44100, 48000].includes(sampleRate)
  ) {
    throw new ValidationError('不支持的采样率');
  }

  return {
    mode,
    targetFormat,
    options: {
      mode,
      targetFormat,
      preset,
      resolution,
      fps,
      videoBitrate,
      audioBitrate,
      sampleRate,
    },
  };
}

/** 结合源文件探测信息做业务级校验 */
export function validateAgainstSource(
  options: JobOptions,
  probe: ProbeInfo | null,
): void {
  const isAudioTarget = !CONTAINER_CODECS[options.targetFormat].video;
  const isVideoTarget = VIDEO_FORMATS.some(
    f => f.value === options.targetFormat,
  );

  if (options.mode === 'extract' && !isAudioTarget) {
    throw new ValidationError('提取音频模式的目标格式必须是音频格式');
  }

  if (!probe) {
    throw new ValidationError('源文件信息缺失，请重新上传');
  }

  if (!probe.hasVideo && isVideoTarget && options.mode !== 'extract') {
    throw new ValidationError(
      '源文件是纯音频，无法转为视频格式，请选择音频目标格式',
    );
  }

  if (!probe.hasAudio && (isAudioTarget || options.mode === 'extract')) {
    throw new ValidationError('源文件中不包含音频轨，无法提取或转音频');
  }

  if (!isAudioTarget && !probe.hasVideo && !probe.hasAudio) {
    throw new ValidationError('源文件没有可用的媒体流');
  }
}
