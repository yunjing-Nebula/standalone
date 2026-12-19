import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ForgeConvert · 精密文件转换台',
  description:
    '在线文件格式转换：PDF ↔ Word、Word ↔ Excel、PDF ↔ Excel、Excel ↔ CSV/JSON，并支持 TXT、HTML、Markdown 互转。服务端转换，浏览器即传即用。',
  keywords: [
    '文件转换',
    'PDF转Word',
    'Word转PDF',
    'Excel转CSV',
    'PDF转Excel',
    'JSON转Excel',
    'Markdown转换',
    'ForgeConvert',
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
