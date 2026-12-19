#!/usr/bin/env node
/**
 * 一键启动 Nebula Hub 及全部子服务：
 *   - Hub 门户             :8088（可被 HUB_PORT 覆盖）
 *   - ForgeConvert         :5001（Next.js 自定义服务器，生产模式）
 *   - MediaForge           :5003（Next.js 自定义服务器 + 本地 ffmpeg/ffprobe）
 *
 * 用法：node scripts/start-all.mjs   （或 pnpm start）
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECTS = path.join(ROOT, 'projects');

// 部署沙箱对代码目录可能只读（mkdir 会 ENOENT），日志回退到系统临时目录
function resolveLogDir() {
  const preferred = path.join(ROOT, 'logs');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'nebula-hub-logs');
    fs.mkdirSync(fallback, { recursive: true });
    console.warn(`[warn] 项目目录不可写，日志改写到 ${fallback}`);
    return fallback;
  }
}

const LOG_DIR = resolveLogDir();

const HUB_PORT = Number(process.env.HUB_PORT || 8088);
const FILE_CONVERT_PORT = Number(process.env.FILE_CONVERT_PORT || 5001);
const MEDIA_SWITCH_PORT = Number(process.env.MEDIA_SWITCH_PORT || 5003);

/** @type {Map<string, import('node:child_process').ChildProcess>} */
const children = new Map();
let shuttingDown = false;

function launch(name, scriptPath, cwd, env) {
  const child = spawn(process.execPath, [scriptPath], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  children.set(name, child);

  const logFile = path.join(LOG_DIR, `${name}.log`);
  const logStream = fs.createWriteStream(logFile, { flags: 'a' });
  const prefix = `[${name}] `;

  const attach = (stream) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      const text = chunk.toString();
      logStream.write(text);
      buffer += text;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.trim()) process.stdout.write(prefix + line + '\n');
      }
    });
  };
  attach(child.stdout);
  attach(child.stderr);

  child.on('error', (err) => {
    console.error(`${prefix}启动失败: ${err.message}`);
  });
  child.on('exit', (code, signal) => {
    children.delete(name);
    logStream.end();
    if (shuttingDown) return;
    console.log(`${prefix}进程已退出 (code=${code ?? '-'}${signal ? `, signal=${signal}` : ''})`);
    if (name === 'hub') {
      shutdown(code ?? 0);
    }
  });
}

function exists(...parts) {
  return fs.existsSync(path.join(...parts));
}

/** 优先使用根目录 node_modules 里的 ffmpeg-static / ffprobe-static，否则回退系统 PATH */
function resolveMediaBinaryEnv() {
  const env = {};
  if (!process.env.FFMPEG_PATH) {
    try {
      const bin = require('ffmpeg-static');
      if (bin && fs.existsSync(bin)) env.FFMPEG_PATH = bin;
    } catch {
      /* 使用系统 ffmpeg */
    }
  }
  if (!process.env.FFPROBE_PATH) {
    try {
      const bin = require('ffprobe-static').path;
      if (bin && fs.existsSync(bin)) env.FFPROBE_PATH = bin;
    } catch {
      /* 使用系统 ffprobe */
    }
  }
  return env;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n正在停止全部服务…');
  for (const [name, child] of children) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
    children.delete(name);
    void name;
  }
  setTimeout(() => process.exit(code), 600).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

// 1) ForgeConvert（Next.js 生产服务器）
if (exists(PROJECTS, 'file-convert', 'dist', 'server.js') && exists(PROJECTS, 'file-convert', '.next')) {
  launch('file-convert', path.join(PROJECTS, 'file-convert', 'dist', 'server.js'), path.join(PROJECTS, 'file-convert'), {
    NODE_ENV: 'production',
    COZE_PROJECT_ENV: 'PROD',
    PORT: String(FILE_CONVERT_PORT),
    HOSTNAME: '127.0.0.1',
  });
} else {
  console.log('[warn] 未找到 file-convert 构建产物，已跳过（先执行 pnpm build）');
}

// 2) MediaForge（Next.js 生产服务器 + 本地 ffmpeg/ffprobe）
if (exists(PROJECTS, 'media-switch', 'dist', 'server.js') && exists(PROJECTS, 'media-switch', '.next')) {
  launch('media-switch', path.join(PROJECTS, 'media-switch', 'dist', 'server.js'), path.join(PROJECTS, 'media-switch'), {
    NODE_ENV: 'production',
    COZE_PROJECT_ENV: 'PROD',
    PORT: String(MEDIA_SWITCH_PORT),
    HOSTNAME: '127.0.0.1',
    ...resolveMediaBinaryEnv(),
  });
} else {
  console.log('[warn] 未找到 media-switch 构建产物，已跳过（先执行 pnpm build）');
}

// 3) Hub 门户（最后启动，负责统一入口与反向代理）
launch('hub', path.join(ROOT, 'hub', 'server.mjs'), ROOT, {
  HUB_PORT: String(HUB_PORT),
  FILE_CONVERT_URL: `http://127.0.0.1:${FILE_CONVERT_PORT}`,
  MEDIA_SWITCH_URL: `http://127.0.0.1:${MEDIA_SWITCH_PORT}`,
});

console.log(`
  Nebula Hub 启动中…
  ────────────────────────────────────────────
  门户入口     http://localhost:${HUB_PORT}/
  ForgeConvert 内部端口 ${FILE_CONVERT_PORT}  →  门户路径 /tools/file-convert/
  MediaForge   内部端口 ${MEDIA_SWITCH_PORT}  →  门户路径 /tools/media-switch
  日志目录     ${LOG_DIR}
  按 Ctrl+C 停止全部服务
`);
