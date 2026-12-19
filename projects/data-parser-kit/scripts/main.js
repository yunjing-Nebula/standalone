/* ===== State ===== */
let allData = [];
let filteredData = [];
let headers = [];
let currentPage = 1;
let pageSize = 20;
let sortCol = -1;
let sortDir = 'none';
let globalSearch = '';
let columnFilters = new Map();
let filterDropdownOpen = null;

/* ===== Known field keywords & bigrams ===== */
const KNOWN_KEYWORDS = new Set([
  'device', 'no', 'order', 'process', 'id', 'cnt', 'count', 'num',
  'name', 'type', 'status', 'date', 'time', 'value', 'result',
  'code', 'msg', 'message', 'desc', 'description', 'index', 'key'
]);

const KNOWN_BIGRAMS = new Set([
  'device no', 'order_process id', 'serial no', 'part no', 'lot id',
  'process id', 'order id', 'product name', 'batch no', 'test result',
  'create time', 'update time', 'user name', 'user id', 'item no',
  'item id', 'box no', 'factory id', 'line id', 'station id'
]);

/* ===== Init ===== */
document.addEventListener('DOMContentLoaded', init);

function init() {
  const pasteArea = document.getElementById('paste-area');
  const uploadZone = document.getElementById('upload-zone');
  const fileInput = document.getElementById('file-input');

  document.getElementById('btn-parse').addEventListener('click', () => parseText(pasteArea.value));
  document.getElementById('btn-clear-input').addEventListener('click', () => { pasteArea.value = ''; pasteArea.focus(); });
  document.getElementById('btn-example').addEventListener('click', loadExample);
  document.getElementById('global-search').addEventListener('input', debounce(handleSearch, 200));
  document.getElementById('page-size').addEventListener('change', handlePageSizeChange);
  document.getElementById('btn-clear-file').addEventListener('click', clearFile);
  document.getElementById('btn-edit-headers').addEventListener('click', toggleHeaderEditor);
  document.getElementById('btn-apply-headers').addEventListener('click', applyHeaderEdit);
  document.getElementById('btn-cancel-headers').addEventListener('click', () => { document.getElementById('header-editor').hidden = true; });

  uploadZone.addEventListener('click', (e) => {
    if (e.target.tagName !== 'LABEL' && e.target.tagName !== 'INPUT') fileInput.click();
  });
  uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
  uploadZone.addEventListener('drop', handleFileDrop);
  fileInput.addEventListener('change', (e) => { if (e.target.files[0]) handleFile(e.target.files[0]); });

  document.addEventListener('click', (e) => {
    if (filterDropdownOpen && !e.target.closest('.col-filter-wrap')) closeFilterDropdown();
  });
}

/* ===== Example Data ===== */
function loadExample() {
  document.getElementById('paste-area').value =
    '消息 摘要 结果1 剖析 状态 device no order_process id cnt\n' +
    '20260416005 176 3\n' +
    '20260416005 146 3\n' +
    '0173061017 304 2\n' +
    '01M01FHC2D 299 2\n' +
    '06M029LF6I 362 2\n' +
    'S02MOJDW0C 2084 2\n' +
    'S02MOJTLPO 1114 2\n' +
    'S02M0JTLQ0 1114 2\n' +
    'S02MOJTLRO 1114 2\n' +
    'S02M0JUD60 1114 2';
}

/* ===== File Handling ===== */
function handleFileDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
}

function handleFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  showFileInfo(file.name);
  if (ext === 'csv' || ext === 'txt') {
    const reader = new FileReader();
    reader.onload = (e) => {
      document.getElementById('paste-area').value = e.target.result;
      parseText(e.target.result);
    };
    reader.readAsText(file);
  } else if (ext === 'xls' || ext === 'xlsx') {
    if (typeof XLSX === 'undefined') {
      alert('Excel 支持库正在加载，请稍后重试。');
      clearFile();
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const text = XLSX.utils.sheet_to_csv(ws, { FS: '\t', RS: '\n' });
        document.getElementById('paste-area').value = text;
        parseText(text);
      } catch (err) {
        alert('Excel 文件解析失败: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    alert('不支持的文件格式，请上传 .txt / .csv / .xls / .xlsx 文件。');
    clearFile();
  }
}

function showFileInfo(name) {
  const el = document.getElementById('file-info');
  document.getElementById('file-name').textContent = name;
  el.hidden = false;
}

function clearFile() {
  document.getElementById('file-info').hidden = true;
  document.getElementById('file-input').value = '';
}

/* ===== Text Parsing ===== */
function parseText(text) {
  if (!text || !text.trim()) return;
  const lines = text.trim().split(/\r?\n/).filter(l => l.trim());
  if (lines.length === 0) return;

  // Detect separator type
  const sepType = detectSeparator(lines[0]);

  // Parse all lines into token arrays
  const allTokens = lines.map(line => splitLine(line, sepType));

  // Detect header and column count
  let headerNames;
  let dataStartIdx;
  const firstCount = allTokens[0].length;
  const secondCount = allTokens.length > 1 ? allTokens[1].length : firstCount;

  const isHeader = detectHeader(allTokens, firstCount, secondCount);

  if (isHeader) {
    headerNames = buildHeaderNames(allTokens[0], secondCount);
    dataStartIdx = 1;
  } else {
    const maxCols = Math.max(...allTokens.map(t => t.length));
    headerNames = Array.from({ length: maxCols }, (_, i) => '列' + (i + 1));
    dataStartIdx = 0;
  }

  // Build data rows
  const numCols = headerNames.length;
  const rows = [];
  for (let i = dataStartIdx; i < allTokens.length; i++) {
    const row = [];
    for (let j = 0; j < numCols; j++) {
      row.push(j < allTokens[i].length ? allTokens[i][j] : '');
    }
    rows.push(row);
  }

  // Update state and render
  headers = headerNames;
  allData = rows;
  filteredData = [...rows];
  currentPage = 1;
  sortCol = -1;
  sortDir = 'none';
  globalSearch = '';
  columnFilters = new Map();
  document.getElementById('global-search').value = '';

  document.getElementById('result-section').hidden = false;
  document.getElementById('stat-filtered-wrap').hidden = true;
  renderTable();
}

function detectSeparator(line) {
  if (line.includes('\t')) return 'tab';
  if (line.includes(',')) return 'comma';
  return 'space';
}

function splitLine(line, sepType) {
  switch (sepType) {
    case 'tab': return line.split('\t').map(s => s.trim()).filter(s => s !== '');
    case 'comma': return parseCSVLine(line);
    default: return line.trim().split(/\s+/).filter(s => s !== '');
  }
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = false;
      } else { current += ch; }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { result.push(current.trim()); current = ''; }
      else current += ch;
    }
  }
  result.push(current.trim());
  return result.filter(s => s !== '');
}

function detectHeader(allTokens, firstCount, secondCount) {
  // Case 1: First line has more tokens than second → multi-word header
  if (firstCount > secondCount && allTokens.length > 1) return true;

  // Case 2: Same count, check for known keywords
  if (firstCount === secondCount && allTokens.length > 1) {
    const firstLine = allTokens[0].map(t => t.toLowerCase());
    const matchCount = firstLine.filter(t => KNOWN_KEYWORDS.has(t)).length;
    if (matchCount >= 2) return true;
    // Also check if second line looks numeric (data) and first doesn't
    const secondNumeric = allTokens[1].filter(t => !isNaN(Number(t)) && t !== '').length;
    if (secondNumeric > allTokens[1].length * 0.5) return true;
  }

  return false;
}

function buildHeaderNames(headerTokens, numDataCols) {
  const totalTokens = headerTokens.length;

  if (totalTokens === numDataCols) return [...headerTokens];

  if (totalTokens > numDataCols) {
    // Try bigram-aware parsing at different start positions
    let bestResult = null;
    let bestScore = -1;

    const maxStart = Math.max(0, totalTokens - numDataCols);

    for (let start = 0; start <= maxStart; start++) {
      const result = tryBigramParse(headerTokens, start, numDataCols);
      if (result && result.score > bestScore) {
        bestScore = result.score;
        bestResult = result.names;
      }
    }

    if (bestResult && bestScore >= 0) return bestResult;

    // Fallback: first (N-1) cols get 1 token each, last col gets remainder
    const names = headerTokens.slice(0, numDataCols - 1);
    names.push(headerTokens.slice(numDataCols - 1).join(' '));
    return names;
  }

  // Fewer header tokens than data columns — pad with generated names
  const names = [...headerTokens];
  for (let i = names.length; i < numDataCols; i++) {
    names.push('列' + (i + 1));
  }
  return names;
}

