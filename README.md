# Nebula Hub 独立版 · 星云工具箱

把 6 款效率工具收进同一个工作台：一个统一门户（总览 + 搜索 + 分类 + 内嵌工作区）+ 6 个工具，一条命令启动全部服务。

> 本目录是**独立版**：6 个工具的完整源码已直接内置在 `projects/` 下，不再依赖 GitHub 仓库或 `git pull`，也没有任何 `.git` 目录，所有代码都可以在本地直接修改。相比原聚合项目，移除了未使用的 `LabelCraft-Web` 与重复的 `-data-format-kit-`，并去掉了各子项目里用于外部部署的嵌套 `.coze`。

## 快速开始

环境：Node.js 22+（推荐 24）、pnpm（`npm i -g pnpm`）。

```bash
# 首次：安装依赖并构建需要编译的子项目
node scripts/build-all.mjs        # 或 pnpm build

# 启动门户 + 全部子服务
node scripts/start-all.mjs        # 或 pnpm start
# 打开 http://localhost:8088/
```

也可以单独启动门户（静态工具仍可用，未启动的子服务显示离线）：

```bash
node hub/server.mjs
```

停止：`pnpm start` 前台运行时按 `Ctrl+C` 即可回收全部子进程。

## 端口与入口

| 服务 | 端口 | 门户入口 | 说明 |
| --- | --- | --- | --- |
| **Nebula Hub 门户** | 8088 | `/` | 统一工作台（`hub/`，零依赖 Node HTTP 服务） |
| DataDedup 数据查重 | — | `/tools/data-dupe-check/` | 纯静态，直接托管 |
| DataForge 数据整理 | — | `/tools/data-parser-kit/` | 纯静态，HTML 内绝对路径由 Hub 运行时改写为相对路径 |
| DevForge 格式互转 | — | `/tools/data-format-kit/` | Vite 单文件构建产物 `dist/index.html` |
| ForgeConvert 文件转换台 | 5001 | `/tools/file-convert/` | Next.js 生产服务器，Hub 反向代理页面、`/_next/*` 与 `/api/*` |
| JSON Signer 签名工具 | — | `/tools/json-signer/` | 纯静态，直接托管 |
| MediaForge 音视频转码 | 5003 | `/tools/media-switch` | Next.js 生产服务器（`basePath=/tools/media-switch`），Hub 原样反代页面、API 与 SSE |

端口可用环境变量覆盖：`HUB_PORT`、`FILE_CONVERT_PORT`、`MEDIA_SWITCH_PORT`。

## 目录结构

```
nebula-hub-standalone/
├── .coze                     # 扣子 / TRAE 编程轻量版部署配置
├── package.json              # 根脚本：start / build / hub；依赖 ffmpeg-static、ffprobe-static
├── hub/
│   ├── server.mjs            # 门户服务端：静态托管 + 子路径挂载 + 反向代理 + 健康检查
│   └── public/               # 门户前端（原生 HTML/CSS/JS，无构建）
│       ├── index.html
│       ├── styles.css
│       ├── app.js            # 工具元数据、hash 路由、iframe 工作区、状态轮询
│       └── favicon.svg
├── scripts/
│   ├── start-all.mjs         # 一键启动 hub + file-convert + media-switch
│   ├── build-all.mjs         # 一键构建需要编译的子项目
│   ├── coze-build.sh         # 扣子部署：构建脚本
│   ├── coze-start.sh         # 扣子部署：启动脚本（DEPLOY_RUN_PORT → HUB_PORT）
│   └── prepare-space.mjs     # 组装 Hugging Face Spaces 部署目录
├── Dockerfile                # 容器镜像（HF Spaces / Render 等）
├── deploy/hf-space/          # Space 用 README
├── logs/                     # 运行时各子服务日志（自动生成）
└── projects/                 # 6 个工具的完整源码（可直接本地修改）
    ├── data-dupe-check/      # DataDedup 数据查重（纯静态）
    ├── data-parser-kit/      # DataForge 数据整理（纯静态）
    ├── data-format-kit/      # DevForge 格式互转（Vite 构建）
    ├── file-convert/         # ForgeConvert 文件转换台（Next.js）
    ├── json-signer/          # JSON Signer 签名工具（纯静态）
    └── media-switch/         # MediaForge 音视频转码（Next.js + ffmpeg）
```

