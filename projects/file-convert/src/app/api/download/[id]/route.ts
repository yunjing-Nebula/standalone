import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getJobArtifact } from '@/lib/convert/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  const artifact = await getJobArtifact(id);
  if (!artifact || artifact.state.status !== 'done' || !artifact.state.result) {
    return NextResponse.json(
      { error: '文件不存在、转换未完成或已过期' },
      { status: 404 },
    );
  }
  try {
    const data = await readFile(artifact.outputPath);
    const filename = encodeURIComponent(artifact.state.result.filename);
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': artifact.state.result.mime,
        'Content-Length': String(data.length),
        'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: '输出文件已被清理，请重新转换' }, { status: 410 });
  }
}
