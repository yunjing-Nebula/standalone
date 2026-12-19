# 项目上下文

DevForge —— 纯前端数据格式互转单页应用，支持 **9 种格式任意双向互转**：JSON / YAML / XML / CSV / TOML / JSON5 / INI / Properties / Query String。所有转换在浏览器本地完成，构建产物为**单个自包含 `dist/index.html`**（JS/CSS 全部内联），可直接双击通过 `file://` 打开，完全离线可用。

## 技术栈

- **核心**: Vite 7 + TypeScript（strict）
- **样式**: Tailwind CSS 3（PostCSS）
- **解析库**:
  - `fast-xml-parser` — XML 解析（XMLParser）、构建（XMLBuilder）、结构校验（XMLValidator，提供行列号）
  - `js-yaml` v5 — YAML 解析与序列化（ESM 产物只有命名导出，必须 `import * as yaml from 'js-yaml'`）
  - `smol-toml` — TOML 解析/序列化（解析错误带 line/column；stringify 只接受对象根）
  - `json5` — JSON5 解析（错误 lineNumber/columnNumber，0-based）/ 序列化
  - CSV、INI、Properties、Query String 为自研 codec
- **单文件构建**: `vite-plugin-singlefile` + `base: './'`；无后端

## 目录结构

```
├── index.html              # 入口 HTML（title/meta）
├── vite.config.ts          # Vite 配置（singlefile，端口读 DEPLOY_RUN_PORT）
├── scripts/
│   ├── dev.sh / build.sh / start.sh / static-server.mjs
├── src/
│   ├── index.ts            # 入口，挂载 createApp()
│   ├── app.ts              # 页面组装与交互编排（9 格式示例数据在此）
│   ├── index.css           # 全部样式（CSS 变量 + 组件类）
│   ├── components/
│   │   ├── dom.ts          # h() hyperscript
│   │   ├── icons.ts        # SVG 图标
│   │   ├── format-select.ts# 格式下拉（FORMAT_LABELS / FORMAT_COLORS）
│   │   ├── error-bar.ts    # 错误条（消息 + 行列 + 源码片段）
│   │   └── toast.ts
│   └── lib/
│       ├── types.ts        # Format（9 种）/ ConvertError / ConvertResult
│       ├── convert.ts      # 转换统一入口 + JSON 格式化/压缩
│       ├── flatten.ts      # 通用拍平/还原（INI/Properties/Query 共用）
│       ├── position.ts     # 偏移量 → 行列号、源码片段
│       ├── codec-json.ts / codec-yaml.ts / codec-xml.ts / codec-csv.ts
│       ├── codec-toml.ts / codec-json5.ts
│       └── codec-ini.ts / codec-properties.ts / codec-query.ts
```

## 常用命令

- 安装依赖：`pnpm install`（**仅允许 pnpm**）
- 开发：`pnpm run dev`；类型检查：`pnpm ts-check`；Lint：`pnpm lint`
- 构建：`pnpm run build`（产物 `dist/index.html` 单文件）
- 生产启动：`pnpm run start`（零依赖静态服务器）

## 数据模型约定

- 所有格式统一解析为中间 JSON 值，再序列化到目标格式，天然支持 9×9 互转
- XML：属性键前缀 `@_`、文本键 `#text`；解析 `trimValues: true`；输出强制单根节点（多键/数组/标量包 `<root>`）
- CSV：嵌套对象点路径展开列，对象数组字段复制多行，纯标量数组 `; ` 合并；解析仅还原数字/true/false/null
- INI：节（section）对应路径首段，点号嵌套；同键重复 → 数组；数组用「重复键」表示
- Properties：点路径嵌套；支持 `\uXXXX`、`\n` 等转义与行尾 `\` 续行；非 ASCII 值输出 `\uXXXX`
- Query String：点路径键 + URLSearchParams 编码；数组用重复键
- TOML：标量/数组根自动包 `value = ...`；日期解析为 JS Date
- JSON5：输出 2 空格缩进
