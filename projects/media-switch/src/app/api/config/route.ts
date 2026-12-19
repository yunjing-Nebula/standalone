import { NextRequest } from 'next/server';
import {
  AUDIO_FORMATS,
  COMMON_AUDIO_BITRATES,
  COMMON_FPS,
  COMMON_SAMPLE_RATES,
  COMMON_VIDEO_BITRATES,
  FILE_TTL_MS,
  MAX_CONCURRENCY,
  MAX_FILE_SIZE,
  PRESET_OPTIONS,
  RESOLUTION_OPTIONS,
  VIDEO_FORMATS,
} from '@/lib/media/config';
import { getFfmpegVersion } from '@/lib/media/ffmpeg';
import { getQueueStats } from '@/lib/media/queue';
import { listFiles, listJobs } from '@/lib/media/store';
import { jsonOk } from '@/lib/media/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 客户端启动配置：支持的格式、预设、限制以及 ffmpeg 状态 */
export async function GET(_req: NextRequest): Promise<Response> {
  const ffmpegVersion = await getFfmpegVersion();
  return jsonOk({
    ffmpeg: {
      available: ffmpegVersion !== 'unavailable',
      version: ffmpegVersion,
    },
    limits: {
      maxFileSizeBytes: MAX_FILE_SIZE,
      maxConcurrency: MAX_CONCURRENCY,
      fileTtlMinutes: Math.round(FILE_TTL_MS / 60000),
    },
    formats: {
      video: VIDEO_FORMATS,
      audio: AUDIO_FORMATS,
    },
    presets: PRESET_OPTIONS,
    resolutions: RESOLUTION_OPTIONS,
    ranges: {
      videoBitrates: COMMON_VIDEO_BITRATES,
      audioBitrates: COMMON_AUDIO_BITRATES,
      sampleRates: COMMON_SAMPLE_RATES,
      fps: COMMON_FPS,
    },
    state: {
      files: listFiles(),
      jobs: listJobs(),
      stats: getQueueStats(),
    },
  });
}
