#!/usr/bin/env node
/**
 * 构建需要编译的子项目：
 *   - data-format-kit   → projects/data-format-kit/dist/index.html（单文件）
 *   - file-convert      → projects/file-convert/.next + dist/server.js
 *   - media-switch      → projects/media-switch/.next + dist/server.js
 *
 * 纯静态工具（data-dupe-check / data-parser-kit / json-signer）无需构建。
 * 需要环境已安装 pnpm（npm i -g pnpm）。
 *
 * 用法：
 *   node scripts/build-all.mjs                    # 构建全部
 *   node scripts/build-all.mjs media-switch       # 只构建指定项目
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECTS = path.join(ROOT, 'projects');
const isWin = process.platform === 'win32';

function run(cmd, args, cwd, env = {}) {
  console.log(`\n▶ ${cmd} ${args.join(' ')}   (${path.relative(ROOT, cwd) || '.'})`);
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ...env },
  });
  if (result.error) {
    console.error(`\n✖ 无法执行 ${cmd}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\n✖ 命令失败（退出码 ${result.status}）: ${cmd} ${args.join(' ')}`);
    process.exit(result.status || 1);
  }
}

function ensurePnpm() {
  const probe = spawnSync('pnpm', ['--version'], { shell: isWin, stdio: 'ignore' });
  if (probe.status !== 0) {
    console.error('未检测到 pnpm，请先安装：npm i -g pnpm');
    process.exit(1);
  }
}

const builders = {
  'data-format-kit': () => {
    const dir = path.join(PROJECTS, 'data-format-kit');
    run('pnpm', ['install'], dir);
    run('pnpm', ['vite', 'build'], dir);
    console.log('✓ data-format-kit → dist/index.html');
  },
  'file-convert': () => {
    const dir = path.join(PROJECTS, 'file-convert');
    run('pnpm', ['install'], dir);
    run('pnpm', ['next', 'build', '--webpack'], dir, { NODE_ENV: 'production' });
    run(
      'pnpm',
      [
        'tsup',
        'src/server.ts',
        '--format',
        'cjs',
        '--platform',
        'node',
        '--target',
        'node20',
        '--outDir',
        'dist',
        '--no-splitting',
        '--no-minify',
      ],
      dir,
    );
    console.log('✓ file-convert → .next/ + dist/server.js');
  },
  'media-switch': () => {
    const dir = path.join(PROJECTS, 'media-switch');
    run('pnpm', ['install'], dir);
    run('pnpm', ['next', 'build', '--webpack'], dir, { NODE_ENV: 'production' });
    run(
      'pnpm',
      [
        'tsup',
        'src/server.ts',
        '--format',
        'cjs',
        '--platform',
        'node',
        '--target',
        'node20',
        '--outDir',
        'dist',
        '--no-splitting',
        '--no-minify',
      ],
      dir,
    );
    console.log('✓ media-switch → .next/ + dist/server.js');
  },
};

const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const targets = args.length ? args : Object.keys(builders);
for (const name of targets) {
  if (!builders[name]) {
    console.error(`未知目标：${name}（可选：${Object.keys(builders).join(' / ')}）`);
    process.exit(1);
  }
}
ensurePnpm();
// 根目录依赖（ffmpeg-static / ffprobe-static，为 MediaForge 提供本地二进制）
// 国内网络默认走 npmmirror 二进制镜像，避免 GitHub Releases 下载缓慢；
// package.json 的 allowScripts 字段已放行 ffmpeg-static 的 postinstall 下载脚本
run('npm', ['install', '--no-audit', '--no-fund'], ROOT, {
  FFMPEG_BINARIES_URL: process.env.FFMPEG_BINARIES_URL || 'https://registry.npmmirror.com/-/binary/ffmpeg-static',
});
for (const name of targets) builders[name]();
console.log('\n全部构建完成。');
