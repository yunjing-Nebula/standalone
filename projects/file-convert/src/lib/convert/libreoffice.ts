import { execFile } from 'child_process';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const TIMEOUT_MS = 120_000;

let cachedBin: string | null | undefined;
let queue: Promise<unknown> = Promise.resolve();

export async function hasLibreOffice(): Promise<boolean> {
  if (cachedBin !== undefined) return cachedBin !== null;
  const candidates = ['soffice', 'libreoffice', '/usr/bin/soffice'];
  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ['--version'], { timeout: 8000 });
      cachedBin = bin;
      return true;
    } catch {
      /* try next */
    }
  }
  cachedBin = null;
  return false;
}

/**
 * 调用 LibreOffice 转换单个文件。
 * 全局串行执行，避免多进程同时初始化 user profile 导致锁冲突。
 */
export async function libreConvert(
  input: Buffer,
  inputName: string,
  outFilter: string,
  outExt: string,
): Promise<Buffer> {
  const run = async (): Promise<Buffer> => {
    if (!(await hasLibreOffice())) {
      throw new Error('LibreOffice 不可用');
    }
    const dir = await mkdtemp(path.join(os.tmpdir(), 'lo-run-'));
    const profileDir = await mkdtemp(path.join(os.tmpdir(), 'lo-profile-'));
    const inPath = path.join(dir, inputName);
    try {
      await writeFile(inPath, input);
      const args = [
        '--headless',
        '--norestore',
        '--nolockcheck',
        '--nodefault',
        // LibreOffice 24 已移除 --user-installation，须用 -env: 引导变量指定独立 profile，
        // 避免并发实例共用默认 profile 时的锁冲突；file:// 后需跟绝对路径（三个斜杠）
        `-env:UserInstallation=file://${profileDir}`,
        '--convert-to',
        outFilter,
        '--outdir',
        dir,
        inPath,
      ];
      await execFileAsync(cachedBin as string, args, { timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 });
      // LibreOffice 输出名与输入同名，仅扩展名变化
      const produced = path.join(dir, inputName.replace(/\.[^.]+$/, '') + `.${outExt}`);
      return await readFile(produced);
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(profileDir, { recursive: true, force: true });
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

/** 旧版 .doc → docx / .xls → xlsx 预处理 */
export async function upgradeLegacy(input: Buffer, ext: 'doc' | 'xls'): Promise<Buffer> {
  const outFilter = ext === 'doc' ? 'docx:MS Word 2007 XML' : 'xlsx:Calc MS Excel 2007 XML';
  const outExt = ext === 'doc' ? 'docx' : 'xlsx';
  return libreConvert(input, `input.${ext}`, outFilter, outExt);
}
