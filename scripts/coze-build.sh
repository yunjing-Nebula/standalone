#!/usr/bin/env bash
# 扣子 / TRAE 编程轻量版部署构建脚本：
#   - 根目录依赖（ffmpeg-static / ffprobe-static，供 MediaForge 使用）
#   - data-format-kit（Vite 单文件产物）
#   - file-convert / media-switch（Next.js 生产构建 + tsup 打包自定义服务器）
# 子项目自带的 scripts/build.sh 已适配扣子环境，这里逐个调用并显式指定各自工作目录。
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "[coze-build] 安装根目录依赖（ffmpeg-static / ffprobe-static）..."
FFMPEG_BINARIES_URL="${FFMPEG_BINARIES_URL:-https://registry.npmmirror.com/-/binary/ffmpeg-static}" \
  npm install --no-audit --no-fund || echo "[coze-build] 根依赖安装失败，运行时将回退到系统 ffmpeg/ffprobe"

for p in data-format-kit file-convert media-switch; do
  echo "[coze-build] 构建 ${p} ..."
  (
    cd "$ROOT/projects/$p"
    COZE_WORKSPACE_PATH="$ROOT/projects/$p" bash ./scripts/build.sh
  )
done

echo "[coze-build] 全部构建完成"
