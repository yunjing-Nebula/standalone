import { NextResponse } from 'next/server';
import { readState } from '@/lib/convert/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext): Promise<NextResponse> {
  const { id } = await context.params;
  const state = await readState(id);
  if (!state) {
    return NextResponse.json(
      { error: '任务不存在或已过期（结果仅保留 15 分钟）' },
      { status: 404 },
    );
  }
  return NextResponse.json(state);
}
