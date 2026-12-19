import { NextResponse } from 'next/server';
import { hasLibreOffice } from '@/lib/convert/libreoffice';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const libreoffice = await hasLibreOffice().catch(() => false);
  return NextResponse.json(
    { ok: true, engines: { libreoffice, pdfjs: true, sheetjs: true } },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
