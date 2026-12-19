import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/sonner';

export const metadata: Metadata = {
  title: 'MediaForge · 音视频转码工作台',
  description:
    '浏览器端音视频格式转换、视频提取音频、压缩调参与批量处理工作台，基于 ffmpeg 的专业转码引擎。',
  keywords: [
    '视频转换',
    '音频转换',
    'ffmpeg',
    'MP4 转 MP3',
    '视频压缩',
    '批量转码',
    'MediaForge',
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="antialiased">
        {children}
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            style: {
              background: '#171a1f',
              border: '1px solid rgb(255 255 255 / 10%)',
              color: '#e6e8ec',
            },
          }}
        />
      </body>
    </html>
  );
}
