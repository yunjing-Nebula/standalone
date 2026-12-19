#!/usr/bin/env node
/**
 * Nebula Hub —— 统一门户服务端
 *
 * 职责：
 *  1. 托管门户前端（hub/public）
 *  2. 把 4 个纯静态工具挂载到 /tools/<slug>/ 子路径
 *  3. 把 ForgeConvert（Next.js）整体反向代理到 /tools/file-convert/，并代理其 /api/* 与 /_next/*
 *  4. 把 MediaForge（Next.js，basePath=/tools/media-switch）原样反向代理到 /tools/media-switch/*
 *  5. 提供 /api/hub/status 聚合健康状态
 *
 * 零第三方依赖，仅使用 Node.js 内置模块。
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT, 'projects');
const PUBLIC_DIR = path.join(__dirname, 'public');

const PORT = Number(process.env.HUB_PORT || 8088);
const HOST = process.env.HUB_HOST || '0.0.0.0';
const FILE_CONVERT_URL = new URL(process.env.FILE_CONVERT_URL || 'http://127.0.0.1:5001');
const MEDIA_SWITCH_URL = new URL(process.env.MEDIA_SWITCH_URL || 'http://127.0.0.1:5003');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
};

/** 静态工具挂载表（顺序即匹配优先级） */
const STATIC_MOUNTS = [
  {
    prefix: '/tools/data-dupe-check',
    dir: path.join(PROJECTS_DIR, 'data-dupe-check'),
    spa: false,
  },
  {
    prefix: '/tools/data-parser-kit',
    dir: path.join(PROJECTS_DIR, 'data-parser-kit'),
    spa: false,
    // 原项目按站点根路径引用样式与脚本，挂载到子路径后改写为相对路径
    rewriteHtml: (html) => html.replaceAll('"/styles/', '"styles/').replaceAll('"/scripts/', '"scripts/'),
  },
  {
    prefix: '/tools/json-signer',
    dir: path.join(PROJECTS_DIR, 'json-signer'),
    spa: false,
  },
  {
    prefix: '/tools/data-format-kit',
    dir: path.join(PROJECTS_DIR, 'data-format-kit', 'dist'),
    spa: false,
  },
];

const TOOL_STATUS_FILES = {
  'data-dupe-check': path.join(PROJECTS_DIR, 'data-dupe-check', 'index.html'),
  'data-parser-kit': path.join(PROJECTS_DIR, 'data-parser-kit', 'index.html'),
  'json-signer': path.join(PROJECTS_DIR, 'json-signer', 'index.html'),
  'data-format-kit': path.join(PROJECTS_DIR, 'data-format-kit', 'dist', 'index.html'),
};

function send(res, status, body, headers = {}) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });
}

function safeResolve(baseDir, relPath) {
  const target = path.resolve(baseDir, relPath);
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  if (target !== baseDir && !target.startsWith(normalizedBase)) return null;
  return target;
}