## 本地修改指南

| 工具 | 修改位置 | 修改后如何生效 |
| --- | --- | --- |
| DataDedup | `projects/data-dupe-check/` | 纯静态，刷新页面即可 |
| DataForge | `projects/data-parser-kit/` | 纯静态，刷新页面即可 |
| JSON Signer | `projects/json-signer/`（`index.html` / `scripts/app.js` / `styles/main.css`） | 纯静态，刷新页面即可（静态资源带 `?v=` 版本号，改动后可同步改版本号破缓存） |
| DevForge | `projects/data-format-kit/src/` | `node scripts/build-all.mjs data-format-kit` 重新生成 `dist/index.html` |
| ForgeConvert | `projects/file-convert/src/` | `node scripts/build-all.mjs file-convert`，然后重启服务 |
| MediaForge | `projects/media-switch/src/` | `node scripts/build-all.mjs media-switch`，然后重启服务 |
| 门户 | `hub/public/`（前端）、`hub/server.mjs`（服务端） | 重启服务（前端直接刷新） |

## 集成方式

Hub 采用「**统一门户 + 同源子路径**」的聚合方式：所有工具都挂在同一来源（`http://localhost:8088`）下，门户侧边栏切换工具，工作区用 iframe 承载，工具本身代码尽量保持原样。

| 工具 | 技术栈 | 集成处理 |
| --- | --- | --- |
| DataDedup | 单文件 HTML/CSS/JS | 原样托管 `projects/data-dupe-check/` |
| DataForge | 原生 HTML/JS/CSS + SheetJS CDN | 原样托管；服务端仅把 HTML 中 `/styles/`、`/scripts/` 改写为相对路径 |
| DevForge | Vite 7 + TS + Tailwind，单文件产物 | `pnpm vite build` 生成 `dist/index.html` 后托管 |
| ForgeConvert | Next.js 16 + React 19 + shadcn/ui | `next build` + `tsup` 打包 `src/server.ts`；Hub 将 `/tools/file-convert/*` 去前缀反代到 5001，`/_next/*`、`/api/health\|convert\|download` 同步反代 |
| JSON Signer | 原生 HTML/JS/CSS + forge.min.js | 原样托管（自身使用相对路径）；支持 MD5、SHA256withRSA 与 AES 签名/加密及本地密钥生成 |
| MediaForge | Next.js 16 + React 19 + ffmpeg/ffprobe | `next.config.ts` 使用 `basePath: '/tools/media-switch'`；`next build` + `tsup` 打包 `src/server.ts`；Hub 将 `/tools/media-switch/*`（含 API 与 SSE `/api/events`）原样反代到 5003 |

### 门户功能

- 总览：6 个工具卡片（图标、说明、标签、本地目录、在线状态），支持关键词搜索（`/` 聚焦、`Esc` 清空）与分类筛选（数据处理 / 格式转换 / 安全工具 / 媒体处理）
- 工作区：hash 路由 `#/tool/<id>`，顶部工具信息 + 「在新标签页打开」+ iframe 内嵌，切换工具保留状态
- 状态检测：`/api/hub/status` 聚合各工具可用性（静态工具检查构建产物，动态服务探测健康接口），每 20 秒刷新，也可点右上角手动刷新
- 视觉：暗色 Nebula 风格（光晕背景、玻璃拟态、每个工具独立强调色），窄屏自适应

## 关于构建产物与依赖

