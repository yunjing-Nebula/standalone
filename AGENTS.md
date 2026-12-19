## 项目概述

Nebula Hub 独立版（星云工具箱）：一个统一工作台门户，聚合 6 个本地效率工具（数据处理 / 格式转换 / 安全工具 / 媒体处理），门户与工具同源聚合（门户侧边栏 + iframe 承载），6 个工具源码完整内置在 `projects/` 下，不依赖外部 git 仓库。

本次任务：平台化初始化 —— 建立 `.coze` 双文件体系（根 `.coze` + 子项目 `.coze`）、预览链路、部署对账。

## 技术栈

- Node.js 22+（推荐 24），pnpm（根锁文件为 `package-lock.json`，部署脚本走 npm 安装根依赖）
- 门户 `hub/`：零依赖原生 Node HTTP 服务（无构建步骤）
- 子项目：`data-dupe-check` / `data-parser-kit` / `json-signer` 纯静态（无需构建）；`data-format-kit` Vite+TS 单文件产物；`file-convert` / `media-switch` Next.js 16 + React 19（`next build` + `tsup` 打包自定义 `src/server.ts`，`media-switch` 用 `basePath=/tools/media-switch`）
- 二进制依赖：根 `ffmpeg-static` / `ffprobe-static`（MediaForge 转码用），`start-all.mjs` 自动注入 `FFMPEG_PATH` / `FFPROBE_PATH`

## 目录结构

- `.coze`：子项目 `.coze`（工作区根 `.coze` 以 `[subprojects] path = ["standalone-master"]` 关联）
- `hub/`：门户服务端 `server.mjs` + 前端 `public/`（index.html / styles.css / app.js / favicon.svg）
- `scripts/`：`start-all.mjs`（一键启动）、`build-all.mjs`（一键构建）、`coze-build.sh`（部署构建）、`coze-start.sh`（部署启动，`DEPLOY_RUN_PORT` → `HUB_PORT`）、`coze-preview-build.sh` / `coze-preview-run.sh`（预览链路）、`prepare-space.mjs`（HF Spaces 组装）
- `projects/`：6 个工具源码目录
- `logs/`：运行时日志（自动生成，已 gitignore）

## 关键入口 / 核心模块

- 门户服务入口：`hub/server.mjs`（端口 `HUB_PORT` 默认 8088 / 预览 5000，host `HUB_HOST` 默认 0.0.0.0；静态托管 + 子路径挂载 + 反向代理 5001/5003 + 健康检查）
- 门户前端：`hub/public/`（hash 路由 `#/tool/<id>`，iframe 工作区，状态轮询 `/api/hub/status`）
- 聚合方式：Hub 反代 `/tools/file-convert/*` → 5001、`/tools/media-switch/*`（含 API 与 SSE `/api/events`）→ 5003；`data-parser-kit` 的绝对路径由 Hub 运行时改写为相对路径
- 子服务端口：`FILE_CONVERT_PORT`（默认 5001）、`MEDIA_SWITCH_PORT`（默认 5003）

## 运行与预览

- 部署/生产启动：`bash scripts/coze-start.sh`（从 `DEPLOY_RUN_PORT` 映射 `HUB_PORT`，外部仅暴露 5000）
- 预览（平台链路）：`bash scripts/coze-preview-build.sh`（校验收环境）→ `bash scripts/coze-preview-run.sh`（从 `.preview` 读 `expose_port`=5000，绑定 0.0.0.0，`exec node hub/server.mjs`）
- 本地全量：`pnpm start`（`node scripts/start-all.mjs`，门户 8088 + 两个 Next.js 子服务）；单门户：`node hub/server.mjs`
- 构建：`node scripts/build-all.mjs [data-format-kit|file-convert|media-switch]`
- 未启动的子服务在门户中显示 offline（正常行为，如预览只起门户时 3 个需要构建的工具显示 ok=false）
- `.coze` 映射：工作区根 `/workspace/projects/.coze` 是平台最终生效入口；子项目 `.coze` 在 `standalone-master/.coze`，两者 `project_type = "web"`、`sub_id = "5d79b40f"` 一致；各工具子目录内无嵌套 `.coze`

## 用户偏好与长期约束

- 门户保持零依赖原生 Node 实现，不引入框架
- 子项目源码保留在 `projects/` 下原地修改（见 README「本地修改指南」表格：纯静态刷新即生效、构建型改后需 rebuild + 重启）
- 部署脚本基于脚本自身位置推导 `ROOT`（不依赖调用 pwd），改动时保持这一约定

## 常见问题和预防

- 部署运行沙箱对代码目录写入受限：`start-all.mjs` 创建 `ROOT/logs` 时若 mkdir 报 `ENOENT`（`recursive: true` 仍失败，构建容器可写而运行沙箱只读），日志目录已自动回退到 `<os.tmpdir()>/nebula-hub-logs`，不要移除该容错；环境变量类数据（如 `MEDIA_DATA_ROOT`）同样放 `/tmp` 而非项目目录
- LibreOffice 未安装时 `file-convert` Office→PDF 不可用（`/api/health` 如实报告引擎状态）
- MediaForge 依赖 ffmpeg/ffprobe：根 `node_modules` 的 static 二进制或 `FFMPEG_PATH` / `FFPROBE_PATH` 环境变量
- `package-lock.json` 是根依赖锁文件（部署脚本 npm 安装根依赖）；子项目各自有锁文件，不要混用包管理器
- 修改门户前端后需重启 `hub/server.mjs` 生效（静态文件本身刷新即生效）；静态资源带 `?v=` 版本号，改动后同步改版本号破缓存