function tryBigramParse(tokens, start, numCols) {
  const remaining = tokens.length - start;
  if (remaining < numCols) return null;

  // Find all known bigram positions in the substring
  const bigrams = new Map(); // position -> bigram string
  for (let i = start; i < tokens.length - 1; i++) {
    const bigram = (tokens[i] + ' ' + tokens[i + 1]).toLowerCase();
    if (KNOWN_BIGRAMS.has(bigram)) {
      if (!bigrams.has(i) && !bigrams.has(i - 1)) {
        bigrams.set(i, tokens[i] + ' ' + tokens[i + 1]);
      }
    }
  }

  // Greedily build column names from the start position
  const names = [];
  let pos = start;
  let recognizedCount = 0;

  while (names.length < numCols && pos < tokens.length) {
    const colsLeft = numCols - names.length;
    const tokensLeft = tokens.length - pos;

    if (colsLeft === 1) {
      // Last column gets all remaining tokens
      names.push(tokens.slice(pos).join(' '));
      pos = tokens.length;
      break;
    }

    // Check if current position starts a known bigram
    const bigramKey = (tokens[pos] + ' ' + (tokens[pos + 1] || '')).toLowerCase();
    if (bigrams.has(pos)) {
      names.push(bigrams.get(pos));
      pos += 2;
      recognizedCount++;
    } else {
      names.push(tokens[pos]);
      pos += 1;
    }
  }

  if (names.length !== numCols || pos < tokens.length) return null;

  // Score: recognized bigrams * 10, minus unused leading tokens penalty
  const usedTokens = pos - start;
  const score = recognizedCount * 10;

  return { names, score };
}

/* ===== Table Rendering ===== */
function renderTable() {
  updateStats();
  renderHeader();
  renderBody();
  renderPagination();
}

function updateStats() {
  document.getElementById('stat-rows').textContent = allData.length;
  document.getElementById('stat-cols').textContent = headers.length;
  const fWrap = document.getElementById('stat-filtered-wrap');
  if (filteredData.length !== allData.length) {
    fWrap.hidden = false;
    document.getElementById('stat-filtered').textContent = filteredData.length;
  } else {
    fWrap.hidden = true;
  }
}

function renderHeader() {
  const tr = document.getElementById('table-header');
  tr.innerHTML = '';

  // Row number column
  const thNum = document.createElement('th');
  thNum.style.width = '44px';
  thNum.textContent = '#';
  tr.appendChild(thNum);

  headers.forEach((name, i) => {
    const th = document.createElement('th');

    const wrap = document.createElement('div');
    wrap.className = 'th-content';

    // Sort indicator + click handler
    const nameSpan = document.createElement('span');
    nameSpan.textContent = name;
    nameSpan.style.cursor = 'pointer';
    nameSpan.addEventListener('click', () => handleSort(i));

    const sortInd = document.createElement('span');
    sortInd.className = 'sort-indicator';
    sortInd.innerHTML = '<span>&#9650;</span><span>&#9660;</span>';

    wrap.appendChild(nameSpan);
    wrap.appendChild(sortInd);

    if (sortCol === i && sortDir === 'asc') { th.classList.add('sort-asc'); th.classList.add('sortable'); }
    else if (sortCol === i && sortDir === 'desc') { th.classList.add('sort-desc'); th.classList.add('sortable'); }
    else { th.classList.add('sortable'); }

    // Column filter button
    const filterWrap = document.createElement('div');
    filterWrap.className = 'col-filter-wrap';

    const filterBtn = document.createElement('button');
    filterBtn.className = 'col-filter-btn';
    if (columnFilters.has(i)) filterBtn.classList.add('active');
    filterBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';

    if (columnFilters.has(i)) {
      const badge = document.createElement('span');
      badge.className = 'filter-badge';
      badge.textContent = columnFilters.get(i).length;
      filterBtn.appendChild(badge);
    }

    filterBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleFilterDropdown(i, filterBtn); });
    filterWrap.appendChild(filterBtn);

    th.appendChild(wrap);
    th.appendChild(filterWrap);
    tr.appendChild(th);
  });
}

