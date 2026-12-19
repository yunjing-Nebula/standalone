/**
 * ffmpeg / ffprobe 的直接 spawn 封装。
 * - 使用 -progress pipe:1 输出机读进度（out_time_ms / fps / speed / bitrate）
 * - stderr 保留尾部日志用于错误诊断
 * - 支持 AbortController 取消（先 SIGTERM，超时 SIGKILL）
 */
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  CONTAINER_CODECS,
  PRESET_ENCODING,
  type JobOptions,
  type ProbeInfo,
  type ProbeStream,
  type ProgressStats,
} from './config';

const execFileAsync = promisify(execFile);

export const FFMPEG_PATH = process.env.FFMPEG_PATH || 'ffmpeg';
export const FFPROBE_PATH = process.env.FFPROBE_PATH || 'ffprobe';

export async function getFfmpegVersion(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(FFMPEG_PATH, ['-version']);
    const firstLine = stdout.split('\n')[0] ?? '';
    return firstLine.replace(/^ffmpeg version\s+/i, '').split(' ')[0] || 'unknown';
  } catch {
    return 'unavailable';
  }
}

interface RawProbe {
  format?: {
    format_name?: string;
    duration?: string;
    size?: string;
    bit_rate?: string;
  };
  streams?: Array<Record<string, unknown>>;
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseFrameRate(rate: unknown): number {
  if (typeof rate !== 'string' || !rate.includes('/')) return 0;
  const [num, den] = rate.split('/').map(Number);
  if (!num || !den) return 0;
  return Math.round((num / den) * 100) / 100;
}

/** 使用 ffprobe 探测媒体信息；无法解析时抛出错误（上传时用于拒绝损坏文件） */
export async function probeMedia(filePath: string): Promise<ProbeInfo> {
  const args = [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ];

  const raw: RawProbe = await new Promise((resolve, reject) => {
    execFile(
      FFPROBE_PATH,
      args,
      { maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(
            new Error(
              `ffprobe 无法解析该文件：${stderr?.toString().trim() || error.message}`,
            ),
          );
          return;
        }
        try {
          resolve(JSON.parse(stdout.toString()) as RawProbe);
        } catch {
          reject(new Error('ffprobe 输出解析失败，文件可能已损坏'));
        }
      },
    );
  });

  const streams: ProbeStream[] = (raw.streams ?? []).map(s => {
    const codecType = String(s.codec_type ?? 'data') as ProbeStream['codecType'];
    return {
      codecType,
      codecName: String(s.codec_name ?? 'unknown'),
      width: codecType === 'video' ? toNumber(s.width) : undefined,
      height: codecType === 'video' ? toNumber(s.height) : undefined,
      bitRate: toNumber(s.bit_rate),
      sampleRate:
        codecType === 'audio' ? toNumber(s.sample_rate) : undefined,
      channels: codecType === 'audio' ? toNumber(s.channels) : undefined,
      frameRate:
        codecType === 'video'
          ? parseFrameRate(s.avg_frame_rate ?? s.r_frame_rate)
          : undefined,
    };
  });

  const videoStream = streams.find(s => s.codecType === 'video');
  const audioStream = streams.find(s => s.codecType === 'audio');
  const durationSec = Number(raw.format?.duration ?? 0);

  if (!videoStream && !audioStream) {
    throw new Error('文件中未检测到任何视频或音频流，可能不是有效的媒体文件');
  }

  return {
    durationSec,
    formatName: raw.format?.format_name ?? '',
    sizeBytes: toNumber(raw.format?.size),
    bitRate: toNumber(raw.format?.bit_rate),
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    video: videoStream
      ? {
          codec: videoStream.codecName,
          width: videoStream.width ?? 0,
          height: videoStream.height ?? 0,
          frameRate: videoStream.frameRate ?? 0,
          bitRate: videoStream.bitRate ?? 0,
        }
      : undefined,
    audio: audioStream
      ? {
          codec: audioStream.codecName,
          sampleRate: audioStream.sampleRate ?? 0,
          channels: audioStream.channels ?? 0,
          bitRate: audioStream.bitRate ?? 0,
        }
      : undefined,
  };
}

