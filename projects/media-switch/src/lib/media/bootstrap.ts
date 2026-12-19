import { prepareDataDirs, startCleanupSweeper } from './cleanup';
import { getFfmpegVersion, FFMPEG_PATH, FFPROBE_PATH } from './ffmpeg';
import { resetTransientState } from './queue';

let bootstrapped = false;

export interface BootInfo {
  ffmpegVersion: string;
}

export async function bootstrapMediaService(): Promise<BootInfo> {
  if (bootstrapped) return { ffmpegVersion: await getFfmpegVersion() };
  bootstrapped = true;

  // 进程启动时终止可能残留的转码状态（新进程内存为空，仅作保险）
  resetTransientState();
  await prepareDataDirs();
  startCleanupSweeper();

  const version = await getFfmpegVersion();
  if (version === 'unavailable') {
    console.error(
      `[media] 未找到 ffmpeg（${FFMPEG_PATH} / ${FFPROBE_PATH}），转码功能将不可用`,
    );
  } else {
    console.log(`[media] ffmpeg ${version} 就绪，临时目录清理器已启动`);
  }
  return { ffmpegVersion: version };
}
