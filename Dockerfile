# Nebula Hub 容器镜像（用于 Hugging Face Spaces / Render 等支持 Docker 的平台）
# 容器内同时运行 3 个进程：hub(:7860) + ForgeConvert(:5001) + MediaForge(:5003)

FROM node:22-bookworm-slim

ENV HUB_PORT=7860 \
    FILE_CONVERT_PORT=5001 \
    MEDIA_SWITCH_PORT=5003 \
    MEDIA_DATA_ROOT=/tmp/media-data \
    NEXT_TELEMETRY_DISABLED=1

# ffmpeg / ffprobe 使用 Debian 自带版本（MediaForge 用到的 libx264 / libvpx-vp9 / libmp3lame / libopus / libvorbis 等均已包含）
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g pnpm

WORKDIR /app
COPY . .

RUN set -eux; \
    cd /app/projects/data-format-kit; \
    pnpm install; \
    pnpm vite build; \
    cd /app/projects/file-convert; \
    pnpm install; \
    pnpm next build --webpack; \
    pnpm tsup src/server.ts --format cjs --platform node --target node20 --outDir dist --no-splitting --no-minify; \
    cd /app/projects/media-switch; \
    pnpm install; \
    pnpm next build --webpack; \
    pnpm tsup src/server.ts --format cjs --platform node --target node20 --outDir dist --no-splitting --no-minify; \
    mkdir -p /app/logs; \
    chmod -R 777 /app/logs /app/projects/file-convert/.next /app/projects/media-switch/.next

EXPOSE 7860
CMD ["node", "scripts/start-all.mjs"]