/** 构建 ffmpeg 输出参数 */
export function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  options: JobOptions,
  probe: ProbeInfo | null,
): string[] {
  const codecSpec = CONTAINER_CODECS[options.targetFormat];
  if (!codecSpec) {
    throw new Error(`不支持的目标格式：${options.targetFormat}`);
  }

  const args: string[] = ['-y', '-hide_banner', '-nostdin', '-i', inputPath];
  const isAudioOnly = !codecSpec.video;
  const presetConf = PRESET_ENCODING[options.preset] ?? PRESET_ENCODING.medium;

  if (isAudioOnly) {
    // ---- 纯音频输出：音频格式互转 / 视频提取音频 ----
    args.push('-vn', '-c:a', codecSpec.audio);

    // 有损编码器支持码率；WAV/FLAC 为无损，忽略码率设置
    const lossy = ['mp3', 'aac', 'ogg', 'm4a'].includes(options.targetFormat);
    const abr = options.audioBitrate || presetConf.audioBitrate;
    if (lossy && abr > 0) {
      args.push('-b:a', `${abr}k`);
    }
    if (options.sampleRate > 0) {
      args.push('-ar', String(options.sampleRate));
    }
    if (options.targetFormat === 'mp3') {
      args.push('-id3v2_version', '3');
    }
  } else {
    // ---- 视频输出 ----
    if (probe?.hasVideo) {
      args.push('-c:v', codecSpec.video);

      // 分辨率缩放（仅缩小不放大），-2 保证宽度为偶数（编码器要求）
      if (options.resolution !== 'original' && probe.video) {
        const targetHeight = Number(options.resolution);
        if (targetHeight > 0 && targetHeight < probe.video.height) {
          const vf =
            `scale=-2:'min(${targetHeight},ih)'` +
            `:flags=lanczos`;
          args.push('-vf', vf);
        }
      }

      // 码率模式：显式视频码率优先；否则走 CRF
      if (options.videoBitrate > 0) {
        args.push(
          '-b:v',
          `${options.videoBitrate}k`,
          '-maxrate',
          `${Math.round(options.videoBitrate * 1.5)}k`,
          '-bufsize',
          `${options.videoBitrate * 2}k`,
        );
      } else {
        const crf = options.preset === 'original' ? 18 : presetConf.crf;
        if (codecSpec.video === 'libx264') {
          args.push('-crf', String(crf), '-preset', presetConf.x264Preset);
        } else if (codecSpec.video === 'libvpx-vp9') {
          args.push('-crf', String(crf + 5), '-b:v', '0');
        } else if (codecSpec.video === 'mpeg4') {
          // AVI 的 mpeg4 不支持 CRF，用码率兜底
          args.push('-q:v', String(Math.min(31, presetConf.crf)));
        }
      }

      if (options.fps > 0) {
        args.push('-r', String(options.fps));
      }

      if (codecSpec.extra) {
        args.push(...codecSpec.extra);
      }

      // 快速启动（MP4 系容器）
      if (['mp4', 'm4a', 'mov'].includes(options.targetFormat)) {
        args.push('-movflags', '+faststart');
      }
    } else {
      // 源没有视频流（纯音频转视频容器），不生成视频轨
      args.push('-vn');
    }

    // 音频轨
    if (probe?.hasAudio) {
      args.push('-c:a', codecSpec.audio);
      const abr = options.audioBitrate || presetConf.audioBitrate;
      if (abr > 0) args.push('-b:a', `${abr}k`);
      if (options.sampleRate > 0) args.push('-ar', String(options.sampleRate));
    } else {
      args.push('-an');
    }
  }

  args.push('-progress', 'pipe:1', '-nostats', outputPath);
  return args;
}

const EMPTY_PROGRESS: ProgressStats = {
  percent: 0,
  fps: 0,
  speed: 0,
  bitrateKbps: 0,
  outTimeSec: 0,
};

export interface RunResult {
  outputPath: string;
}

/**
 * 执行转码。
 * @param onProgress 进度回调（节流到 ~250ms）
 * @param signal AbortSignal，abort 时终止 ffmpeg 进程
 */
export function runFfmpeg(params: {
  inputPath: string;
  outputPath: string;
  options: JobOptions;
  probe: ProbeInfo | null;
  signal: AbortSignal;
  onProgress: (stats: ProgressStats) => void;
}): Promise<RunResult> {
  const { inputPath, outputPath, options, probe, signal, onProgress } = params;
  const args = buildFfmpegArgs(inputPath, outputPath, options, probe);
  const durationSec = probe?.durationSec ?? 0;

  return new Promise<RunResult>((resolve, reject) => {
    const child = spawn(FFMPEG_PATH, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let settled = false;
    let stderrTail = '';
    let lastEmit = 0;
    let current: ProgressStats = { ...EMPTY_PROGRESS };

    const killChild = (): void => {
      if (child.killed || child.exitCode !== null) return;
      child.kill('SIGTERM');
      setTimeout(() => {
        if (child.exitCode === null) child.kill('SIGKILL');
      }, 2000).unref();
    };

    const onAbort = (): void => {
      killChild();
    };
    if (signal.aborted) {
      killChild();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split('\n')) {
        const idx = line.indexOf('=');
        if (idx <= 0) continue;
        const key = line.slice(0, idx).trim();
        const value = line.slice(idx + 1).trim();
        if (key === 'out_time_ms' || key === 'out_time_us') {
          // ffmpeg 进度输出中 out_time_ms 与 out_time_us 均为微秒
          current.outTimeSec = Number(value) / 1_000_000 || 0;
          if (durationSec > 0) {
            current.percent = Math.min(
              99,
              Math.max(0, (current.outTimeSec / durationSec) * 100),
            );
          }
        } else if (key === 'fps') {
          current.fps = Number(value) || 0;
        } else if (key === 'speed') {
          current.speed = Number(value.replace('x', '')) || 0;
        } else if (key === 'bitrate') {
          current.bitrateKbps = Number(value.replace('kbits/s', '').trim()) || 0;
        } else if (key === 'progress' && value === 'end') {
          current.percent = 100;
        }

        const now = Date.now();
        if (now - lastEmit > 250 || current.percent === 100) {
          lastEmit = now;
          onProgress({ ...current });
        }
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-4000);
    });

    child.on('error', err => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      reject(err);
    });

    child.on('close', code => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);

      if (signal.aborted || code === null) {
        reject(new Error('TRANSCODE_CANCELED'));
        return;
      }
      if (code === 0) {
        onProgress({ ...current, percent: 100 });
        resolve({ outputPath });
      } else {
        const tail = stderrTail
          .split('\n')
          .filter(Boolean)
          .slice(-6)
          .join(' ')
          .trim();
        reject(
          new Error(
            `ffmpeg 退出码 ${code}${tail ? `：${tail}` : '，转码失败'}`,
          ),
        );
      }
    });
  });
}
