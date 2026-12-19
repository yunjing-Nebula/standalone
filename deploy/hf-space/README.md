---
title: Nebula Hub
emoji: 🌌
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# Nebula Hub · 星云工具箱

统一门户聚合 6 款效率工具：数据查重、表格整理、格式互转、文件转换、JSON 签名与音视频转码。

- 门户首页：`/`
- 工具入口：`/tools/data-dupe-check/`、`/tools/data-parser-kit/`、`/tools/data-format-kit/`、`/tools/file-convert/`、`/tools/json-signer/`、`/tools/media-switch`

本 Space 由 `nebula-hub` 项目通过 `scripts/prepare-space.mjs` 组装后推送，镜像由根目录 `Dockerfile` 构建（`node scripts/start-all.mjs` 同时拉起门户与两个 Next.js 子服务，门户监听 7860）。