function renderBody() {
  const tbody = document.getElementById('table-body');
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, filteredData.length);
  const pageData = filteredData.slice(start, end);

  if (pageData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="' + (headers.length + 1) + '" style="text-align:center;padding:40px;color:var(--text-secondary);">无匹配数据</td></tr>';
    return;
  }

  let html = '';
  pageData.forEach((row, i) => {
    const globalIdx = allData.indexOf(row);
    html += '<tr>';
    html += '<td class="row-num">' + (globalIdx + 1) + '</td>';
    row.forEach((cell) => {
      html += '<td>' + escapeHtml(cell) + '</td>';
    });
    html += '</tr>';
  });
  tbody.innerHTML = html;
}

/* ===== Sorting ===== */
function handleSort(colIdx) {
  if (sortCol === colIdx) {
    if (sortDir === 'asc') sortDir = 'desc';
    else if (sortDir === 'desc') { sortDir = 'none'; sortCol = -1; }
    else sortDir = 'asc';
  } else {
    sortCol = colIdx;
    sortDir = 'asc';
  }
  applyAllFilters();
  renderTable();
}

function sortData(data) {
  if (sortCol === -1 || sortDir === 'none') return data;
  const sorted = [...data];
  const dir = sortDir === 'asc' ? 1 : -1;
  sorted.sort((a, b) => {
    const va = a[sortCol] || '';
    const vb = b[sortCol] || '';
    const na = Number(va);
    const nb = Number(vb);
    if (!isNaN(na) && !isNaN(nb) && va !== '' && vb !== '') return (na - nb) * dir;
    return va.localeCompare(vb) * dir;
  });
  return sorted;
}

/* ===== Filtering ===== */
function applyAllFilters() {
  let data = [...allData];

  // Global search
  if (globalSearch) {
    const q = globalSearch.toLowerCase();
    data = data.filter(row => row.some(cell => cell.toLowerCase().includes(q)));
  }

  // Column filters
  columnFilters.forEach((values, colIdx) => {
    if (values.length > 0) {
      data = data.filter(row => values.includes(row[colIdx] || ''));
    }
  });

  // Sort
  filteredData = sortData(data);
  currentPage = 1;
}

function handleSearch() {
  globalSearch = document.getElementById('global-search').value.trim();
  applyAllFilters();
  renderTable();
}

/* ===== Filter Dropdown ===== */
function toggleFilterDropdown(colIdx, btnEl) {
  if (filterDropdownOpen === colIdx) { closeFilterDropdown(); return; }
  closeFilterDropdown();
  filterDropdownOpen = colIdx;

  const dropdown = document.createElement('div');
  dropdown.className = 'col-filter-dropdown';

  // Unique values
  const uniqueVals = [...new Set(allData.map(row => row[colIdx] || ''))].sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  const activeFilters = columnFilters.get(colIdx) || [];

  // Search input
  const searchWrap = document.createElement('div');
  searchWrap.className = 'filter-search-wrap';
  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'filter-search';
  searchInput.placeholder = '搜索值...';
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.toLowerCase();
    optionsWrap.querySelectorAll('.filter-option').forEach(opt => {
      opt.style.display = opt.dataset.value.toLowerCase().includes(q) ? '' : 'none';
    });
  });
  searchInput.addEventListener('click', (e) => e.stopPropagation());
  searchWrap.appendChild(searchInput);
  dropdown.appendChild(searchWrap);

  // Options list
  const optionsWrap = document.createElement('div');
  optionsWrap.className = 'filter-options';

  uniqueVals.forEach(val => {
    const opt = document.createElement('label');
    opt.className = 'filter-option';
    opt.dataset.value = val;
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = activeFilters.includes(val);
    cb.addEventListener('click', (e) => e.stopPropagation());
    const lbl = document.createElement('span');
    lbl.className = 'filter-option-label';
    lbl.textContent = val || '(空)';
    opt.appendChild(cb);
    opt.appendChild(lbl);
    optionsWrap.appendChild(opt);
  });
  dropdown.appendChild(optionsWrap);

  // Action buttons
  const actions = document.createElement('div');
  actions.className = 'filter-actions';

  const applyBtn = document.createElement('button');
  applyBtn.className = 'btn btn-primary btn-sm';
  applyBtn.textContent = '应用';
  applyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const selected = [];
    optionsWrap.querySelectorAll('input[type="checkbox"]:checked').forEach(cb => {
      selected.push(cb.closest('.filter-option').dataset.value);
    });
    if (selected.length > 0) columnFilters.set(colIdx, selected);
    else columnFilters.delete(colIdx);
    closeFilterDropdown();
    applyAllFilters();
    renderTable();
  });

  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn btn-ghost btn-sm';
  clearBtn.textContent = '清除';
  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    columnFilters.delete(colIdx);
    closeFilterDropdown();
    applyAllFilters();
    renderTable();
  });

  actions.appendChild(applyBtn);
  actions.appendChild(clearBtn);
  dropdown.appendChild(actions);

  btnEl.parentElement.appendChild(dropdown);
}

