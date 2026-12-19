# AGENTS.md — ForgeConvert 文件格式转换台

## 项目概览

服务端文件格式转换 Web 应用：用户在单页拖拽上传文件 → 自动识别源格式 → 选择目标格式 → 服务端引擎完成转换 → 轮询进度 → 下载产物。

- **Framework**: Next.js 16 (App Router, 自定义 `src/server.ts` 入口)
- **Core**: React 19 + TypeScript 5 (strict)
- **UI**: shadcn/ui (Radix) + Tailwind CSS 4
- **转换引擎**: LibreOffice（Office→PDF 原生排版）、pdf.js（PDF 文本/坐标表格提取）、PDFKit（PDF 生成 + 中文排版）、docx + html-to-docx（Word 生成）、mammoth（Word 解析）、SheetJS/xlsx（表格）、marked / turndown / node-html-parser（Markdown/HTML）
- **支持格式（9 种，全互通 72 条通路）**: pdf, docx, xlsx, csv, json, txt, html, md, sql（另自动识别并升级旧版 .doc/.xls）

## 常用命令

```bash
pnpm install      # 安装依赖
pnpm dev          # 开发（自定义 server.ts，端口读 $DEPLOY_RUN_PORT）
pnpm build        # 生产构建
pnpm start        # 生产启动
pnpm ts-check     # 类型检查（交付前必过）
pnpm lint         # ESLint
```

包管理器**仅允许 pnpm**。

## 目录结构（核心代码）

```
src/
├── app/
│   ├── page.tsx                    # 单页：上传/选择/进度/结果状态机 + 轮询
│   └── api/
│       ├── health/route.ts         # GET 引擎可用性（libreoffice/pdfjs/sheetjs）
│       ├── convert/route.ts        # POST multipart 上传，创建任务，返回 {id}
│       ├── convert/[id]/route.ts   # GET 轮询任务状态（读磁盘 state.json）
│       └── download/[id]/route.ts  # GET 下载产物（Content-Disposition）
├── components/
│   ├── ui/                         # shadcn/ui
│   └── convert/                    # upload-zone/file-card/conversion-panel/
│                                   # progress-panel/result-card/error-banner/
│                                   # format-badge/format-matrix
├── lib/convert/
│   ├── types.ts                    # FormatId / DocModel / ProgressFn / ConvertError
│   ├── formats.ts                  # 9 格式元数据、routeHint、supportedTargets、formatBytes
│   ├── detect.ts                   # magic bytes + 扩展名 + 文本编码(jschardet/iconv)
│   ├── engine.ts                   # 转换编排：归一化源 → DocModel → 生成器
│   ├── jobs.ts                     # ★ 任务磁盘持久化 + TTL 清理（见下）
│   ├── libreoffice.ts              # soffice 子进程封装（全局串行队列）
│   ├── extract-pdf.ts              # pdf.js 文本 + y 坐标聚类表格还原
│   ├── extract-docx.ts             # mammoth → blocks/tables
│   ├── extract-xlsx.ts             # SheetJS 多 sheet
│   ├── extract-text.ts             # csv/json/txt/html/md → DocModel
│   ├── build-pdf.ts                # PDFKit 分页排版（CJK 分词换行）
│   ├── build-docx.ts               # docx / html-to-docx
│   ├── build-xlsx.ts               # SheetJS 多 sheet
│   ├── build-text.ts               # csv/json/txt/html/md 生成
│   ├── html-utils.ts               # HTML↔DocModel 互转
│   └── client-detect.ts            # 上传前的轻量格式预判（扩展名 + magic）
└── types/shims.d.ts                # 无类型包的模块声明（xlsx/jschardet/html-to-docx）
```

## 关键架构约定（改动前必读）

### 1. 任务状态必须落盘，禁止用进程内 Map

`next dev` 用**多 worker 进程**处理请求，POST（创建任务）与 GET（轮询/下载）可能命中不同 worker。
因此 `jobs.ts` 把每个任务写成独立目录：

