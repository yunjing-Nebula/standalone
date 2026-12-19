#!/usr/bin/env bash
# 预览准备：门户为零依赖原生 Node 服务，仅校验运行环境与入口存在
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_DIR"

command -v node >/dev/null 2>&1 || { echo "[preview-build] node 不可用"; exit 1; }
test -f hub/server.mjs || { echo "[preview-build] 缺少 hub/server.mjs"; exit 1; }
echo "[preview-build] 环境就绪（hub 为零依赖服务，无需安装/构建）"