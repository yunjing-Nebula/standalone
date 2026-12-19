# 项目上下文

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
│   ├── build.sh            # 构建脚本
│   ├── dev.sh              # 开发环境启动脚本
│   ├── prepare.sh          # 预处理脚本
│   └── start.sh            # 生产环境启动脚本
├── src/
│   ├── app/                # 页面路由与布局
│   ├── components/ui/      # Shadcn UI 组件库
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具库
│   │   └── utils.ts        # 通用工具函数 (cn)
│   └── server.ts           # 自定义服务端入口
├── next.config.ts          # Next.js 配置
├── package.json            # 项目依赖管理
└── tsconfig.json           # TypeScript 配置
```

- 项目文件（如 app 目录、pages 目录、components 等）默认初始化到 `src/` 目录下。

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。
**常用命令**：
- 安装依赖：`pnpm add <package>`
- 安装开发依赖：`pnpm add -D <package>`
- 安装所有依赖：`pnpm install`
- 移除依赖：`pnpm remove <package>`

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码；优先复用当前作用域已声明的变量、函数、类型和导入，禁止引用未声明标识符或拼错变量名。
- 禁止隐式 `any` 和 `as any`；函数参数、返回值、解构项、事件对象、`catch` 错误在使用前应有明确类型或先完成类型收窄，并清理未使用的变量和导入。

### next.config 配置规范

- 配置的路径不要写死绝对路径，必须使用 path.resolve(__dirname, ...)、import.meta.dirname 或 process.cwd() 动态拼接。

### Hydration 问题防范

1. 严禁在 JSX 渲染逻辑中直接使用 typeof window、Date.now()、Math.random() 等动态数据。**必须使用 'use client' 并配合 useEffect + useState 确保动态内容仅在客户端挂载后渲染**；同时严禁非法 HTML 嵌套（如 <p> 嵌套 <div>）。
2. **禁止使用 head 标签**，优先使用 metadata，详见文档：https://nextjs.org/docs/app/api-reference/functions/generate-metadata
   1. 三方 CSS、字体等资源可在 `globals.css` 中顶部通过 `@import` 引入或使用 next/font
   2. preload, preconnect, dns-prefetch 通过 ReactDOM 的 preload、preconnect、dns-prefetch 方法引入
   3. json-ld 可阅读 https://nextjs.org/docs/app/guides/json-ld

## UI 设计与组件规范 (UI & Styling Standards)

- 模板默认预装核心组件库 `shadcn/ui`，位于`src/components/ui/`目录下
- Next.js 项目**必须默认**采用 shadcn/ui 组件、风格和规范，**除非用户指定用其他的组件和规范。**

---

# MediaForge — 音视频转码工具（本项目专属）

## 项目概览

浏览器端音视频格式转换 / 压缩 / 提取音频的单页应用。后端调用系统 **ffmpeg / ffprobe**（spawn 子进程，非 ffmpeg.wasm），内存态任务队列 + SSE 实时进度，临时文件定时清理。

## 架构与关键模块

| 模块 | 路径 | 说明 |
| --- | --- | --- |
| 格式与参数配置 | `src/lib/media/config.ts` | 容器↔编码器映射（CONTAINER_CODECS）、预设码率表、大小上限（默认 500MB）、TTL（30 分钟）、并发数（2）、类型定义 |
| ffmpeg 封装 | `src/lib/media/ffmpeg.ts` | 直接 `child_process.spawn(ffmpeg)`，`-progress pipe:1` 机读进度，`AbortController` 杀进程；同时封装 ffprobe |
| 内存注册表 | `src/lib/media/store.ts` | globalThis 单例保存 files/jobs，`ensureDirs()` 幂等 mkdir（热更新安全） |
| 任务队列 | `src/lib/media/queue.ts` | 并发闸门（MAX_CONCURRENCY=2）、排队/取消、SSE 订阅中心（subscribe/emit） |
| 清理器 | `src/lib/media/cleanup.ts` | 启动清残留 + 每 60s 扫描过期文件与记录（同时作为 ffmpeg 就绪的兜底引导） |
| 参数校验 | `src/lib/media/validation.ts` | 入参白名单校验 + 结合 ffprobe 的业务校验（纯音频不可转视频等） |
| 前端 API 封装 | `src/lib/media/client.ts` | fetch/SSE 客户端（断线重连、15s 轮询兜底） |
| 页面组件 | `src/components/converter/` | `converter-app.tsx`（状态编排）、`upload-zone`、`settings-panel`、`file-list`、`task-list` |

数据目录 `.media-data/`（uploads/outputs）为运行时临时目录，**禁止入 git**，已在 `.gitignore`。

## API 清单

- `GET  /api/config` — ffmpeg 状态、格式/预设/分辨率选项、限额
- `POST /api/upload` — 原始字节流直传，`X-Filename`（encodeURIComponent）携带文件名；流式落盘 + 超限中断 + ffprobe 校验
- `POST /api/jobs` — 批量创建任务，body：`{ fileIds[], mode: convert|extract|compress, targetFormat, preset, resolution, fps, videoBitrate, audioBitrate, sampleRate }`
- `GET  /api/jobs` — 全部任务 + 队列统计
- `GET  /api/events` — SSE：`snapshot`（全量）/ `job`（增量）/ `stats`
- `POST /api/jobs/[id]/actions` — `{ action: "cancel" }`
- `DELETE /api/jobs/[id]`、`DELETE /api/files/[id]`
- `GET  /api/download/[jobId]` — 单产物下载；`GET /api/download/batch?ids=a,b` — archiver 流式 ZIP（不落盘）

所有业务路由：`export const runtime = 'nodejs'`（不能用 Edge Runtime，依赖 Node fs/child_process）。

## 开发与排障

- ffmpeg 为**系统依赖**（沙箱已预装 6.1.1，含 libx264/libvpx-vp9/libmp3lame/libopus）；新环境需 `apt-get install -y ffmpeg` 或等价方式
- 排障入口：转码失败先看任务对象的 `error` 字段与 `app.log`；ffmpeg 命令参数在 `ffmpeg.ts`
- 设计规范见 `DESIGN.md`（暗色"专业机房/剪辑台"风格，青蓝色 signal 色）