function closeFilterDropdown() {
  filterDropdownOpen = null;
  document.querySelectorAll('.col-filter-dropdown').forEach(el => el.remove());
}

/* ===== Pagination ===== */
function handlePageSizeChange() {
  pageSize = parseInt(document.getElementById('page-size').value);
  currentPage = 1;
  renderBody();
  renderPagination();
}

function goToPage(page) {
  currentPage = page;
  renderBody();
  renderPagination();
}

function renderPagination() {
  const total = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;

  const nav = document.getElementById('page-nav');
  nav.innerHTML = '';

  const mkBtn = (text, page, disabled, active) => {
    const btn = document.createElement('button');
    btn.className = 'page-btn' + (active ? ' active' : '');
    btn.textContent = text;
    btn.disabled = disabled;
    if (!disabled && !active) btn.addEventListener('click', () => goToPage(page));
    return btn;
  };

  nav.appendChild(mkBtn('\u00AB', 1, currentPage === 1, false));
  nav.appendChild(mkBtn('\u2039', currentPage - 1, currentPage === 1, false));

  const pages = getPageNumbers(currentPage, totalPages);
  pages.forEach(p => {
    if (p === '...') {
      const span = document.createElement('span');
      span.className = 'page-ellipsis';
      span.textContent = '...';
      nav.appendChild(span);
    } else {
      nav.appendChild(mkBtn(String(p), p, false, p === currentPage));
    }
  });

  nav.appendChild(mkBtn('\u203A', currentPage + 1, currentPage === totalPages, false));
  nav.appendChild(mkBtn('\u00BB', totalPages, currentPage === totalPages, false));
}

function getPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [];
  if (current <= 4) {
    for (let i = 1; i <= 5; i++) pages.push(i);
    pages.push('...', total);
  } else if (current >= total - 3) {
    pages.push(1, '...');
    for (let i = total - 4; i <= total; i++) pages.push(i);
  } else {
    pages.push(1, '...');
    for (let i = current - 1; i <= current + 1; i++) pages.push(i);
    pages.push('...', total);
  }
  return pages;
}

/* ===== Header Editor ===== */
function toggleHeaderEditor() {
  const editor = document.getElementById('header-editor');
  const input = document.getElementById('header-editor-input');
  if (editor.hidden) {
    input.value = headers.join(', ');
    editor.hidden = false;
    input.focus();
    input.select();
  } else {
    editor.hidden = true;
  }
}

function applyHeaderEdit() {
  const input = document.getElementById('header-editor-input').value.trim();
  if (!input) return;

  const newHeaders = input.split(',').map(s => s.trim()).filter(s => s);
  if (newHeaders.length === 0) return;

  // Adjust data to match new header count
  const newNumCols = newHeaders.length;
  const newAllData = allData.map(row => {
    const newRow = [];
    for (let j = 0; j < newNumCols; j++) {
      newRow.push(j < row.length ? row[j] : '');
    }
    return newRow;
  });

  headers = newHeaders;
  allData = newAllData;
  columnFilters = new Map();
  sortCol = -1;
  sortDir = 'none';
  applyAllFilters();

  document.getElementById('header-editor').hidden = true;
  renderTable();
}

/* ===== Utilities ===== */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}
