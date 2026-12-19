(() => {
  'use strict';

  const svg = (paths) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

  const ICONS = {
    home: svg(
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    ),
    dedupe: svg(
      '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    ),
    parser: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>'),
    format: svg(
      '<path d="M8 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1"/><path d="M16 3h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1"/>',
    ),
    convert: svg(
      '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
    ),
    signer: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>'),
    media: svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/>'),
  };

  /** 聚合工具清单（6 个功能入口，源码均在本地 projects/ 下） */
  const TOOLS = [
    {
      id: 'data-dupe-check',
      name: 'DataDedup',
      zh: '数据查重',
      repo: 'projects/data-dupe-check',
      category: '数据处理',
      entry: '/tools/data-dupe-check/',
      accent: '#22d3ee',
      icon: ICONS.dedupe,
      desc: '粘贴或输入文本数据，自动识别分隔符并高亮重复项，统计总项数、唯一项与重复次数，一键复制文本报告。',
      tags: ['去重', '重复项统计', '纯本地'],
    },
    {
      id: 'data-parser-kit',
      name: 'DataForge',
      zh: '数据整理',
      repo: 'projects/data-parser-kit',
      category: '数据处理',
      entry: '/tools/data-parser-kit/',
      accent: '#34d399',
      icon: ICONS.parser,
      desc: '粘贴文本或上传 txt / csv / xls / xlsx，自动识别表头与分隔符，支持列排序、多选筛选、全局搜索与分页。',
      tags: ['Excel / CSV', '智能表头', '排序筛选'],
    },
    {
      id: 'data-format-kit',
      name: 'DevForge',
      zh: '格式互转',
      repo: 'projects/data-format-kit',
      category: '格式转换',
      entry: '/tools/data-format-kit/',
      accent: '#a78bfa',
      icon: ICONS.format,
      desc: 'JSON / YAML / XML / CSV / TOML / JSON5 / INI / Properties / Query String 九种格式任意双向互转，全部在浏览器本地完成，可离线使用。',
      tags: ['9 种格式', '双向互转', '离线可用'],
    },
    {
      id: 'file-convert',
      name: 'ForgeConvert',
      zh: '文件转换台',
      repo: 'projects/file-convert',
      category: '格式转换',
      entry: '/tools/file-convert/',
      accent: '#f59e0b',
      icon: ICONS.convert,
      desc: '上传文件自动识别源格式，选择目标格式后由服务端引擎完成转换并下载，覆盖 PDF、DOCX、XLSX、CSV、JSON、TXT、HTML、MD、SQL。',
      tags: ['PDF / Office', '72 条通路', '服务端引擎'],
    },
    {
      id: 'json-signer',
      name: 'JSON Signer',
      zh: '签名工具',
      repo: 'projects/json-signer',
      category: '安全工具',
      entry: '/tools/json-signer/',
      accent: '#fb7185',
      icon: ICONS.signer,
      desc: '对 JSON 原始字符串做 MD5、SHA256withRSA 签名或 AES 加密，支持 PKCS#1 / PKCS#8 私钥与 2048 / 3072 / 4096 位 RSA 密钥对生成、128 / 192 / 256 位 AES 密钥生成。',
      tags: ['MD5', 'RSA / AES', '密钥生成'],
    },
    {
      id: 'media-switch',
      name: 'MediaForge',
      zh: '音视频转码',
      repo: 'projects/media-switch',
      category: '媒体处理',
      entry: '/tools/media-switch',
      accent: '#d946ef',
      icon: ICONS.media,
      desc: '浏览器端音视频格式转换：上传视频或音频，选择目标格式、分辨率、码率与帧率，由服务端 ffmpeg 完成转码 / 压缩 / 提取音频，并实时推送进度。',
      tags: ['音视频转码', '压缩 / 提取音频', '实时进度'],
    },
  ];

  const state = {
    category: '全部',
    query: '',
    status: {},
    statusLoaded: false,
    frameSrc: '',
  };

  const $ = (sel) => document.querySelector(sel);

  const els = {
    nav: $('#nav'),
    crumbs: $('#crumbs'),
    topStatus: $('#topStatus'),
    searchBox: $('#searchBox'),
    searchInput: $('#searchInput'),
    refreshBtn: $('#refreshBtn'),
    viewHome: $('#viewHome'),
    viewTool: $('#viewTool'),
    chips: $('#chips'),
    count: $('#count'),
    grid: $('#grid'),
    empty: $('#empty'),
    hubState: $('#hubState'),
    hubBar: $('#hubBar'),
    heroNodes: $('#heroNodes'),
    toolIcon: $('#toolIcon'),
    toolName: $('#toolName'),
    toolDesc: $('#toolDesc'),
    toolTags: $('#toolTags'),
    toolStatus: $('#toolStatus'),
    openNewBtn: $('#openNewBtn'),
    backBtn: $('#backBtn'),
    frameWrap: document.querySelector('.frame-wrap'),
    frameLoading: $('#frameLoading'),
    toolFrame: $('#toolFrame'),
  };

  /* ---------------- 渲染 ---------------- */

  function renderNav() {
    const homeItem = `
      <a class="nav-item" href="#/" data-nav="home" style="--accent:#a5b4fc">
        <span class="nav-icon">${ICONS.home}</span>
        <span class="nav-label">总览</span>
      </a>`;
    const toolItems = TOOLS.map(
      (t) => `
      <a class="nav-item" href="#/tool/${t.id}" data-nav="${t.id}" style="--accent:${t.accent}">
        <span class="nav-icon">${t.icon}</span>
        <span class="nav-label">${t.name}<small>${t.zh}</small></span>
        <i class="nav-dot" data-status="${t.id}"></i>
      </a>`,
    ).join('');
    els.nav.innerHTML = `
      <div class="nav-title"><span>工作台</span></div>
      ${homeItem}
      <div class="nav-title"><span>工具</span><span class="nav-count">${TOOLS.length}</span></div>
      ${toolItems}`;
  }

  function renderHeroNodes() {
    const cx = 160;
    const cy = 132;
    const rx = 122;
    const ry = 98;
    els.heroNodes.innerHTML = TOOLS.map((t, i) => {
      const angle = ((-90 + i * 60) * Math.PI) / 180;
      const x = (cx + rx * Math.cos(angle)).toFixed(1);
      const y = (cy + ry * Math.sin(angle)).toFixed(1);
      return `<span class="hero-node" style="left:${x}px;top:${y}px;--accent:${t.accent};--delay:${(i * 0.45).toFixed(2)}s">${t.icon}</span>`;
    }).join('');
  }

  function categories() {
    return ['全部', ...new Set(TOOLS.map((t) => t.category))];
  }

  function categoryCount(cat) {
    return cat === '全部' ? TOOLS.length : TOOLS.filter((t) => t.category === cat).length;
  }

  function renderChips() {
    els.chips.innerHTML = categories()
      .map(
        (c) =>
          `<button class="chip${c === state.category ? ' active' : ''}" type="button" data-category="${c}">${c}<span class="chip-count">${categoryCount(c)}</span></button>`,
      )
      .join('');
  }

  function filteredTools() {
    const q = state.query.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (state.category !== '全部' && t.category !== state.category) return false;
      if (!q) return true;
      const haystack = [t.name, t.zh, t.desc, t.repo, t.category, ...t.tags].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderGrid() {
    const list = filteredTools();
    els.count.textContent = `共 ${list.length} 个工具`;
    els.empty.hidden = list.length > 0;
    els.grid.innerHTML = list
      .map(
        (t, i) => `
      <a class="card" href="#/tool/${t.id}" style="--accent:${t.accent};--delay:${(i * 0.05).toFixed(2)}s">
        <div class="card-top">
          <span class="card-icon">${t.icon}</span>
          <div class="card-meta">
            <span class="card-cat">${t.category}</span>
            <span class="status" data-status="${t.id}"><i></i><span>检测中</span></span>
          </div>
        </div>
        <h3>${t.name}<span class="zh">${t.zh}</span></h3>
        <p>${t.desc}</p>
        <div class="tags">${t.tags.map((tag) => `<span class="tag">${tag}</span>`).join('')}</div>
        <div class="card-foot">
          <span class="repo">${t.repo}</span>
          <span class="open">打开 →</span>
        </div>
      </a>`,
      )
      .join('');
    updateStatusEls();
  }

  function updateStatusEls() {
    document.querySelectorAll('[data-status]').forEach((el) => {
      const id = el.dataset.status;
      if (!id) return;
      const s = state.status[id];
      let cls = '';
      let text = '检测中';
      if (s) {
        if (s.ok) {
          cls = 'ok';
          text = '在线';
        } else {
          cls = 'off';
          text = s.built === false ? '未构建' : '离线';
        }
      }
      if (el.classList.contains('nav-dot')) {
        el.classList.toggle('ok', cls === 'ok');
        el.classList.toggle('off', cls === 'off');
        el.title = text;
        return;
      }
      el.classList.remove('ok', 'off');
      if (cls) el.classList.add(cls);
      const label = el.querySelector('span');
      if (label) label.textContent = text;
    });

    if (!state.statusLoaded) return;
    const total = TOOLS.length;
    const online = TOOLS.filter((t) => state.status[t.id] && state.status[t.id].ok).length;
    const pct = total ? Math.round((online / total) * 100) : 0;

    els.hubState.classList.remove('ok', 'warn', 'bad');
    els.topStatus.classList.remove('ok', 'warn', 'bad');
    if (online === total) {
      els.hubState.classList.add('ok');
      els.topStatus.classList.add('ok');
      els.hubState.querySelector('.hub-state-row span').textContent = `全部服务在线（${online}/${total}）`;
      els.topStatus.querySelector('span').textContent = `${online}/${total} 在线`;
    } else {
      const level = online === 0 ? 'bad' : 'warn';
      els.hubState.classList.add(level);
      els.topStatus.classList.add(level);
      els.hubState.querySelector('.hub-state-row span').textContent = `部分服务离线（${online}/${total}）`;
      els.topStatus.querySelector('span').textContent = `${online}/${total} 在线`;
    }
    els.hubBar.style.width = `${pct}%`;
  }

  async function refreshStatus() {
    els.refreshBtn.classList.add('spin');
    try {
      const res = await fetch('/api/hub/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.status = data.tools || {};
      state.statusLoaded = true;
    } catch {
      state.statusLoaded = true;
      state.status = {};
      els.hubState.classList.remove('ok', 'warn');
      els.hubState.classList.add('bad');
      els.hubState.querySelector('.hub-state-row span').textContent = '状态检测失败';
      els.topStatus.classList.remove('ok', 'warn', 'bad');
      els.topStatus.classList.add('off');
      els.topStatus.querySelector('span').textContent = '状态未知';
      els.hubBar.style.width = '0%';
      els.refreshBtn.classList.remove('spin');
      return;
    }
    els.refreshBtn.classList.remove('spin');
    updateStatusEls();
  }

  /* ---------------- 路由 ---------------- */

  function setActiveNav(key) {
    els.nav.querySelectorAll('.nav-item').forEach((a) => {
      a.classList.toggle('active', a.dataset.nav === key);
    });
  }

  function showHome() {
    els.viewHome.hidden = false;
    els.viewTool.hidden = true;
    els.searchBox.hidden = false;
    els.crumbs.innerHTML = '<strong>总览</strong>';
    setActiveNav('home');
    document.title = 'Nebula Hub · 星云工具箱';
  }

  function showTool(tool) {
    els.viewHome.hidden = true;
    els.viewTool.hidden = false;
    els.searchBox.hidden = true;
    els.crumbs.innerHTML = `<a href="#/">总览</a><span class="sep">/</span><strong>${tool.name} · ${tool.zh}</strong>`;
    setActiveNav(tool.id);

    els.viewTool.style.setProperty('--accent', tool.accent);
    els.toolIcon.innerHTML = tool.icon;
    els.toolName.innerHTML = `${tool.name}<small>${tool.zh}</small>`;
    els.toolDesc.textContent = tool.desc;
    els.toolTags.innerHTML = tool.tags.map((tag) => `<span class="tag">${tag}</span>`).join('');
    els.toolStatus.dataset.status = tool.id;
    els.openNewBtn.href = tool.entry;

    if (state.frameSrc !== tool.entry) {
      state.frameSrc = tool.entry;
      els.frameLoading.hidden = false;
      els.toolFrame.src = tool.entry;
    }
    updateStatusEls();
    document.title = `${tool.name} · ${tool.zh} — Nebula Hub`;
  }

  function applyRoute() {
    const hash = location.hash.replace(/^#\/?/, '');
    const match = hash.match(/^tool\/([A-Za-z0-9_-]+)/);
    const tool = match ? TOOLS.find((t) => t.id === match[1]) : null;
    if (tool) showTool(tool);
    else showHome();
  }

  /* ---------------- 事件 ---------------- */

  els.chips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-category]');
    if (!chip) return;
    state.category = chip.dataset.category;
    renderChips();
    renderGrid();
  });

  els.searchInput.addEventListener('input', () => {
    state.query = els.searchInput.value;
    renderGrid();
  });

  els.backBtn.addEventListener('click', () => {
    location.hash = '#/';
  });

  els.refreshBtn.addEventListener('click', () => {
    refreshStatus();
  });

  els.toolFrame.addEventListener('load', () => {
    els.frameLoading.hidden = true;
  });

  window.addEventListener('hashchange', applyRoute);

  window.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (e.key === '/' && !typing && !els.viewHome.hidden) {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === 'Escape' && target === els.searchInput) {
      els.searchInput.value = '';
      state.query = '';
      renderGrid();
      els.searchInput.blur();
    }
  });

  /* ---------------- 启动 ---------------- */

  renderNav();
  renderHeroNodes();
  renderChips();
  renderGrid();
  applyRoute();
  refreshStatus();
  setInterval(refreshStatus, 20000);
})();
