#!/usr/bin/env bash
# 扣子 / TRAE 编程轻量版部署启动脚本：
# 平台注入 DEPLOY_RUN_PORT 作为唯一对外端口，这里把它映射为门户的 HUB_PORT，
# 两个 Next.js 子服务仍监听本机内部端口，由门户反向代理统一对外。
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export HUB_HOST="0.0.0.0"
export HUB_PORT="${DEPLOY_RUN_PORT:-${HUB_PORT:-8088}}"
export FILE_CONVERT_PORT="${FILE_CONVERT_PORT:-5001}"
export MEDIA_SWITCH_PORT="${MEDIA_SWITCH_PORT:-5003}"
export MEDIA_DATA_ROOT="${MEDIA_DATA_ROOT:-/tmp/media-data}"

exec node scripts/start-all.mjs
