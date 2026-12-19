# AGENTS.md

## 项目概览
DataForge - 本地数据解析与整理工具，纯前端单页应用，支持离线使用。

## 技术栈
- 原生 HTML/CSS/JavaScript（无框架）
- SheetJS (xlsx) CDN 用于 Excel 文件解析
- Google Fonts: Inter + JetBrains Mono

## 目录结构
```
├── index.html          # 主页面
├── styles/main.css     # 样式（深色主题）
├── scripts/main.js     # 核心逻辑（解析、表格、排序、筛选、分页）
├── DESIGN.md           # 设计规范
└── .coze               # 项目配置
```

## 核心功能
1. **数据输入**：文本粘贴 + 文件上传（txt/csv/xls/xlsx）
2. **智能解析**：自动识别表头（支持多词列名）、分隔符检测（Tab/逗号/空格）
3. **表格交互**：列排序、列筛选、全局搜索、分页
4. **数据概要**：总行数、列数、筛选结果数

## 开发命令
- 本地预览：`python3 -m http.server ${DEPLOY_RUN_PORT}`
- 无需构建步骤

## 关键实现
- 解析算法：`parseText()` → `detectSeparator()` → `detectHeader()` → `buildHeaderNames()`
- 多词表头处理：当首行 token 数 > 次行 token 数时，按公式分配 token 到各列
- 排序支持数字和字符串混合排序
- 筛选支持列级多选 + 全局搜索
