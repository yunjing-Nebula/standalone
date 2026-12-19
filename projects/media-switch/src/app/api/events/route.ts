import { queueEmitter, getQueueStats } from '@/lib/media/queue';
import { listJobs, listFiles } from '@/lib/media/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * SSE：任务 / 文件状态变化时推送全量快照（payload 很小，简单可靠）。
 * 每 25s 发送心跳注释，防止代理断开；客户端断开时释放订阅与定时器。
 */
export async function GET(): Promise<Response> {
  const encoder = new TextEncoder();
  let cleanup: () => void = () => undefined;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const send = (): void => {
        if (closed) return;
        const payload = JSON.stringify({
          jobs: listJobs(),
          files: listFiles(),
          stats: getQueueStats(),
        });
        controller.enqueue(
          encoder.encode(`event: update\ndata: ${payload}\n\n`),
        );
      };

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          cleanup();
        }
      }, 25_000);
      heartbeat.unref?.();

      cleanup = (): void => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        queueEmitter.removeEventListener('update', onChange);
        queueEmitter.removeEventListener('enqueue', onChange);
        queueEmitter.removeEventListener('stats', onChange);
        try {
          controller.close();
        } catch {
          // 已关闭则忽略
        }
      };

      const onChange = (): void => {
        try {
          send();
        } catch {
          cleanup();
        }
      };

      queueEmitter.addEventListener('update', onChange);
      queueEmitter.addEventListener('enqueue', onChange);
      queueEmitter.addEventListener('stats', onChange);

      // 连接建立立即推一帧
      send();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
