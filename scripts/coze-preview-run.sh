#!/usr/bin/env bash
# 预览启动：门户绑定 0.0.0.0:${expose_port}（从 .preview 读取，fallback 5000）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_DIR"

EXPOSE_PORT=$(awk -F '[ =]+' '/^expose_port/ {gsub(/[^0-9]/, "", $2); print $2; exit}' .preview 2>/dev/null || echo 5000)
export HUB_HOST="0.0.0.0"
export HUB_PORT="$EXPOSE_PORT"

fuser -k "${EXPOSE_PORT}/tcp" 2>/dev/null || true
sleep 1

exec node hub/server.mjs