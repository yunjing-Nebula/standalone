# AGENTS.md

## 项目概览

DataDedup - 数据查重工具，纯前端单页 Web 应用，100% 本地处理，支持离线使用。

## 技术栈

- 原生 HTML/CSS/JavaScript（无框架依赖）
- 字体：JetBrains Mono + Inter（Google Fonts）
- 静态服务：Python http.server

## 目录结构

```
.
├── index.html      # 单页应用（含全部 HTML/CSS/JS）
├── .coze           # 项目配置
└── AGENTS.md       # 项目说明
```

## 核心功能

1. 数据输入：支持逗号、空格、Tab、换行、分号等分隔符，自动检测
2. 查重分析：识别重复项并高亮标记，显示出现次数
3. 统计面板：总项数、唯一项、重复项个数、重复总数
4. 排序切换：按原始顺序或出现次数排序
5. 一键清空、复制结果（文本报告格式）
6. 示例数据加载

## 构建与运行

```bash
# 开发环境
python3 -m http.server 5000 --bind 0.0.0.0
```

## 快捷键

- `Ctrl+Enter` / `Cmd+Enter`：在输入区触发查重