```
$TMPDIR/forgeconvert/<jobId>/
├── input.bin       # 上传原文（成功后删除）
├── state.json      # 状态（writeFile 临时文件 → rename 原子替换）
└── output.<ext>    # 转换产物
```

- **禁止**在启动/模块加载时 `rm -rf` 整个 `TMP_ROOT`：多 worker 下会删掉别的 worker 已建任务。
- 过期清理由 `sweepOnce()` 按目录单独处理：完成后保留 15 分钟（`TTL_MS`），未完成任务按创建时间兜底（2×TTL）。
- 生产 `next start` 单进程虽无此问题，落盘方案仍然适用，勿回退成内存 Map。

### 2. LibreOffice 调用

- 参数固定为 `--headless --norestore --nolockcheck --nodefault -env:UserInstallation=file://<absProfile>`。
  LibreOffice 24 已**移除 `--user-installation`**，必须用 `-env:UserInstallation`（`file://` 后为绝对路径，三个斜杠）。
- 全局 Promise 串行队列（`libreConvert` 内 `queue`），每次调用使用独立 profile 目录，避免 user profile 锁冲突。
- 仅用于 docx/xlsx → pdf（高质量原生排版）及旧版 doc/xls 升级；失败时 engine.ts 自动 fallback 到内置 PDFKit/解析路径，不阻断转换。

### 3. PDF 中文字体

PDFKit 生成中文 PDF 依赖系统文泉驿字体（`wqy-microhei.ttc` / `wqy-zenhei.ttc`）。
**TTC 是字体集合**，`registerFont` 必须传第三参指定集合内 PostScript 名，否则报
`this.font.createSubset is not a function`：

```ts
doc.registerFont('sans', '/path/wqy-microhei.ttc', 'WenQuanYiMicroHei');
```

### 4. 统一中间模型 DocModel

所有源先解析为 `DocModel { title, blocks, tables, sheets }`，再由生成器渲染目标格式。
新增格式对通常只需：① 在 `formats.ts` 注册；② 补一个 extractor 或 builder；无需改其它通路。
PDF→表格依赖文本项 y 坐标聚类（`extract-pdf.ts`），属于"尽力而为"，扫描件/无线框表格不保证准确。

## API 契约

| 方法 | 路径 | 说明 |
|------|------|------|
| GET  | `/api/health` | `{ ok, engines:{libreoffice,pdfjs,sheetjs} }` |
| POST | `/api/convert` | multipart：`file` + `target`；上限 30MB；返回 `{ id }` |
| GET  | `/api/convert/:id` | 任务状态 JSON（processing/done/error + progress/stage/stageLabel/result/error） |
| GET  | `/api/download/:id` | 产物流，`Content-Disposition: filename*=UTF-8''…` |

路由统一 `export const runtime = 'nodejs'` + `dynamic = 'force-dynamic'`。
错误用中文消息 + 合适状态码（400 参数/格式、413 超限、404 任务不存在、410 产物已清理、500 兜底）。

## 前端约定

- 单页状态机 `phase: idle→ready→running→done/error`（`page.tsx`）；上传用 XHR（需 upload progress），状态用 `setTimeout` 递归轮询（前 8 次 600ms，之后 1200ms），2 分钟超时。
- 下载走 **fetch + blob**（`result-card.tsx`），不用 `<a download>`，保证中文文件名与跨域场景可靠。
- 动态内容（无）不得在 SSR 渲染期访问 window/Date.now；页面已是 `'use client'`。
- 视觉规范见 `DESIGN.md`（深色精密仪表台 + 琥珀色信号色）。

## 验证要点

- 交付前必过 `pnpm ts-check` 与 `pnpm lint`。
- 有 API 改动时用 `test_run` 覆盖：上传 → 轮询到 done → 下载，并校验产物可被对应库回读（xlsx 用 SheetJS、docx 用 mammoth、pdf 查 `%PDF-` 魔数）。
- 重点回归：docx/xlsx→pdf 应返回 `engine:"libreoffice"`；PDF→xlsx/docx 中文不乱码；错误目标格式/缺文件/错误 id 返回正确 4xx。
