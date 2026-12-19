# AGENTS.md

## 项目概览
纯前端单页 JSON 签名工具，无后端、无构建步骤。用户输入 JSON 字符串，选择签名方式后对**原始输入字符串**签名：

- **MD5**：`md5(JSON 原文 + secret)`，UTF-8 编码，输出 32 位小写十六进制；secret 支持手动输入或一键随机生成（32 字节密码学安全随机数，Web Crypto 优先、forge 兜底）。
- **RSA**：`SHA256withRSA`（RSASSA-PKCS1-v1_5 + SHA-256），支持 PKCS#1（`BEGIN RSA PRIVATE KEY`）与 PKCS#8（`BEGIN PRIVATE KEY`）PEM 私钥，输出 Base64；私钥可粘贴或本地生成密钥对（2048 / 3072 / 4096，输出 PKCS#8 私钥 + SPKI 公钥）。
- **AES**：AES 加密 JSON 原文（PKCS#7 填充），CBC（随机 IV 前置 16 字节）/ ECB 模式，输出 Base64；密钥为 Hex 格式（32/48/64 位十六进制字符对应 128/192/256 位），可手动输入或一键生成。

所有计算在浏览器本地完成，数据不上传。

## 目录结构
```
.
├── index.html          # 页面结构（单页）
├── styles/main.css     # 全部样式（墨色 + 朱砂印风格，见 DESIGN.md）
├── scripts/app.js      # 业务逻辑（IIFE，无依赖打包）
├── vendor/forge.min.js # node-forge 1.3.1（本地化，离线可用，禁止改走 CDN）
├── DESIGN.md           # 视觉设计规范
└── .coze               # 脚手架配置：python3 -m http.server 静态服务
```

## 运行与验证
- 开发/生产均由 `.coze` 驱动：`python3 -m http.server ${DEPLOY_RUN_PORT} --bind 0.0.0.0`，纯静态服务。
- 页面也可直接双击 `index.html`（file://）打开使用，不依赖网络。
- 交付验证：`test_run`（无 lint/构建，主要为服务探活）。
- 密码学正确性验证脚本（不入库）：用 Node crypto 交叉对比 MD5 结果、RSA PKCS#1/PKCS#8 签名验签；
  node-forge 的 UMD 在 Node 中需通过 `vm` 沙箱注入伪 `window` 后加载，不能直接 `require`。

## 代码约定
- 原生 HTML/CSS/JS，ES5 兼容写法（var + IIFE），不引入框架与 TypeScript。
- DOM 元素通过顶部统一的 `els` 缓存引用；UI 状态集中在 `state` 对象。
- 错误一律以页面内联 `#alertBox` 提示条呈现，禁止 `alert()` / `confirm()`。
- JSON 校验仅为实时提示（300ms 防抖），**不阻止签名**：签名始终按用户输入原文，避免格式化改变报文导致签名不一致。
- 文本编码统一显式指定 `'utf8'`（forge API），保证中文与标准实现一致。
- RSA 带口令加密的 PEM（`ENCRYPTED PRIVATE KEY`）当前不支持，解析失败时给出明确提示。

## 安全与隐私
- 私钥等敏感信息仅存于页面内存，不做任何网络请求与持久化存储。
- `vendor/forge.min.js` 为本地固定版本文件，升级需重新校验哈希与算法正确性。
