import type { MediaKind } from '@/lib/media/types';

/** 浏览器本地正在上传的文件 */
export interface LocalUpload {
  clientId: string;
  file: File;
  kind: MediaKind;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
  serverId?: string;
}
