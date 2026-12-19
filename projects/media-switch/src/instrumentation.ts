/**
 * Next.js 服务端启动钩子（Node runtime）：
 * 初始化临时目录、启动 TTL 清理器、探测 ffmpeg 可用性。
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { bootstrapMediaService } = await import('@/lib/media/bootstrap');
    await bootstrapMediaService();
  }
}
