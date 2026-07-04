/* ============================================================
   アイロンビーズ ドット絵エディタ
   ============================================================ */
(() => {
  'use strict';

  /* ---------------- 定数 ---------------- */

  // パーラービーズ参考カラー 60色（20色 × 3ページ）
  const COLORS = [
    // パレット1：基本色
    ['しろ', '#FFFFFF'], ['クリーム', '#F5E6C8'], ['きいろ', '#FFD700'], ['やまぶき', '#F5A623'],
    ['オレンジ', '#FF6600'], ['あか', '#E60012'], ['さくらいろ', '#FFB7C5'], ['ピンク', '#FF69B4'],
    ['マゼンタ', '#E4007F'], ['あかむらさき', '#C71585'], ['むらさき', '#884898'], ['ラベンダー', '#B57EDC'],
    ['あお', '#0068B7'], ['みずいろ', '#87CEEB'], ['パステルブルー', '#AEC6CF'], ['みどり', '#009944'],
    ['きみどり', '#7CFC00'], ['パステルグリーン', '#98FB98'], ['ちゃいろ', '#8B4513'], ['くろ', '#1A1A1A'],
    // パレット2：中間色
    ['アイボリー', '#FFFFF0'], ['ベージュ', '#D2B48C'], ['うすだいだい', '#F4C29E'], ['サーモンピンク', '#FA8072'],
    ['コーラル', '#FF7F50'], ['トマトレッド', '#CC3333'], ['ワインレッド', '#722F37'], ['ローズ', '#FF007F'],
    ['すみれいろ', '#7B68EE'], ['ぐんじょう', '#4169E1'], ['こん', '#191970'], ['ターコイズ', '#40E0D0'],
    ['ティール', '#008080'], ['エメラルド', '#50C878'], ['オリーブ', '#808000'], ['モスグリーン', '#4A6741'],
    ['タン', '#B8926A'], ['チョコレート', '#7B3F00'], ['マルーン', '#800000'], ['スレートグレー', '#708090'],
    // パレット3：パステル・特殊色
    ['パステルイエロー', '#FFFACD'], ['パステルオレンジ', '#FFD8B1'], ['パステルピンク', '#FFD1DC'], ['パステルラベンダー', '#E6E6FA'],
    ['パステルミント', '#B2F5EA'], ['パステルアクア', '#B0E0E6'], ['ライトグレー', '#D3D3D3'], ['グレー', '#808080'],
    ['ダークグレー', '#404040'], ['ゴールド', '#DAA520'], ['シルバー', '#C0C0C0'], ['とうめい（蓄光）', '#ADFF2F'],
    ['ラズベリー', '#E30B5C'], ['ピーチ', '#FFDAB9'], ['ミント', '#98FF98'], ['スカイブルー', '#00BFFF'],
    ['インディゴ', '#4B0082'], ['フォレストグリーン', '#228B22'], ['サンド', '#C2B280'], ['チャコール', '#36454F'],
  ];

  const PAGE_SIZE = 20;
  const PAGES = 3;
  const ZOOMS = [0.5, 0.75, 1, 1.5, 2];
  const BASE_CELL = 24;          // 100%時の1ドットpx
  const EXPORT_CELL = 16;        // PNG書き出し時の1ドットpx
  const MAX_UNDO = 50;
  const MAX_CUSTOM = 8;
  const MAX_GALLERY = 20;
  const MAX_SIZE = 100;
  const TAU = Math.PI * 2;

  const LS_CURRENT = 'beadart.current';
  const LS_GALLERY = 'beadart.gallery';
  const LS_THEME = 'beadart.theme';

  /* ---------------- 状態 ---------------- */

  let W = 29, H = 29;
  let board = newBoard(W, H);    // board[y][x] = '#RRGGBB' | null
  let tool = 'pen';              // 'pen' | 'eraser'
  let selHex = '#E60012';
  let selName = 'あか';
  let zoomIdx = 2;
  let showGrid = true;
  let custom = [];
  let undoStack = [];
  let redoStack = [];
  let dirty = false;             // ギャラリー未保存の変更があるか
  let workId = null;
  let workName = '';
  let createdAt = new Date().toISOString();
  let palettePage = 0;

  /* ---------------- DOM ---------------- */

  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const boardWrap = $('boardWrap');
  const palTrack = $('palTrack');

  /* ---------------- ユーティリティ ---------------- */

  function newBoard(w, h) {
    return Array.from({ length: h }, () => Array(w).fill(null));
  }
  function snapshot() { return board.map((r) => r.slice()); }
  function hasAnyBead() { return board.some((r) => r.some((v) => v)); }

  function normHex(v) {
    if (typeof v !== 'string') return null;
    let m = /^#([0-9a-fA-F]{6})$/.exec(v.trim());
    if (m) return '#' + m[1].toUpperCase();
    m = /^#([0-9a-fA-F]{3})$/.exec(v.trim());
    if (m) return '#' + m[1].split('').map((c) => c + c).join('').toUpperCase();
    return null;
  }

  function normalizeBoard(src, w, h) {
    const b = newBoard(w, h);
    if (!Array.isArray(src)) return b;
    for (let y = 0; y < h; y++) {
      const row = Array.isArray(src[y]) ? src[y] : [];
      for (let x = 0; x < w; x++) b[y][x] = normHex(row[x]);
    }
    return b;
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  function tsName() {
    const d = new Date();
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function defaultName() {
    return `無題 ${fmtDate(new Date().toISOString())}`;
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  /* ---------------- テーマ ---------------- */

  let TH = {};
  function refreshThemeColors() {
    const s = getComputedStyle(document.documentElement);
    TH = {
      bg: s.getPropertyValue('--board-bg').trim(),
      empty: s.getPropertyValue('--bead-empty').trim(),
      grid: s.getPropertyValue('--grid-line').trim(),
      stroke: s.getPropertyValue('--bead-stroke').trim(),
    };
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')
      .setAttribute('content', theme === 'dark' ? '#1f2126' : '#ffffff');
    try { localStorage.setItem(LS_THEME, theme); } catch (_) {}
    refreshThemeColors();
    redrawAll();
  }

  /* ---------------- 描画 ---------------- */

  function cellPx() { return Math.round(BASE_CELL * ZOOMS[zoomIdx]); }

  function drawCell(x, y, cs) {
    const px = x * cs, py = y * cs;
    ctx.fillStyle = TH.bg;
    ctx.fillRect(px, py, cs, cs);
    if (showGrid) {
      ctx.strokeStyle = TH.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 0.5, py); ctx.lineTo(px + 0.5, py + cs);
      ctx.moveTo(px, py + 0.5); ctx.lineTo(px + cs, py + 0.5);
      if (x === W - 1) { ctx.moveTo(px + cs - 0.5, py); ctx.lineTo(px + cs - 0.5, py + cs); }
      if (y === H - 1) { ctx.moveTo(px, py + cs - 0.5); ctx.lineTo(px + cs, py + cs - 0.5); }
      ctx.stroke();
    }
    const v = board[y][x];
    const cx = px + cs / 2, cy = py + cs / 2;
    ctx.beginPath();
    if (v) {
      // ビーズ本体 + 中央の穴
      ctx.arc(cx, cy, cs * 0.42, 0, TAU);
      ctx.fillStyle = v;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = TH.stroke;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, cs * 0.13, 0, TAU);
      ctx.fillStyle = TH.bg;
      ctx.fill();
    } else {
      // 未配置：ペグ穴のリング
      ctx.arc(cx, cy, cs * 0.38, 0, TAU);
      ctx.fillStyle = TH.empty;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, cs * 0.22, 0, TAU);
      ctx.fillStyle = TH.bg;
      ctx.fill();
    }
  }

  function redrawAll() {
    const cs = cellPx();
    const cssW = W * cs, cssH = H * cs;
    // iOS Safariのcanvas面積上限（約16.7Mピクセル）を超えないようDPRを制限
    let dpr = window.devicePixelRatio || 1;
    const MAX_PIXELS = 16000000;
    if (cssW * cssH * dpr * dpr > MAX_PIXELS) dpr = Math.sqrt(MAX_PIXELS / (cssW * cssH));
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = TH.bg;
    ctx.fillRect(0, 0, cssW, cssH);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawCell(x, y, cs);
  }

  /* ---------------- ペイント（rAFバッチ） ---------------- */

  let dirtyCells = new Set();
  let rafId = 0;

  function flushCells() {
    rafId = 0;
    const cs = cellPx();
    dirtyCells.forEach((k) => drawCell(k % 1000, (k / 1000) | 0, cs));
    dirtyCells.clear();
  }

  let drawing = false;
  let strokeChanged = false;
  let pendingSnap = null;
  let lastCell = null;

  function paint(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const v = tool === 'eraser' ? null : selHex;
    if (board[y][x] === v) return;
    board[y][x] = v;
    strokeChanged = true;
    dirtyCells.add(y * 1000 + x);
    if (!rafId) rafId = requestAnimationFrame(flushCells);
  }

  // ブレゼンハムで隙間なく補間
  function paintLine(a, b) {
    let x0 = a.x, y0 = a.y;
    const x1 = b.x, y1 = b.y;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    for (;;) {
      paint(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }

  function evtCell(e) {
    const r = canvas.getBoundingClientRect();
    const cs = cellPx();
    return {
      x: Math.max(0, Math.min(W - 1, Math.floor((e.clientX - r.left) / cs))),
      y: Math.max(0, Math.min(H - 1, Math.floor((e.clientY - r.top) / cs))),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    drawing = true;
    strokeChanged = false;
    pendingSnap = snapshot();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const c = evtCell(e);
    lastCell = c;
    paint(c.x, c.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const coalesced = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const events = coalesced.length ? coalesced : [e];
    for (const ev of events) {
      const c = evtCell(ev);
      paintLine(lastCell, c);
      lastCell = c;
    }
  });

  function endStroke() {
    if (!drawing) return;
    drawing = false;
    if (strokeChanged) {
      pushUndo(pendingSnap);
      markDirty();
    }
    pendingSnap = null;
  }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------------- Undo / Redo ---------------- */

  function pushUndo(snap) {
    undoStack.push(snap);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
    updateHistoryButtons();
  }

  function undo() {
    if (!undoStack.length || drawing) return;
    redoStack.push(snapshot());
    board = undoStack.pop();
    redrawAll();
    markDirty();
    updateHistoryButtons();
  }

  function redo() {
    if (!redoStack.length || drawing) return;
    undoStack.push(snapshot());
    board = redoStack.pop();
    redrawAll();
    markDirty();
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    $('undoBtn').disabled = !undoStack.length;
    $('redoBtn').disabled = !redoStack.length;
  }

  /* ---------------- 自動保存（デバウンス） ---------------- */

  let saveTimer = 0;
  function scheduleAutosave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(LS_CURRENT, JSON.stringify({
          v: 1, name: workName, workId, createdAt,
          width: W, height: H, board, custom, showGrid, zoomIdx,
        }));
      } catch (_) { /* 容量不足時は諦める */ }
    }, 600);
  }

  function markDirty() {
    dirty = true;
    scheduleAutosave();
  }

  function restoreCurrent() {
    let d;
    try { d = JSON.parse(localStorage.getItem(LS_CURRENT)); } catch (_) { return false; }
    if (!d || !Number.isInteger(d.width) || !Number.isInteger(d.height)) return false;
    if (d.width < 1 || d.width > MAX_SIZE || d.height < 1 || d.height > MAX_SIZE) return false;
    W = d.width; H = d.height;
    board = normalizeBoard(d.board, W, H);
    custom = Array.isArray(d.custom) ? d.custom.map(normHex).filter(Boolean).slice(0, MAX_CUSTOM) : [];
    workName = typeof d.name === 'string' ? d.name : '';
    workId = typeof d.workId === 'string' ? d.workId : null;
    createdAt = typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString();
    if (typeof d.showGrid === 'boolean') showGrid = d.showGrid;
    if (Number.isInteger(d.zoomIdx) && d.zoomIdx >= 0 && d.zoomIdx < ZOOMS.length) zoomIdx = d.zoomIdx;
    return true;
  }

  /* ---------------- ツール・グリッド ---------------- */

  function setTool(t) {
    tool = t;
    $('penBtn').setAttribute('aria-pressed', String(t === 'pen'));
    $('eraserBtn').setAttribute('aria-pressed', String(t === 'eraser'));
    canvas.classList.toggle('erasing', t === 'eraser');
    updateColorChips();
  }

  function toggleGrid() {
    showGrid = !showGrid;
    $('gridBtn').setAttribute('aria-pressed', String(showGrid));
    redrawAll();
    scheduleAutosave();
  }

  /* ---------------- ズーム ---------------- */

  function setZoom(i) {
    i = Math.max(0, Math.min(ZOOMS.length - 1, i));
    if (i === zoomIdx) { updateZoomUI(); return; }
    // 表示中心を維持したままズーム
    const oldCs = cellPx();
    const rx = (boardWrap.scrollLeft + boardWrap.clientWidth / 2) / (W * oldCs);
    const ry = (boardWrap.scrollTop + boardWrap.clientHeight / 2) / (H * oldCs);
    zoomIdx = i;
    redrawAll();
    const cs = cellPx();
    boardWrap.scrollLeft = rx * W * cs - boardWrap.clientWidth / 2;
    boardWrap.scrollTop = ry * H * cs - boardWrap.clientHeight / 2;
    updateZoomUI();
    scheduleAutosave();
  }

  function updateZoomUI() {
    $('zoomLabel').textContent = Math.round(ZOOMS[zoomIdx] * 100) + '%';
    $('zoomOut').disabled = zoomIdx === 0;
    $('zoomIn').disabled = zoomIdx === ZOOMS.length - 1;
  }

  /* ---------------- パレット ---------------- */

  function buildPalette() {
    for (let p = 0; p < PAGES; p++) {
      const page = document.createElement('div');
      page.className = 'pal-page';
      COLORS.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE).forEach(([name, hex]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch';
        b.style.background = hex;
        b.dataset.hex = hex;
        b.title = name;
        b.setAttribute('aria-label', name);
        b.addEventListener('click', () => selectColor(hex, name, b));
        page.appendChild(b);
      });
      palTrack.appendChild(page);
    }
    const dots = $('palDots');
    for (let p = 0; p < PAGES; p++) {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'pal-dot';
      d.setAttribute('aria-label', `パレット${p + 1}ページ目`);
      d.addEventListener('click', () => setPage(p));
      dots.appendChild(d);
    }
  }

  function setPage(p) {
    palettePage = ((p % PAGES) + PAGES) % PAGES;
    updatePalTransform();
    [...palTrack.children].forEach((pg, i) => pg.classList.toggle('on', i === palettePage));
    [...$('palDots').children].forEach((d, i) => d.classList.toggle('on', i === palettePage));
  }

  // ページ幅86% + 左右7%ずつ隣ページが見える
  function updatePalTransform() {
    const vw = $('palViewport').clientWidth;
    palTrack.style.transform = `translateX(${vw * 0.07 - palettePage * vw * 0.86}px)`;
  }
  window.addEventListener('resize', updatePalTransform);

  function selectColor(hex, name, el) {
    selHex = hex;
    selName = name;
    if (tool === 'eraser') setTool('pen');
    document.querySelectorAll('.swatch.sel').forEach((s) => s.classList.remove('sel'));
    if (el) el.classList.add('sel');
    updateColorChips();
  }

  function updateColorChips() {
    const mini = $('curColorMini');
    const swatch = $('curSwatch');
    const name = $('curName');
    const brand = $('brandDot');
    if (tool === 'eraser') {
      mini.classList.add('eraser');
      swatch.classList.add('eraser');
      brand.classList.add('eraser');
      mini.style.background = '';
      swatch.style.background = '';
      brand.style.background = '';
      name.textContent = '消しゴム';
    } else {
      mini.classList.remove('eraser');
      swatch.classList.remove('eraser');
      brand.classList.remove('eraser');
      mini.style.background = selHex;
      swatch.style.background = selHex;
      brand.style.background = `radial-gradient(circle, var(--panel) 0 4px, ${selHex} 4.5px)`;
      name.textContent = selName;
    }
    mini.title = name.textContent;
  }

  // パレットのスワイプ切替
  (() => {
    const vp = $('palViewport');
    let startX = null, swiped = false;
    vp.addEventListener('pointerdown', (e) => { startX = e.clientX; swiped = false; });
    vp.addEventListener('pointermove', (e) => {
      if (startX !== null && Math.abs(e.clientX - startX) > 30) swiped = true;
    });
    vp.addEventListener('pointerup', (e) => {
      if (startX !== null && swiped) {
        const dx = e.clientX - startX;
        if (dx < -30) setPage(palettePage + 1);
        else if (dx > 30) setPage(palettePage - 1);
      }
      startX = null;
    });
    vp.addEventListener('pointercancel', () => { startX = null; swiped = false; });
    vp.addEventListener('click', (e) => {
      if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; }
    }, true);
  })();

  /* ---------------- カスタムカラー ---------------- */

  function renderCustom() {
    const row = $('customRow');
    row.textContent = '';
    custom.forEach((hex, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'custom-swatch';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = hex;
      b.dataset.hex = hex;
      b.title = `カスタム ${hex}`;
      b.setAttribute('aria-label', `カスタムカラー ${hex}`);
      b.addEventListener('click', () => selectColor(hex, `カスタム ${hex}`, b));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'custom-del';
      del.textContent = '×';
      del.setAttribute('aria-label', `カスタムカラー ${hex} を削除`);
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        custom.splice(i, 1);
        renderCustom();
        scheduleAutosave();
      });
      wrap.append(b, del);
      row.appendChild(wrap);
    });
    if (custom.length < MAX_CUSTOM) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'custom-add';
      add.textContent = '＋';
      add.setAttribute('aria-label', 'カスタムカラーを追加');
      add.addEventListener('click', () => $('colorPicker').click());
      row.appendChild(add);
    }
    $('customCount').textContent = `${custom.length}/${MAX_CUSTOM}`;
  }

  $('colorPicker').addEventListener('change', (e) => {
    if (custom.length >= MAX_CUSTOM) return;
    const hex = normHex(e.target.value);
    if (!hex) return;
    custom.push(hex);
    renderCustom();
    const btns = $('customRow').querySelectorAll('.swatch');
    selectColor(hex, `カスタム ${hex}`, btns[btns.length - 1]);
    scheduleAutosave();
  });

  /* ---------------- モーダル共通 ---------------- */

  let confirmResolve = null;

  function openModal(id) { $(id).classList.add('open'); }

  function closeBackdrop(bd) {
    bd.classList.remove('open');
    if (bd.id === 'confirmModal' && confirmResolve) {
      const r = confirmResolve;
      confirmResolve = null;
      r(false);
    }
  }

  function modalOpen() { return !!document.querySelector('.backdrop.open'); }

  function closeTopModal() {
    const open = document.querySelectorAll('.backdrop.open');
    if (open.length) closeBackdrop(open[open.length - 1]);
  }

  document.querySelectorAll('.backdrop').forEach((bd) => {
    bd.addEventListener('pointerdown', (e) => {
      if (e.target === bd) closeBackdrop(bd);
    });
  });
  document.querySelectorAll('[data-close]').forEach((b) => {
    b.addEventListener('click', () => closeBackdrop(b.closest('.backdrop')));
  });

  function confirmDialog(msg, opts = {}) {
    return new Promise((resolve) => {
      confirmResolve = resolve;
      $('confirmMsg').textContent = msg;
      const ok = $('confirmOk');
      ok.textContent = opts.okText || 'OK';
      ok.classList.toggle('danger', !!opts.danger);
      ok.classList.toggle('primary', !opts.danger);
      openModal('confirmModal');
      ok.focus();
    });
  }

  $('confirmOk').addEventListener('click', () => {
    $('confirmModal').classList.remove('open');
    const r = confirmResolve;
    confirmResolve = null;
    if (r) r(true);
  });
  $('confirmCancel').addEventListener('click', () => closeBackdrop($('confirmModal')));

  /* ---------------- 新規ボード ---------------- */

  function createBoard(w, h) {
    W = w; H = h;
    board = newBoard(w, h);
    undoStack = [];
    redoStack = [];
    workId = null;
    workName = '';
    createdAt = new Date().toISOString();
    dirty = false;
    updateHistoryButtons();
    updateSizeLabel();
    redrawAll();
    scheduleAutosave();
  }

  async function requestNewBoard(w, h) {
    w = parseInt(w, 10); h = parseInt(h, 10);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_SIZE || h > MAX_SIZE) {
      toast(`1〜${MAX_SIZE}の数字を入れてください`);
      return;
    }
    if (hasAnyBead()) {
      const ok = await confirmDialog('サイズを変えると、いまの絵は消えます。よろしいですか？', { okText: '作りなおす', danger: true });
      if (!ok) return;
    }
    closeBackdrop($('newModal'));
    createBoard(w, h);
    toast(`${w}×${h} のボードを作りました`);
  }

  document.querySelectorAll('.preset').forEach((b) => {
    b.addEventListener('click', () => requestNewBoard(b.dataset.w, b.dataset.h));
  });
  $('freeCreate').addEventListener('click', () => requestNewBoard($('freeW').value, $('freeH').value));
  $('newBtn').addEventListener('click', () => {
    $('freeW').value = W;
    $('freeH').value = H;
    openModal('newModal');
  });

  function updateSizeLabel() {
    $('sizeLabel').textContent = `${W}×${H}`;
  }

  /* ---------------- 全消し ---------------- */

  $('clearBtn').addEventListener('click', async () => {
    const ok = await confirmDialog('本当に全部消しますか？', { okText: '全部消す', danger: true });
    if (!ok) return;
    if (hasAnyBead()) {
      pushUndo(snapshot());
      board = newBoard(W, H);
      redrawAll();
      markDirty();
    }
  });

  /* ---------------- PNG書き出し ---------------- */

  function exportPNG(withGrid, transparent) {
    const s = EXPORT_CELL;
    const c = document.createElement('canvas');
    c.width = W * s;
    c.height = H * s;
    const g = c.getContext('2d');
    if (!transparent) {
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, c.width, c.height);
    }
    if (withGrid) {
      g.strokeStyle = 'rgba(128,128,128,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= W; x++) {
        const px = Math.max(0.5, Math.min(x * s + 0.5, c.width - 0.5));
        g.moveTo(px, 0); g.lineTo(px, c.height);
      }
      for (let y = 0; y <= H; y++) {
        const py = Math.max(0.5, Math.min(y * s + 0.5, c.height - 0.5));
        g.moveTo(0, py); g.lineTo(c.width, py);
      }
      g.stroke();
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = board[y][x];
        if (!v) continue;
        const cx = x * s + s / 2, cy = y * s + s / 2;
        g.beginPath();
        g.arc(cx, cy, s * 0.42, 0, TAU);
        g.fillStyle = v;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = 'rgba(0,0,0,0.15)';
        g.stroke();
        // 中央の穴
        g.beginPath();
        g.arc(cx, cy, s * 0.13, 0, TAU);
        if (transparent) {
          g.globalCompositeOperation = 'destination-out';
          g.fill();
          g.globalCompositeOperation = 'source-over';
        } else {
          g.fillStyle = '#FFFFFF';
          g.fill();
        }
      }
    }
    c.toBlob((blob) => {
      if (!blob) { toast('書き出しに失敗しました'); return; }
      downloadBlob(blob, `beadart_${tsName()}.png`);
      toast('画像を保存しました');
    }, 'image/png');
  }

  $('pngBtn').addEventListener('click', () => openModal('pngModal'));
  $('pngExec').addEventListener('click', () => {
    const withGrid = $('pngGrid').checked;
    const bg = document.querySelector('input[name="pngBg"]:checked').value;
    closeBackdrop($('pngModal'));
    exportPNG(withGrid, bg === 'transparent');
  });

  /* ---------------- JSON書き出し・読み込み ---------------- */

  function exportJSON() {
    const data = {
      version: '1.0',
      name: workName || '無題',
      width: W,
      height: H,
      createdAt,
      palette: {
        base: COLORS.map(([name, hex]) => ({ name, hex })),
        custom: custom.slice(),
      },
      board,
    };
    downloadBlob(
      new Blob([JSON.stringify(data)], { type: 'application/json' }),
      `beadart_${tsName()}.json`
    );
    toast('設定を保存しました');
  }
  $('jsonBtn').addEventListener('click', exportJSON);

  function applyWork(data) {
    W = data.width;
    H = data.height;
    board = normalizeBoard(data.board, W, H);
    custom = Array.isArray(data.custom) ? data.custom.map(normHex).filter(Boolean).slice(0, MAX_CUSTOM) : [];
    workName = typeof data.name === 'string' ? data.name : '';
    workId = data.workId || null;
    createdAt = typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString();
    undoStack = [];
    redoStack = [];
    dirty = false;
    updateHistoryButtons();
    updateSizeLabel();
    renderCustom();
    redrawAll();
    scheduleAutosave();
  }

  async function importFile(file) {
    if (dirty && hasAnyBead()) {
      const ok = await confirmDialog('いまの作業は保存されていません。読み込むと消えますが、よろしいですか？', { okText: '読み込む', danger: true });
      if (!ok) return;
    }
    let obj;
    try {
      obj = JSON.parse(await file.text());
    } catch (_) {
      toast('設定ファイルが読み込めませんでした');
      return;
    }
    const w = obj && obj.width, h = obj && obj.height;
    if (!Number.isInteger(w) || !Number.isInteger(h) ||
        w < 1 || h < 1 || w > MAX_SIZE || h > MAX_SIZE || !Array.isArray(obj.board)) {
      toast('対応していないJSON形式です');
      return;
    }
    applyWork({
      width: w, height: h, board: obj.board,
      custom: obj.palette && Array.isArray(obj.palette.custom) ? obj.palette.custom : [],
      name: obj.name, createdAt: obj.createdAt,
    });
    toast('設定を読み込みました');
  }

  $('importBtn').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importFile(f);
    e.target.value = '';
  });

  // ドラッグ&ドロップ読み込み
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')) {
      dragDepth++;
      $('dropHint').classList.add('show');
    }
  });
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    if (--dragDepth <= 0) { dragDepth = 0; $('dropHint').classList.remove('show'); }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('dropHint').classList.remove('show');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (/\.json$/i.test(f.name) || f.type === 'application/json') importFile(f);
    else toast('設定ファイル（JSON）をドロップしてください');
  });

  /* ---------------- ギャラリー ---------------- */

  function loadGallery() {
    try {
      const g = JSON.parse(localStorage.getItem(LS_GALLERY));
      return Array.isArray(g) ? g : [];
    } catch (_) { return []; }
  }

  function saveWork(name) {
    const g = loadGallery();
    const item = {
      id: workId || 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name, width: W, height: H,
      savedAt: new Date().toISOString(),
      createdAt,
      board: snapshot(),
      custom: custom.slice(),
    };
    const idx = g.findIndex((w) => w.id === item.id);
    if (idx >= 0) {
      g[idx] = item;
    } else {
      if (g.length >= MAX_GALLERY) {
        toast(`ギャラリーがいっぱいです（最大${MAX_GALLERY}件）。作品を削除してください`);
        return false;
      }
      g.unshift(item);
    }
    try {
      localStorage.setItem(LS_GALLERY, JSON.stringify(g));
    } catch (_) {
      toast('保存に失敗しました（保存容量がいっぱいです）');
      return false;
    }
    workId = item.id;
    workName = name;
    dirty = false;
    scheduleAutosave();
    toast('ギャラリーに保存しました');
    return true;
  }

  function openSaveModal() {
    $('saveName').value = workName || defaultName();
    openModal('saveModal');
    setTimeout(() => { $('saveName').focus(); $('saveName').select(); }, 50);
  }

  $('saveBtn').addEventListener('click', openSaveModal);
  $('saveExec').addEventListener('click', () => {
    const name = $('saveName').value.trim() || defaultName();
    if (saveWork(name)) closeBackdrop($('saveModal'));
  });
  $('saveName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('saveExec').click();
  });

  function drawThumb(cv, item) {
    const max = 120;
    const cell = max / Math.max(item.width, item.height);
    cv.width = Math.ceil(item.width * cell);
    cv.height = Math.ceil(item.height * cell);
    const g = cv.getContext('2d');
    const b = normalizeBoard(item.board, item.width, item.height);
    for (let y = 0; y < item.height; y++) {
      for (let x = 0; x < item.width; x++) {
        const v = b[y][x];
        if (!v) continue;
        g.fillStyle = v;
        if (cell >= 3) {
          g.beginPath();
          g.arc(x * cell + cell / 2, y * cell + cell / 2, cell * 0.45, 0, TAU);
          g.fill();
        } else {
          g.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
        }
      }
    }
  }

  function renderGallery() {
    const g = loadGallery();
    const list = $('galleryList');
    list.textContent = '';
    $('galleryEmpty').style.display = g.length ? 'none' : '';
    g.forEach((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      card.setAttribute('aria-label', `「${item.name}」を読み込む`);

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'gallery-thumb';
      const cv = document.createElement('canvas');
      drawThumb(cv, item);
      thumbWrap.appendChild(cv);

      const info = document.createElement('div');
      info.className = 'gallery-info';
      const nm = document.createElement('div');
      nm.className = 'gallery-name';
      nm.textContent = item.name || '無題';
      const meta = document.createElement('div');
      meta.className = 'gallery-meta';
      meta.textContent = `${item.width}×${item.height} ・ ${fmtDate(item.savedAt)}`;
      info.append(nm, meta);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'gallery-del';
      del.textContent = '×';
      del.setAttribute('aria-label', `「${item.name}」を削除`);
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog(`「${item.name || '無題'}」を削除しますか？`, { okText: '削除する', danger: true });
        if (!ok) return;
        const g2 = loadGallery().filter((w) => w.id !== item.id);
        try { localStorage.setItem(LS_GALLERY, JSON.stringify(g2)); } catch (_) {}
        if (workId === item.id) workId = null;
        renderGallery();
      });

      card.addEventListener('click', async () => {
        if (dirty && hasAnyBead()) {
          const ok = await confirmDialog('いまの作業は保存されていません。読み込むと消えますが、よろしいですか？', { okText: '読み込む', danger: true });
          if (!ok) return;
        }
        applyWork(item);
        closeBackdrop($('galleryModal'));
        toast(`「${item.name || '無題'}」を読み込みました`);
      });

      card.append(thumbWrap, info, del);
      list.appendChild(card);
    });
  }

  $('galleryBtn').addEventListener('click', () => {
    renderGallery();
    openModal('galleryModal');
  });

  /* ---------------- ツールバー・フッターのイベント ---------------- */

  $('penBtn').addEventListener('click', () => setTool('pen'));
  $('eraserBtn').addEventListener('click', () => setTool('eraser'));
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('gridBtn').addEventListener('click', toggleGrid);
  $('zoomIn').addEventListener('click', () => setZoom(zoomIdx + 1));
  $('zoomOut').addEventListener('click', () => setZoom(zoomIdx - 1));
  $('zoomReset').addEventListener('click', () => setZoom(ZOOMS.indexOf(1)));
  $('palPrev').addEventListener('click', () => setPage(palettePage - 1));
  $('palNext').addEventListener('click', () => setPage(palettePage + 1));
  $('themeBtn').addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  /* ---------------- キーボードショートカット ---------------- */

  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 's') {
      e.preventDefault();
      if (!modalOpen()) openSaveModal();
      return;
    }
    if (mod && key === 'z') {
      e.preventDefault();
      if (modalOpen()) return;
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      if (!modalOpen()) redo();
      return;
    }
    if (modalOpen()) {
      if (e.key === 'Escape') closeTopModal();
      return;
    }
    if (e.target && e.target.matches && e.target.matches('input, textarea, select')) return;
    if (key === 'p') setTool('pen');
    else if (key === 'e') setTool('eraser');
    else if (key === 'g') toggleGrid();
  });

  /* ---------------- ズーム操作の無効化（ホイール/ピンチ） ---------------- */

  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());
  document.addEventListener('gestureend', (e) => e.preventDefault());

  /* ---------------- 初期化 ---------------- */

  function init() {
    let theme = 'light';
    try { if (localStorage.getItem(LS_THEME) === 'dark') theme = 'dark'; } catch (_) {}
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')
      .setAttribute('content', theme === 'dark' ? '#1f2126' : '#ffffff');
    refreshThemeColors();

    buildPalette();
    setPage(0);

    const restored = restoreCurrent();
    renderCustom();
    updateSizeLabel();
    updateZoomUI();
    updateHistoryButtons();
    $('gridBtn').setAttribute('aria-pressed', String(showGrid));

    const defBtn = palTrack.querySelector(`[data-hex="${selHex}"]`);
    selectColor(selHex, selName, defBtn);
    setTool('pen');

    redrawAll();

    if (!restored) openModal('newModal');
  }

  init();
})();
