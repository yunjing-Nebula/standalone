#!/bin/bash
set -Eeuo pipefail

COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"
DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-5000}"

cd "${COZE_WORKSPACE_PATH}"
echo "Serving dist/ on port ${DEPLOY_RUN_PORT}..."
exec node scripts/static-server.mjs "${DEPLOY_RUN_PORT}" dist
