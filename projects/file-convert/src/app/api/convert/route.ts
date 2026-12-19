import { NextResponse } from 'next/server';
import { createJob } from '@/lib/convert/jobs';
import { FORMATS } from '@/lib/convert/formats';
import type { FormatId } from '@/lib/convert/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30MB

function isFormatId(value: string): value is FormatId {
  return value in FORMATS;
}

export async function POST(request: Request): Promise<NextResponse> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: '请求格式错误，需要 multipart/form-data 上传' }, { status: 400 });
  }

  const file = form.get('file');
  const target = String(form.get('target') ?? '').toLowerCase();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: '缺少上传文件（字段名应为 file）' }, { status: 400 });
  }
  if (!target) {
    return NextResponse.json({ error: '缺少目标格式（字段名应为 target）' }, { status: 400 });
  }
  if (!isFormatId(target)) {
    return NextResponse.json(
      { error: `不支持的目标格式：${target}。支持：${Object.keys(FORMATS).join(', ')}` },
      { status: 400 },
    );
  }
  if (file.size === 0) {
    return NextResponse.json({ error: '上传文件为空' }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: `文件过大（${(file.size / 1024 / 1024).toFixed(1)}MB），单文件上限 30MB` },
      { status: 413 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const job = await createJob({
      buffer,
      originalName: file.name,
      target,
    });
    return NextResponse.json({ id: job.id });
  } catch (err) {
    console.error('[api/convert] create job failed:', err);
    return NextResponse.json({ error: '服务器繁忙，请稍后重试' }, { status: 500 });
  }
}
