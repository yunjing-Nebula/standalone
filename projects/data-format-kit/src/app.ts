import { h } from './components/dom';
import {
  iconArrowRight,
  iconBolt,
  iconCopy,
  iconMinify,
  iconSwap,
  iconTerminal,
  iconTrash,
} from './components/icons';
import { createFormatSelect, FORMAT_LABELS } from './components/format-select';
import { createErrorBar } from './components/error-bar';
import { showToast } from './components/toast';
import { beautifyJsonText, compressJsonText, convert } from './lib/convert';
import type { ConvertError, Format } from './lib/types';

const SAMPLE: Record<Format, string> = {
  json: `{
  "company": "DevForge",
  "version": 1,
  "active": true,
  "members": [
    { "id": 1, "name": "Alice", "roles": ["admin", "dev"] },
    { "id": 2, "name": "Bob", "roles": ["qa"] }
  ],
  "meta": { "created": "2024-01-01", "note": "示例数据" }
}`,
  yaml: `company: DevForge
version: 1
active: true
members:
  - id: 1
    name: Alice
    roles:
      - admin
      - dev
  - id: 2
    name: Bob
    roles:
      - qa
meta:
  created: 2024-01-01
  note: 示例数据
`,
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<data>
  <company>DevForge</company>
  <version>1</version>
  <active>true</active>
  <members>
    <member id="1">
      <name>Alice</name>
      <roles>
        <role>admin</role>
        <role>dev</role>
      </roles>
    </member>
    <member id="2">
      <name>Bob</name>
      <roles>
        <role>qa</role>
      </roles>
    </member>
  </members>
  <meta created="2024-01-01">
    <note>示例数据</note>
  </meta>
</data>
`,
  csv: `id,name,roles,team
1,Alice,"admin; dev",core
2,Bob,qa,platform
`,
  toml: `company = "DevForge"
version = 1
active = true

[[members]]
id = 1
name = "Alice"
roles = ["admin", "dev"]

[[members]]
id = 2
name = "Bob"
roles = ["qa"]

[meta]
created = "2024-01-01"
note = "示例数据"
`,
  json5: `{
  // JSON5 示例：注释、无引号键名、尾逗号均合法
  company: 'DevForge',
  version: 1,
  active: true,
  members: [
    { id: 1, name: 'Alice', roles: ['admin', 'dev'] },
    { id: 2, name: 'Bob', roles: ['qa'] },
  ],
  meta: { created: '2024-01-01', note: '示例数据' },
}`,
  ini: `company = DevForge
version = 1
active = true

[members.1]
id = 1
name = Alice
roles = admin; dev

[members.2]
id = 2
name = Bob
roles = qa

[meta]
created = 2024-01-01
note = 示例数据
`,
  properties: `company=DevForge
version=1
active=true
members.1.id=1
members.1.name=Alice
members.1.roles=admin; dev
members.2.id=2
members.2.name=Bob
members.2.roles=qa
meta.created=2024-01-01
meta.note=示例数据
`,
  query: `company=DevForge&version=1&active=true&members.1.id=1&members.1.name=Alice&members.1.roles=admin%3B+dev&members.2.id=2&members.2.name=Bob&members.2.roles=qa&meta.created=2024-01-01&meta.note=%E7%A4%BA%E4%BE%8B%E6%95%B0%E6%8D%AE`,
};

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function lineCount(text: string): number {
  if (text === '') return 0;
  return text.split(/\r\n|\n|\r/).length;
}

export function createApp(): HTMLElement {
  let source: Format = 'json';
  let target: Format = 'yaml';
  let rotated = false;

  /* ---------------- 输入面板 ---------------- */

  const inputArea = h('textarea', {
    className: 'code-area',
    spellcheck: 'false',
    placeholder:
      '在此粘贴或输入 JSON / YAML / XML / CSV / TOML / JSON5 / INI / Properties / Query 数据……\n全部处理均在本地浏览器完成，支持完全离线使用。',
    'aria-label': '输入区',
  });

  const inputStats = h('span', { className: 'status-item' }, '0 字符 · 0 行');

  function refreshInputStats(): void {
    inputStats.textContent = `${inputArea.value.length} 字符 · ${lineCount(inputArea.value)} 行 · ${byteLength(inputArea.value)} B`;
  }

  inputArea.addEventListener('input', refreshInputStats);
  inputArea.addEventListener('focus', () => inputPanel.classList.add('focused'));
  inputArea.addEventListener('blur', () => inputPanel.classList.remove('focused'));

  let inputErrorBar: HTMLElement | null = null;
  function clearInputError(): void {
    inputErrorBar?.remove();
    inputErrorBar = null;
  }
  function showInputError(error: ConvertError): void {
    clearInputError();
    inputErrorBar = createErrorBar(error, inputArea.value, clearInputError);
    inputPanel.append(inputErrorBar);
  }

  function applyFormat(): void {
    const result = beautifyJsonText(inputArea.value);
    if (result.ok && result.output !== undefined) {
      inputArea.value = result.output;
      refreshInputStats();
      showToast('JSON 已格式化');
    } else if (result.error) {
      showInputError(result.error);
    }
  }

  function applyCompress(): void {
    const result = compressJsonText(inputArea.value);
    if (result.ok && result.output !== undefined) {
      inputArea.value = result.output;
      refreshInputStats();
      showToast('JSON 已压缩');
    } else if (result.error) {
      showInputError(result.error);
    }
  }

  const formatBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn',
      title: '将输入区内容按 JSON 解析并缩进格式化',
      onclick: () => applyFormat(),
    },
    iconBolt(),
    '格式化',
  );

  const sampleBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost',
      title: '填入当前源格式的示例数据',
      onclick: () => {
        inputArea.value = SAMPLE[source];
        refreshInputStats();
        clearInputError();
        showToast(`已填入 ${FORMAT_LABELS[source]} 示例`);
      },
    },
    '示例',
  );

  const inputPanel = h(
    'section',
    { className: 'panel', 'aria-label': '输入面板' },
    h(
      'div',
      { className: 'panel-bar' },
      h('span', { className: 'panel-title' }, '输入 · INPUT'),
      h('span', { className: 'bar-spacer' }),
      formatBtn,
      sampleBtn,
    ),
    inputArea,
  );

  /* ---------------- 输出面板 ---------------- */

  const outputArea = h('pre', {
    className: 'code-area output-area',
    'aria-label': '输出区',
    tabindex: '0',
  });

  const outputStats = h('span', { className: 'status-item' }, '等待转换');

  function setOutput(text: string): void {
    outputArea.textContent = text;
    outputStats.textContent = `${text.length} 字符 · ${lineCount(text)} 行 · ${byteLength(text)} B`;
  }

  let outputErrorBar: HTMLElement | null = null;
  function clearOutputError(): void {
    outputErrorBar?.remove();
    outputErrorBar = null;
  }
  function showOutputError(error: ConvertError): void {
    clearOutputError();
    outputErrorBar = createErrorBar(error, inputArea.value, clearOutputError);
    outputPanel.append(outputErrorBar);
  }

  const copyBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn',
      title: '复制输出结果到剪贴板',
      onclick: async () => {
        const text = outputArea.textContent ?? '';
        if (text === '') {
          showToast('暂无内容可复制', 'err');
          return;
        }
        try {
          await navigator.clipboard.writeText(text);
          showToast('已复制到剪贴板');
        } catch {
          // file:// 或权限被拒绝时降级：选中内容让用户手动复制
          const range = document.createRange();
          range.selectNodeContents(outputArea);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          showToast('已选中内容，请按 Ctrl/Cmd+C 复制');
        }
      },
    },
    iconCopy(),
    '复制',
  );

  const clearBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost',
      title: '清空输入与输出',
      onclick: () => {
        inputArea.value = '';
        outputArea.textContent = '';
        refreshInputStats();
        outputStats.textContent = '等待转换';
        clearInputError();
        clearOutputError();
        inputArea.focus();
      },
    },
    iconTrash(),
    '清空',
  );

  const outputPanel = h(
    'section',
    { className: 'panel', 'aria-label': '输出面板' },
    h(
      'div',
      { className: 'panel-bar' },
      h('span', { className: 'panel-title' }, '输出 · OUTPUT'),
      h('span', { className: 'bar-spacer' }),
      copyBtn,
      clearBtn,
    ),
    h(
      'div',
      { style: 'flex:1; min-height:0; display:flex; flex-direction:column;' },
      outputArea,
      h(
        'div',
        {
          style:
            'flex:none; padding:8px 14px; border-top:1px solid var(--border); color:var(--text-faint); font-size:12px;',
        },
        '转换完全在本地浏览器内完成，不会发送任何网络请求。',
      ),
    ),
  );

  /* ---------------- 转换与快捷键 ---------------- */

  function runConvert(): void {
    clearInputError();
    clearOutputError();
    const result = convert(inputArea.value, source, target);
    if (result.ok && result.output !== undefined) {
      setOutput(result.output);
      showToast(`${FORMAT_LABELS[source]} → ${FORMAT_LABELS[target]} 完成`);
    } else if (result.error) {
      showInputError(result.error);
      showOutputError(result.error);
      outputArea.textContent = '';
      outputStats.textContent = '转换失败';
    }
  }

  inputArea.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = inputArea.selectionStart;
      const end = inputArea.selectionEnd;
      inputArea.value = `${inputArea.value.slice(0, start)}  ${inputArea.value.slice(end)}`;
      inputArea.selectionStart = inputArea.selectionEnd = start + 2;
      refreshInputStats();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runConvert();
    }
  });

  /* ---------------- 中间控制列 ---------------- */

  const sourceSelect = createFormatSelect(source, fmt => {
    source = fmt;
    clearInputError();
  });
  const targetSelect = createFormatSelect(target, fmt => {
    target = fmt;
    clearOutputError();
  });

  const swapBtn = h(
    'button',
    {
      type: 'button',
      className: 'swap-btn',
      title: '交换源格式与目标格式',
      'aria-label': '交换格式',
      onclick: () => {
        const prevSource = source;
        const prevTarget = target;
        source = prevTarget;
        target = prevSource;
        sourceSelect.setValue(source);
        targetSelect.setValue(target);
        rotated = !rotated;
        swapBtn.classList.toggle('rotated', rotated);
      },
    },
    iconSwap(),
  );

  const convertBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary',
      title: '执行转换（Ctrl/Cmd + Enter）',
      onclick: () => runConvert(),
    },
    iconArrowRight(),
    '转换',
  );

  const compressBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn',
      title: '将输入区 JSON 压缩为单行',
      onclick: () => applyCompress(),
    },
    iconMinify(),
    'JSON 压缩',
  );

  const formatJsonBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn',
      title: '格式化输入区 JSON',
      onclick: () => applyFormat(),
    },
    iconBolt(),
    'JSON 格式化',
  );

  const controlColumn = h(
    'div',
    { className: 'control-column' },
    h(
      'div',
      { className: 'control-group' },
      h('p', { className: 'control-label' }, '源格式 · FROM'),
      sourceSelect.element,
    ),
    h('div', { className: 'swap-wrap' }, swapBtn),
    h(
      'div',
      { className: 'control-group' },
      h('p', { className: 'control-label' }, '目标格式 · TO'),
      targetSelect.element,
    ),
    h('div', { className: 'control-divider' }),
    h('div', { className: 'convert-wrap' }, convertBtn),
    h('div', { className: 'tool-mini' }, formatJsonBtn, compressBtn),
  );

  /* ---------------- 组装页面 ---------------- */

  const header = h(
    'header',
    { className: 'app-header' },
    h('span', { className: 'brand-mark' }, iconTerminal()),
    h(
      'div',
      { className: 'brand' },
      'DevForge',
      h(
        'span',
        { className: 'brand-sub' },
        '数据格式互转 · JSON / YAML / XML / CSV / TOML / JSON5 / INI / Properties / Query',
      ),
    ),
    h(
      'span',
      { className: 'offline-badge', title: '所有处理均在本地完成' },
      h('span', { className: 'offline-dot' }),
      '本地运行 · 可离线',
    ),
  );

  const workspace = h('main', { className: 'workspace' }, inputPanel, controlColumn, outputPanel);

  const statusBar = h(
    'footer',
    { className: 'status-bar' },
    inputStats,
    h('span', { className: 'status-right' }, outputStats),
  );

  // 初始化示例数据
  inputArea.value = SAMPLE.json;
  refreshInputStats();

  return h(
    'div',
    { style: 'height:100%; display:flex; flex-direction:column;' },
    header,
    workspace,
    statusBar,
  );
}
