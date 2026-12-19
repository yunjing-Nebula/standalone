#!/usr/bin/env node
/**
 * 组装 Hugging Face Spaces 部署目录（.deploy/hf-space/）：
 * 只保留镜像构建与运行所需文件（不含 node_modules、.next、dist、.git、日志等），
 * 并以 deploy/hf-space/README.md 作为 Space 仓库的 README.md。
 *
 * 用法：node scripts/prepare-space.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.deploy', 'hf-space');
const PROJECTS = [
  'data-dupe-check',
  'data-parser-kit',
  'data-format-kit',
  'file-convert',
  'json-signer',
  'media-switch',
];
const EXCLUDE_DIRS = new Set(['node_modules', '.next', 'dist', '.git', '.media-data', 'logs']);
const EXCLUDE_FILES = new Set(['.DS_Store', 'Thumbs.db']);

function filter(src) {
  const base = path.basename(src);
  const isDir = fs.statSync(src).isDirectory();
  if (isDir) return !EXCLUDE_DIRS.has(base);
  return !EXCLUDE_FILES.has(base) && !base.endsWith('.log');
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

fs.copyFileSync(path.join(ROOT, 'Dockerfile'), path.join(OUT, 'Dockerfile'));
fs.copyFileSync(path.join(ROOT, 'deploy', 'hf-space', 'README.md'), path.join(OUT, 'README.md'));
fs.cpSync(path.join(ROOT, 'hub'), path.join(OUT, 'hub'), { recursive: true, filter });
fs.mkdirSync(path.join(OUT, 'scripts'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'scripts', 'start-all.mjs'), path.join(OUT, 'scripts', 'start-all.mjs'));
for (const name of PROJECTS) {
  fs.cpSync(path.join(ROOT, 'projects', name), path.join(OUT, 'projects', name), { recursive: true, filter });
}

console.log(`已生成 ${OUT}`);