async function serveFile(res, filePath, { rewriteHtml } = {}) {
  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch {
    return false;
  }
  if (stat.isDirectory()) return serveFile(res, path.join(filePath, 'index.html'), { rewriteHtml });
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
  };
  if (rewriteHtml && ext === '.html') {
    const html = await fsp.readFile(filePath, 'utf8');
    const body = Buffer.from(rewriteHtml(html), 'utf8');
    headers['Content-Length'] = String(body.length);
    res.writeHead(200, headers);
    res.end(body);
    return true;
  }
  headers['Content-Length'] = String(stat.size);
  res.writeHead(200, headers);
  if (res.req && res.req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function proxyRequest(req, res, target, targetPath) {
  const headers = { ...req.headers };
  headers.host = target.host;
  headers['x-forwarded-host'] = req.headers.host || '';
  headers['x-forwarded-proto'] = 'http';
  if (req.socket.remoteAddress) headers['x-forwarded-for'] = req.socket.remoteAddress;
  delete headers['accept-encoding']; // 让上游返回明文，避免代理层处理压缩差异

  const proxyReq = http.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || 80,
      method: req.method,
      path: targetPath,
      headers,
    },
    (proxyRes) => {
      if (res.writableEnded) {
        proxyRes.resume();
        return;
      }
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  // SSE（MediaForge 进度推送）为长连接，不设超时；其余请求 180s 超时
  if (!targetPath.includes('/api/events')) {
    proxyReq.setTimeout(180000, () => proxyReq.destroy(new Error('upstream timeout')));
  }
  proxyReq.on('error', (err) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const isApi = targetPath.startsWith('/api/');
    if (isApi) {
      sendJson(res, 502, { error: '上游服务未启动或不可用', detail: err.code || err.message });
      return;
    }
    send(
      res,
      502,
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>服务暂不可用</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0e1a;color:#e8edf7;font-family:system-ui,"Microsoft YaHei",sans-serif}main{max-width:460px;padding:32px;border:1px solid rgba(255,255,255,.1);border-radius:16px;background:rgba(18,24,40,.8)}h1{font-size:18px;margin:0 0 10px}p{margin:0 0 8px;color:#93a0bd;font-size:14px;line-height:1.7}code{color:#fbbf24}</style></head>
<body><main><h1>子服务暂未启动</h1><p>该工具依赖独立的后端进程，当前无法连接。</p><p>请在项目根目录执行 <code>pnpm start</code>（或 <code>node scripts/start-all.mjs</code>）以同时启动门户与全部子服务。</p><p>错误：${String(err.code || err.message)}</p></main></body></html>`,
      { 'Content-Type': 'text/html; charset=utf-8' },
    );
  });

  req.on('aborted', () => proxyReq.destroy());
  req.pipe(proxyReq);
}

async function probe(url, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    let body = null;
    try {
      body = await res.json();
    } catch {
      /* 非 JSON 响应 */
    }
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, error: err.name === 'AbortError' ? 'timeout' : err.cause?.code || err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function fileExists(filePath) {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function handleStatus(res) {
  const [fileConvert, mediaSwitch] = await Promise.all([
    probe(new URL('/api/health', FILE_CONVERT_URL)),
    probe(new URL('/tools/media-switch/api/config', MEDIA_SWITCH_URL)),
  ]);

  const tools = {};
  for (const [id, file] of Object.entries(TOOL_STATUS_FILES)) {
    tools[id] = { ok: await fileExists(file), kind: 'static' };
  }
  tools['file-convert'] = {
    ok: fileConvert.ok,
    kind: 'service',
    built: await fileExists(path.join(PROJECTS_DIR, 'file-convert', 'dist', 'server.js')),
    detail: fileConvert.body || fileConvert.error,
  };
  tools['media-switch'] = {
    ok: mediaSwitch.ok,
    kind: 'service',
    built: await fileExists(path.join(PROJECTS_DIR, 'media-switch', 'dist', 'server.js')),
    detail: mediaSwitch.body ? { ffmpeg: mediaSwitch.body.ffmpeg } : mediaSwitch.error,
  };

  sendJson(res, 200, { hub: { ok: true, port: PORT, time: new Date().toISOString() }, tools });
}

async function handleRequest(req, res) {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST' && method !== 'PUT' && method !== 'DELETE' && method !== 'PATCH' && method !== 'OPTIONS') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  let url;
  let pathname;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendJson(res, 400, { error: 'Bad Request' });
    return;
  }

  // 1) 聚合状态接口
  if (pathname === '/api/hub/status' && method === 'GET') {
    await handleStatus(res);
    return;
  }

  // 2) ForgeConvert API 代理
  if (
    ['/api/health', '/api/convert', '/api/download'].some((p) => pathname === p || pathname.startsWith(p + '/'))
  ) {
    proxyRequest(req, res, FILE_CONVERT_URL, pathname + url.search);
    return;
  }

  // 4) ForgeConvert 页面与静态资源代理
  if (pathname === '/tools/file-convert') {
    send(res, 302, '', { Location: '/tools/file-convert/' + url.search });
    return;
  }
  if (pathname.startsWith('/tools/file-convert/')) {
    const stripped = pathname.slice('/tools/file-convert'.length) || '/';
    proxyRequest(req, res, FILE_CONVERT_URL, stripped + url.search);
    return;
  }
  if (pathname.startsWith('/_next/')) {
    proxyRequest(req, res, FILE_CONVERT_URL, pathname + url.search);
    return;
  }

  // 4.5) MediaForge 页面、API 与 SSE 代理（Next basePath=/tools/media-switch，保留前缀转发）
  if (pathname === '/tools/media-switch' || pathname.startsWith('/tools/media-switch/')) {
    proxyRequest(req, res, MEDIA_SWITCH_URL, pathname + url.search);
    return;
  }

  // 5) 静态工具挂载
  for (const mount of STATIC_MOUNTS) {
    if (pathname === mount.prefix) {
      send(res, 302, '', { Location: mount.prefix + '/' + url.search });
      return;
    }
    if (!pathname.startsWith(mount.prefix + '/')) continue;

    const rel = pathname.slice(mount.prefix.length + 1) || 'index.html';
    const filePath = safeResolve(mount.dir, rel);
    if (!filePath) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }
    if (await serveFile(res, filePath, { rewriteHtml: mount.rewriteHtml })) return;
    if (mount.spa) {
      const indexFile = path.join(mount.dir, 'index.html');
      if (await serveFile(res, indexFile)) return;
    }
    send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
    return;
  }

  // 6) 门户静态资源
  if (pathname === '/' || pathname === '/index.html') {
    if (await serveFile(res, path.join(PUBLIC_DIR, 'index.html'))) return;
    send(res, 500, 'Portal not built', { 'Content-Type': 'text/plain; charset=utf-8' });
    return;
  }
  const publicFile = safeResolve(PUBLIC_DIR, pathname.replace(/^\/+/, ''));
  if (publicFile && (await serveFile(res, publicFile))) return;

  send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[hub] request error:', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal Server Error', detail: String(err?.message || err) });
    else res.destroy();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Nebula Hub 已启动`);
  console.log(`  ➜ 门户:        http://localhost:${PORT}/`);
  console.log(`  ➜ ForgeConvert: 代理 ${FILE_CONVERT_URL.origin} → /tools/file-convert/`);
  console.log(`  ➜ MediaForge:   代理 ${MEDIA_SWITCH_URL.origin} → /tools/media-switch/*\n`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