- `data-dupe-check`、`data-parser-kit`、`json-signer` 无需构建，源码直接可用。
- `data-format-kit` 构建后为单个自包含 `dist/index.html`，可离线双击打开。
- `file-convert` 的 Office→PDF 转换依赖本机 LibreOffice（`soffice`），其余格式转换由内置 JS 引擎完成；未安装 LibreOffice 时 `/api/health` 会如实报告引擎状态。
- `media-switch`（MediaForge）依赖 `ffmpeg` / `ffprobe`：根目录 `package.json` 的 `ffmpeg-static`、`ffprobe-static` 会把二进制装进根 `node_modules`，`start-all.mjs` 自动注入 `FFMPEG_PATH` / `FFPROBE_PATH`；也可自行设置这两个环境变量指向系统 ffmpeg。

## 重新构建 / 单独构建

```bash
node scripts/build-all.mjs                   # 全部（含根目录 npm install 获取 ffmpeg 二进制）
node scripts/build-all.mjs media-switch      # 只构建某个：data-format-kit | file-convert | media-switch
```

## 部署

### 扣子 / TRAE 编程轻量版（原扣子编程）

根目录已内置 `.coze` 与部署脚本：

- `scripts/coze-build.sh`：安装根目录依赖，并依次调用三个子项目自带的 `scripts/build.sh` 完成构建。
- `scripts/coze-start.sh`：把平台注入的 `DEPLOY_RUN_PORT` 映射为 `HUB_PORT`，两个 Next.js 子服务监听内部端口 5001 / 5003，由门户统一反向代理对外。
- MediaForge 的 ffmpeg 优先使用根目录 `ffmpeg-static` 提供的二进制，找不到时回退系统 `ffmpeg`；转码临时目录默认 `/tmp/media-data`（可用 `MEDIA_DATA_ROOT` 覆盖）。

导入时打包源码即可（排除 `node_modules`、`.next`、`dist`、`logs` 等），通过 TRAE 轻量版 / Coze CLI 的「导入已有项目」（GitHub 或 ≤500MB ZIP）上传后部署。注：该部署配置按 `.coze` 模板编写，尚未在扣子云端实测。

### Docker / Hugging Face Spaces

根目录 `Dockerfile` 会在镜像内构建三个子项目并用 `node scripts/start-all.mjs` 同时拉起门户（7860）与两个 Next.js 子服务，ffmpeg/ffprobe 使用系统包，`MEDIA_DATA_ROOT=/tmp/media-data`。

```bash
node scripts/prepare-space.mjs   # 组装部署目录 .deploy/hf-space/（仅源码 + Dockerfile + Space 用 README）
```

- Hugging Face Spaces（免费 CPU Basic：2 vCPU / 16 GB RAM，48 小时无访问自动休眠、访问时唤醒）：
  1. 注册 huggingface.co 账号，在 Settings → Access Tokens 创建 Write 权限的 token；
  2. 用 token 调用 `POST https://huggingface.co/api/repos/create`（`{"name":"nebula-hub","type":"space","sdk":"docker","private":false}`）创建 Space；
  3. 在 `.deploy/hf-space/` 内 `git init` 并推送到 `https://<user>:<token>@huggingface.co/spaces/<user>/nebula-hub`；
  4. 构建完成后访问 `https://<user>-nebula-hub.hf.space`。
- 其他支持 Dockerfile 的平台（Render 等）也可直接以仓库根目录构建，容器监听端口 7860。

## 常见问题

- **某个动态工具显示「离线」**：先执行 `node scripts/build-all.mjs`，再用 `node scripts/start-all.mjs` 启动；查看 `logs/<name>.log` 排查。
- **端口被占用**：通过 `HUB_PORT=8090 FILE_CONVERT_PORT=5011 MEDIA_SWITCH_PORT=5013 node scripts/start-all.mjs` 换端口（门户内代理地址会自动跟随）。
- **修改了子项目代码不生效**：纯静态工具刷新即可；需要构建的工具（DevForge / ForgeConvert / MediaForge）重新执行 `node scripts/build-all.mjs <名称>` 并重启服务。
- **MediaForge 显示 ffmpeg 不可用**：确认已执行根目录 `npm install`（或 `node scripts/build-all.mjs`），并查看 `logs/media-switch.log` 中的 ffmpeg 路径提示。
