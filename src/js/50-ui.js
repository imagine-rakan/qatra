/* ===================== Browser UI ===================== */
const SVGNS = 'http://www.w3.org/2000/svg';
const STORE_KEY = 'qatra.project.v1';
const THEME_KEY = 'qatra.theme';
const $ = id => document.getElementById(id);

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  for (const k of kids) if (k != null) el.append(k instanceof Node ? k : String(k));
  return el;
}
function sv(tag, attrs) { const el = document.createElementNS(SVGNS, tag); setAttrs(el, attrs); return el; }
function setAttrs(el, attrs) {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

/* Random symbols: sparse marks, full-grid noise, partial areas, wandering strokes or line patterns. */
function randomSymbolCells(cols, rows, rnd) {
  rnd = rnd || Math.random;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const set = new Set();
  const add = (c, r) => { if (c >= 0 && r >= 0 && c < cols && r < rows) set.add(r * MAXC + c); };
  const modes = ['scatter', 'full', 'area', 'walk', 'lines'];
  const mode = modes[ri(0, modes.length - 1)];
  if (mode === 'scatter') {
    const n = ri(3, Math.max(4, Math.round(cols * rows * (0.04 + rnd() * 0.16))));
    for (let i = 0; i < n; i++) add(ri(0, cols - 1), ri(0, rows - 1));
  } else if (mode === 'full' || mode === 'area') {
    let x0 = 0, y0 = 0, w = cols, hh = rows;
    if (mode === 'area') { w = ri(2, Math.max(2, cols - 1)); hh = ri(2, Math.max(2, rows - 1)); x0 = ri(0, cols - w); y0 = ri(0, rows - hh); }
    const kind = ri(0, 4), dens = 0.2 + rnd() * 0.6, ph = ri(0, 3), per = ri(2, 4);
    for (let r = y0; r < y0 + hh; r++) for (let c = x0; c < x0 + w; c++) {
      const u = c - x0, v = r - y0;
      let on;
      if (kind === 0) on = rnd() < dens;
      else if (kind === 1) on = (u + v + ph) % 2 === 0 && rnd() < 0.95;
      else if (kind === 2) on = Math.min(u, v, w - 1 - u, hh - 1 - v) % per === 0;
      else if (kind === 3) on = ((u * (ph + 1) + v * per) % (per + 1)) === 0;
      else on = (Math.abs(u - w / 2) + Math.abs(v - hh / 2) + ph) % per < 1;
      if (on) add(c, r);
    }
  } else if (mode === 'walk') {
    const walkers = ri(1, 3), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    for (let k = 0; k < walkers; k++) {
      let c = ri(0, cols - 1), r = ri(0, rows - 1), d = dirs[ri(0, 7)];
      const steps = ri(4, cols + rows);
      for (let s = 0; s < steps; s++) {
        add(c, r);
        if (rnd() < 0.3) d = dirs[ri(0, 7)];
        let nc = c + d[0], nr = r + d[1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) { d = dirs[ri(0, 7)]; continue; }
        c = nc; r = nr;
      }
    }
  } else {
    const dir = ri(0, 3), gap = ri(2, 3), off = ri(0, gap - 1), partial = rnd() < 0.5;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const key = dir === 0 ? r : dir === 1 ? c : dir === 2 ? c + r : c - r + rows;
      if ((key + off) % gap !== 0) continue;
      if (partial && rnd() < 0.35) continue;
      add(c, r);
    }
  }
  while (set.size < 4) add(ri(0, cols - 1), ri(0, rows - 1));
  return [...set].map(i => [i % MAXC, Math.floor(i / MAXC)]);
}

/* Frame scheduling: animation frame when visible, timer fallback for background tabs. */
function nextFrame(fn) {
  let done = false;
  const run = () => { if (!done) { done = true; fn(); } };
  requestAnimationFrame(run); setTimeout(run, 80);
  return 1;
}

/* ---------- state ---------- */
let P = null, sel = null, tool = 'draw';
/* Move tool: picked cells (r * MAXC + c) of the selected glyph, and the box being dragged */
const pick = { id: null, cells: new Set(), band: null };
const cursor = { c: 0, r: 0 };
const hist = { undo: [], redo: [] };
const store = { ok: true, blocked: false, raw: null, lastSaved: 0, timer: 0 };
let textPending = null, textTimer = 0;
let gestureSnap = null;
const tileEls = new Map();
let tileQueue = new Set(), tileRAF = 0, previewRAF = 0, editorRAF = 0;
let symbolCounter = 1;

function snapshot() {
  return { family: P.family, grid: Object.assign({}, P.grid), shape: Object.assign({}, P.shape), proportional: P.proportional,
    preview: Object.assign({}, P.preview), glyphs: new Map(P.glyphs), symbols: P.symbols.map(s => Object.assign({}, s)), ligatures: (P.ligatures || []).slice(), sel,
    vector: P.vector, effects: Object.assign({}, P.effects), nameTag: P.nameTag };
}
function restore(s) {
  P.family = s.family; P.grid = Object.assign({}, s.grid); P.shape = Object.assign({}, s.shape); P.proportional = s.proportional;
  P.preview = Object.assign({}, s.preview); P.glyphs = new Map(s.glyphs); P.symbols = s.symbols.map(x => Object.assign({}, x)); P.ligatures = (s.ligatures || []).slice();
  P.vector = s.vector; P.effects = Object.assign({}, s.effects); P.nameTag = s.nameTag;
  reindexSymbols(P);
  if (!P.glyphs.has(sel)) sel = P.glyphs.has(s.sel) ? s.sel : REGISTRY[0].id;
  refreshEverything();
}
function record(s) {
  hist.undo.push(s);
  if (hist.undo.length > HISTORY_LIMIT) hist.undo.shift();
  hist.redo.length = 0;
  updateHistButtons();
}
function flushText() {
  if (textPending) { record(textPending); textPending = null; }
  clearTimeout(textTimer);
}
function change(fn) {
  flushText();
  const s = snapshot();
  if (fn() === false) return false;
  record(s);
  return true;
}
function undo() {
  flushText();
  if (!hist.undo.length) return;
  hist.redo.push(snapshot());
  restore(hist.undo.pop());
  updateHistButtons(); toast('Undone'); scheduleSave();
}
function redo() {
  flushText();
  if (!hist.redo.length) return;
  hist.undo.push(snapshot());
  restore(hist.redo.pop());
  updateHistButtons(); toast('Redone'); scheduleSave();
}
function updateHistButtons() { $('undo').disabled = !hist.undo.length && !textPending; $('redo').disabled = !hist.redo.length; }

/* ---------- feedback ---------- */
let toastTimer = 0;
function toast(msg, bad) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('bad', !!bad);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), bad ? 5000 : 1800);
}
function showErr(id, msg) { const e = $(id); e.textContent = msg || ''; e.hidden = !msg; }

/* ---------- storage ---------- */
function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { store.ok = false; return null; } }
function storageSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function scheduleSave() { clearTimeout(store.timer); store.timer = setTimeout(saveNow, 400); }
function saveNow() {
  clearTimeout(store.timer);
  if (store.blocked) { $('save-state').textContent = 'Autosave paused until the unreadable backup is handled.'; return; }
  if (!store.ok) { $('save-state').textContent = 'Not saved in this browser — download a JSON backup.'; return; }
  if (storageSet(STORE_KEY, serializeProject(P))) {
    store.lastSaved = Date.now();
    $('save-state').textContent = 'Autosaved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } else {
    store.ok = false;
    showBanner('Browser storage is full or blocked. Editing still works, but download a JSON backup to keep your work.', [['Download JSON', downloadProject]]);
    $('save-state').textContent = 'Not saved in this browser — download a JSON backup.';
  }
}
function showBanner(msg, actions) {
  const b = $('banner');
  b.replaceChildren(h('p', { text: msg }));
  for (const [label, fn] of actions || []) b.append(h('button', { type: 'button', text: label, onclick: fn }));
  b.append(h('button', { type: 'button', text: 'Dismiss', onclick: () => { b.hidden = true; } }));
  b.hidden = false;
}

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const b = $('theme');
  b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  b.setAttribute('aria-label', t === 'dark' ? 'Use light theme' : 'Use dark theme');
}
function initTheme() {
  let t = storageGet(THEME_KEY);
  if (t !== 'dark' && t !== 'light') t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(t);
  $('theme').addEventListener('click', () => {
    const n = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(n); storageSet(THEME_KEY, n);
  });
}

/* ---------- numeric controls ---------- */
const ctlRefs = {};
function makeCtl(key, getter, setter, host) {
  const lim = LIMITS[key];
  const id = 'n-' + key;
  const range = h('input', { type: 'range', min: lim.slider[0], max: lim.slider[1], step: lim.step, 'aria-label': lim.label + ' slider' });
  const num = h('input', { type: 'number', id, min: lim.min, max: lim.max, step: 'any', inputmode: 'decimal', 'aria-describedby': 'e-' + key });
  const err = h('p', { class: 'err', id: 'e-' + key, role: 'alert', hidden: true });
  const wrap = h('div', { class: 'ctl' }, h('label', { for: id, text: lim.label }), range, num, h('span', { class: 'unit', text: lim.unit }), err);
  const sync = () => {
    const v = getter();
    range.value = String(clamp(v, lim.slider[0], lim.slider[1]));
    if (document.activeElement !== num || num.getAttribute('aria-invalid') !== 'true') { num.value = String(v); num.removeAttribute('aria-invalid'); err.hidden = true; }
  };
  range.addEventListener('input', () => {
    if (!gestureSnap) { flushText(); gestureSnap = snapshot(); }
    const v = +range.value;
    setter(v); num.value = String(v); num.removeAttribute('aria-invalid'); err.hidden = true;
  });
  const endGesture = () => { if (gestureSnap) { record(gestureSnap); gestureSnap = null; scheduleSave(); } };
  range.addEventListener('change', endGesture);
  range.addEventListener('pointerup', endGesture);
  range.addEventListener('blur', endGesture);
  const commit = () => {
    const raw = num.value.trim();
    const v = raw === '' ? NaN : Number(raw);
    let msg = null;
    if (!Number.isFinite(v)) msg = 'Enter a number';
    else if (v < lim.min || v > lim.max) msg = 'Use a value from ' + lim.min + ' to ' + lim.max;
    if (msg) { num.setAttribute('aria-invalid', 'true'); err.textContent = msg; err.hidden = false; return; }
    num.removeAttribute('aria-invalid'); err.hidden = true;
    if (v === getter()) { sync(); return; }
    change(() => setter(v));
    range.value = String(clamp(v, lim.slider[0], lim.slider[1]));
    scheduleSave();
  };
  num.addEventListener('change', commit);
  num.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
  num.addEventListener('blur', () => { if (num.getAttribute('aria-invalid') === 'true') { num.removeAttribute('aria-invalid'); err.hidden = true; num.value = String(getter()); } });
  host.append(wrap);
  ctlRefs[key] = sync;
  return wrap;
}

function syncExportName() {
  const ef = exportFamily(P);
  $('name-tag').checked = P.nameTag !== false;
  $('ps-name').textContent = ef.error ? '' : 'Exports as “' + ef.value + '” (' + ef.ps + '). ' + (P.nameTag !== false ? 'Each look gets its own name, so installed fonts never replace each other.' : 'Every export shares this name: uninstall the old font before installing a new one, or apps keep showing the old one.');
}
function onShapeChanged() {
  syncExportName();
  if (P.vector) scheduleFxThumbs();
  OUTLINE_INVALIDATED();
  const s = P.shape;
  const note = $('shape-note');
  if (styleOf(s) === 'pixel' && s.outline && thicknessCells(P) === 0) { note.textContent = 'Outline only needs a thickness above 0.'; note.hidden = false; } else note.hidden = true;
  scheduleEditor(); queueTiles(allGlyphIds(P)); schedulePreview(); renderSymbolList();
}
function OUTLINE_INVALIDATED() { /* outlines are cached by settings key; nothing to clear */ }

function bindControls() {
  const host = $('shape-sliders');
  for (const k of ['roundness', 'join', 'gap', 'thickness', 'weight', 'dot']) ctlWraps[k] = makeCtl(k, () => P.shape[k], v => { P.shape[k] = v; onShapeChanged(); }, host);
  buildStylePicker();
  const pv = $('pv-controls');
  const first = pv.firstChild;
  for (const k of ['size', 'tracking', 'leading']) pv.insertBefore(makeCtl(k, () => P.preview[k], v => { P.preview[k] = v; schedulePreview(); }, pv), first);
  $('merge').addEventListener('change', e => { change(() => { P.shape.merge = e.target.checked; }); syncToggles(); onShapeChanged(); scheduleSave(); });
  for (const r of document.querySelectorAll('input[name=mdir]')) r.addEventListener('change', e => { change(() => { P.shape.mergeDir = e.target.value; }); onShapeChanged(); scheduleSave(); });
  $('liquid').addEventListener('change', e => {
    change(() => { P.shape.liquid = e.target.checked; });
    syncToggles(); onShapeChanged(); scheduleSave();
    toast(e.target.checked ? 'Liquid joins on' : 'Liquid joins off: pixels stay separate');
  });
  $('diagonal').addEventListener('change', e => { change(() => { P.shape.diagonal = e.target.checked; }); onShapeChanged(); scheduleSave(); });
  $('outline').addEventListener('change', e => {
    const on = e.target.checked;
    change(() => { P.shape.outline = on; if (on && thicknessCells(P) === 0) P.shape.thickness = 12; });
    if (on && P.shape.thickness === 12) toast('Outline thickness set to 12%');
    syncControls(); onShapeChanged(); scheduleSave();
  });
  $('prop').addEventListener('change', e => { change(() => { P.proportional = e.target.checked; }); onShapeChanged(); scheduleSave(); });
  for (const k of ['ink', 'paper']) {
    $(k).addEventListener('input', e => { if (!gestureSnap) gestureSnap = snapshot(); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { P.preview[k] = e.target.value.toLowerCase(); schedulePreview(); } });
    $(k).addEventListener('change', () => { if (gestureSnap) { record(gestureSnap); gestureSnap = null; } scheduleSave(); });
  }
  // grid
  const gridCommit = which => {
    const el = $(which), v = Number(el.value);
    const lim = which === 'cols' ? [MINC, MAXC] : which === 'rows' ? [MINR, MAXR] : [1, P.grid.rows];
    if (!Number.isInteger(v) || v < lim[0] || v > lim[1]) {
      el.setAttribute('aria-invalid', 'true');
      showErr('grid-err', ({ cols: 'Columns', rows: 'Rows', baseline: 'Baseline' })[which] + ' must be a whole number from ' + lim[0] + ' to ' + lim[1]);
      return;
    }
    el.removeAttribute('aria-invalid'); showErr('grid-err', '');
    if (which === 'baseline') { if (v !== P.grid.baseline) change(() => { P.grid.baseline = v; }); }
    else resizeGrid(which === 'cols' ? v : P.grid.cols, which === 'rows' ? v : P.grid.rows, $('stretch').checked);
    syncControls(); onShapeChanged(); scheduleSave();
  };
  for (const k of ['cols', 'rows', 'baseline']) {
    $(k).addEventListener('change', () => gridCommit(k));
    $(k).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); gridCommit(k); } });
  }
  // family
  $('name-tag').addEventListener('change', e => { change(() => { P.nameTag = e.target.checked; }); syncControls(); scheduleSave(); });
  $('family').addEventListener('change', e => {
    const r = validateFamily(e.target.value);
    if (r.error) { e.target.setAttribute('aria-invalid', 'true'); showErr('family-err', r.error); return; }
    e.target.removeAttribute('aria-invalid'); showErr('family-err', '');
    if (r.value !== P.family) change(() => { P.family = r.value; });
    syncControls(); scheduleSave();
  });
}
/* ---- style picker: each button shows a small sample drawn by that style ---- */
const ctlWraps = {};
const STYLE_SAMPLE = bitsFromCells([[1, 0], [2, 0], [3, 0], [0, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [0, 3], [4, 3], [0, 4], [4, 4]]);
/* one card design for pixel styles and outline effects: a preview square and a label */
function lookCard(label, title, attrs) {
  const path = sv('path', { 'fill-rule': 'nonzero' });
  const svg = sv('svg', { 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'xMidYMid meet' });
  svg.append(path);
  const b = h('button', Object.assign({ type: 'button', role: 'radio', class: 'style-btn', 'aria-checked': 'false', title, 'aria-label': title }, attrs),
    h('span', { class: 'sw' }, svg), h('span', { class: 'lb', text: label }));
  b._svg = svg; b._path = path;
  return b;
}
function buildStylePicker() {
  const host = $('styles');
  const grid = { cols: 5, rows: 5, baseline: 5 };
  for (const st of STYLES) {
    const shape = Object.assign({}, DEFAULT_SHAPE, { style: st.id, gap: 14 });
    const o = glyphOutlineRaw(STYLE_SAMPLE, grid, shape, false, {});
    const b = lookCard(st.name, st.title || st.name, { 'data-style': st.id });
    b._svg.setAttribute('viewBox', '-1 -1 7 7');
    b._path.setAttribute('d', segsToD(o.contours, 0, 0, 1, 3));
    b.addEventListener('click', () => setStyle(st.id));
    host.append(b);
  }
  host.addEventListener('keydown', e => {
    const i = STYLES.findIndex(s => s.id === styleOf(P.shape));
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const n = STYLES[(i + d + STYLES.length) % STYLES.length].id;
    setStyle(n); host.querySelector('[data-style="' + n + '"]').focus();
  });
}
function setStyle(id) {
  if (!STYLE_BY_ID.has(id) || id === styleOf(P.shape)) return;
  change(() => { P.shape.style = id; });
  syncToggles(); onShapeChanged(); scheduleSave();
  toast('Style: ' + (STYLE_BY_ID.get(id).title || STYLE_BY_ID.get(id).name));
}
function syncStyleControls() {
  const st = STYLE_BY_ID.get(styleOf(P.shape));
  for (const b of document.querySelectorAll('#styles .style-btn')) {
    const on = b.getAttribute('data-style') === st.id;
    b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1;
  }
  // with liquid joins off, pixels never connect: join and merge settings do not apply, and
  // thickness only matters as the outline stroke
  const sep = isSeparatePixels(P.shape);
  const has = k => st.controls.includes(k) && !(sep && (k === 'join' || k === 'merge' || k === 'diagonal' || (k === 'thickness' && !P.shape.outline)));
  for (const k of ['roundness', 'join', 'gap', 'thickness', 'weight', 'dot']) ctlWraps[k].hidden = !has(k);
  const show = (el, on) => { if (el) el.hidden = !on; };
  show($('liquid-row'), st.id === 'pixel');
  $('liquid').checked = P.shape.liquid !== false;
  show($('merge').closest('.switch'), has('merge'));
  show($('merge-dir'), has('merge'));
  show($('diagonal').closest('.switch'), has('diagonal'));
  show($('outline').closest('.switch'), st.controls.includes('outline'));
}
function syncToggles() {
  syncStyleControls();
  $('merge').checked = P.shape.merge;
  for (const r of document.querySelectorAll('input[name=mdir]')) { r.checked = r.value === P.shape.mergeDir; r.disabled = !P.shape.merge; }
  $('diagonal').checked = P.shape.diagonal;
  $('outline').checked = P.shape.outline;
  $('prop').checked = P.proportional;
}
function syncControls() {
  for (const k in ctlRefs) ctlRefs[k]();
  syncToggles();
  $('cols').value = P.grid.cols; $('rows').value = P.grid.rows; $('baseline').value = P.grid.baseline;
  $('baseline').max = P.grid.rows;
  $('ink').value = P.preview.ink; $('paper').value = P.preview.paper;
  if (document.activeElement !== $('family')) $('family').value = P.family;
  syncExportName();
  syncEffects();
  if (document.activeElement !== $('text')) $('text').value = P.preview.text;
}

function resizeGrid(nc, nr, stretch) {
  const oc = P.grid.cols, or = P.grid.rows;
  if (nc === oc && nr === or) return;
  change(() => {
    if (stretch) {
      for (const [id, b] of P.glyphs) {
        if (!countVisible(b, oc, or)) { if (countAll(b)) P.glyphs.set(id, emptyBits()); continue; }
        const nb = emptyBits();
        for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
          const sc = Math.floor((c + 0.5) * oc / nc), sr = Math.floor((r + 0.5) * or / nr);
          if (b[sr * MAXC + sc]) nb[r * MAXC + c] = 1;
        }
        P.glyphs.set(id, nb);
      }
      P.grid.baseline = clamp(Math.round(P.grid.baseline * nr / or), 1, nr);
    } else P.grid.baseline = clamp(P.grid.baseline, 1, nr);
    P.grid.cols = nc; P.grid.rows = nr;
  });
  cursor.c = Math.min(cursor.c, nc - 1); cursor.r = Math.min(cursor.r, nr - 1);
  toast(stretch ? 'Grid resized; glyphs stretched' : 'Grid resized; hidden cells kept');
}

/* ---------- editor ---------- */
function selDef() { return glyphDef(P, sel); }
function bitsSel() { return P.glyphs.get(sel) || emptyBits(); }
function setCell(c, r, on) {
  if (P.vector) return false;
  const b = bitsSel(), i = r * MAXC + c;
  if ((b[i] === 1) === on) return false;
  const nb = b.slice(); nb[i] = on ? 1 : 0;
  P.glyphs.set(sel, nb);
  return true;
}
function glyphEdited() { scheduleEditor(); queueTiles([sel]); schedulePreview(); if (selDef() && selDef().symbol) renderSymbolList(); scheduleSave(); }
function scheduleEditor() { if (!editorRAF) editorRAF = nextFrame(() => { editorRAF = 0; renderEditor(); }); }

function renderVectorEditor() {
  const svg = $('editor'), def = selDef() || {}, join = def.join || {};
  const o = glyphOutline(P, sel), M = o.metrics, box = lineBox(P), view = inkLineBox(P, [sel]), yb = 0.5 - P.grid.baseline;
  const W = Math.max(M.adv, box.height * 0.5), pad = 1, x0 = M.L - (W - M.adv) / 2 - pad;
  svg.setAttribute('viewBox', [x0, -view.top - pad, W + 2 * pad, view.height + 2 * pad].map(v => +v.toFixed(3)).join(' '));
  if (edZoom !== 1) applyZoom(); // the grid's box changes with its size
  const kids = [sv('rect', { class: 'cellbg', x: M.L, y: -box.top, width: Math.max(M.adv, 0.01), height: box.height })];
  const d = segsToD(o.contours, 0, 0, 1, 4);
  if (d) kids.push(sv('path', { class: 'ink', d, 'fill-rule': 'nonzero' }));
  kids.push(sv('path', { class: 'gl major', fill: 'none', d: 'M' + M.L + ' ' + (-box.top) + 'V' + (box.height - box.top) + 'M' + M.R + ' ' + (-box.top) + 'V' + (box.height - box.top) }));
  kids.push(sv('line', { class: 'bl', x1: x0, x2: x0 + W + 2 * pad, y1: -yb, y2: -yb }));
  svg.replaceChildren(...kids);
  $('ed-char').textContent = def.lig ? def.label : def.symbol ? charOf(def.cp) : (def.cp === 0x20 ? '␠' : charOf(def.cp || 0x3F));
  const parts = [];
  if (def.symbol) parts.push(def.label);
  if (def.form) parts.push(FORM_LABEL[def.form]);
  parts.push(sel);
  if (join.l && join.r) parts.push('joins both sides'); else if (join.l) parts.push('joins left'); else if (join.r) parts.push('joins right');
  $('ed-meta').textContent = parts.join(' · ');
  $('ed-status').textContent = (isDesigned(P, sel) ? 'Outline from ' + P.vector.name : 'Not in ' + P.vector.name) + ' · drawing is off for smooth letters (choose “Pixel letters” in Look to draw)';
}
function renderEditor() {
  if (P.vector) return renderVectorEditor();
  const svg = $('editor'), { cols, rows, baseline } = P.grid;
  const pad = 1.25;
  svg.setAttribute('viewBox', [-0.5 - pad, -0.5 - pad, cols + pad + 0.45, rows + pad + 0.45].map(v => +v.toFixed(3)).join(' '));
  if (edZoom !== 1) applyZoom(); // the grid's box changes with its size
  const b = bitsSel(), def = selDef() || {}, join = def.join || {};
  const kids = [];
  kids.push(sv('rect', { class: 'cellbg', x: -0.5, y: -0.5, width: cols, height: rows }));
  let md = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (b[r * MAXC + c]) md += 'M' + (c - 0.5) + ' ' + (r - 0.5) + 'h1v1h-1z';
  if (md) kids.push(sv('path', { class: 'mark', d: md }));
  const o = glyphOutline(P, sel);
  const d = segsToD(o.contours, 0, 0, 1, 4);
  if (d) kids.push(sv('path', { class: 'ink', d, 'fill-rule': 'nonzero' }));
  let gl = '';
  for (let c = 0; c <= cols; c++) gl += 'M' + (c - 0.5) + ' -0.5V' + (rows - 0.5);
  for (let r = 0; r <= rows; r++) gl += 'M-0.5 ' + (r - 0.5) + 'H' + (cols - 0.5);
  kids.push(sv('path', { class: 'gl', d: gl, fill: 'none' }));
  kids.push(sv('path', { class: 'gl major', fill: 'none', d: 'M-0.5 -0.5H' + (cols - 0.5) + 'V' + (rows - 0.5) + 'H-0.5Z' }));
  kids.push(sv('line', { class: 'bl', x1: -0.5, x2: cols - 0.5, y1: baseline - 0.5, y2: baseline - 0.5 }));
  const jr = baseline - 1;
  for (let c = 0; c < cols; c++) kids.push(sv('text', { class: 'num', x: c, y: -0.95, text: c + 1 }));
  for (let r = 0; r < rows; r++) kids.push(sv('text', { class: 'num' + ((join.l || join.r) && r === jr ? ' join' : ''), x: -1.0, y: r, text: r + 1 }));
  if (join.l) kids.push(sv('path', { class: 'joinmark', d: 'M-0.62 ' + (jr - 0.2) + 'l-0.28 0.2l0.28 0.2z' }));
  if (join.r) kids.push(sv('path', { class: 'joinmark', d: 'M' + (cols - 0.38) + ' ' + (jr - 0.2) + 'l0.28 0.2l-0.28 0.2z' }));
  if (document.activeElement === svg) kids.push(sv('rect', { class: 'cursor', x: cursor.c - 0.5, y: cursor.r - 0.5, width: 1, height: 1 }));
  const picked = pickedCells();
  if (picked.length) kids.push(sv('path', { class: 'picked', d: picked.map(([c, r]) => 'M' + (c - 0.5) + ' ' + (r - 0.5) + 'h1v1h-1z').join('') }));
  if (pick.band) { const q = pick.band; kids.push(sv('rect', { class: 'band', x: Math.min(q.c0, q.c1) - 0.5, y: Math.min(q.r0, q.r1) - 0.5, width: Math.abs(q.c1 - q.c0) + 1, height: Math.abs(q.r1 - q.r0) + 1 })); }
  svg.classList.toggle('moving', tool === 'move');
  svg.replaceChildren(...kids);
  // title + meta
  $('ed-char').textContent = def.lig ? def.label : def.symbol ? charOf(def.cp) : (def.cp === 0x20 ? '␠' : charOf(def.cp || 0x3F));
  const parts = [];
  if (def.symbol) parts.push(def.label);
  if (def.form) parts.push(FORM_LABEL[def.form]);
  parts.push(sel);
  if (join.l && join.r) parts.push('joins both sides'); else if (join.l) parts.push('joins left'); else if (join.r) parts.push('joins right');
  $('ed-meta').textContent = parts.join(' · ');
  const hidden = countAll(b) - countVisible(b, cols, rows);
  const filled = b[cursor.r * MAXC + cursor.c] === 1;
  $('ed-status').textContent = 'Row ' + (cursor.r + 1) + ', column ' + (cursor.c + 1) + (filled ? ' filled' : ' empty') +
    ' · ' + countVisible(b, cols, rows) + ' cells' + (hidden ? ' · ' + hidden + ' hidden outside the grid' : '') + (o.bad ? ' · geometry warning' : '') +
    (tool === 'move' ? (picked.length ? ' · ' + picked.length + ' picked: drag them or use the arrow keys · Esc lets go' : ' · click a pixel, double-click a shape or drag a box to pick') : '');
}

/* ---- Move tool ---- */
function pickedCells() {
  if (pick.id !== sel) { pick.id = sel; pick.cells.clear(); }
  const b = bitsSel(), { cols, rows } = P.grid, out = [];
  for (const i of [...pick.cells]) {
    const c = i % MAXC, r = Math.floor(i / MAXC);
    if (b[i] && c < cols && r < rows) out.push([c, r]); else pick.cells.delete(i);
  }
  return out;
}
function setPick(list) { pick.id = sel; pick.cells = new Set(list.map(([c, r]) => r * MAXC + c)); scheduleEditor(); }
/* the pixels touching (c, r), diagonals included: one dot, one stroke */
function shapeAt(c, r) {
  const b = bitsSel(), { cols, rows } = P.grid, seen = new Set([r * MAXC + c]), todo = [[c, r]], out = [];
  while (todo.length) {
    const [x, y] = todo.pop(); out.push([x, y]);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, i = ny * MAXC + nx;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && b[i] && !seen.has(i)) { seen.add(i); todo.push([nx, ny]); }
    }
  }
  return out;
}
/* bits with the cells moved by (dc, dr), kept inside the grid; null if nothing can move */
function movedBits(base, cells, dc, dr) {
  const { cols, rows } = P.grid;
  let lo = Infinity, hi = -Infinity, top = Infinity, bot = -Infinity;
  for (const [c, r] of cells) { lo = Math.min(lo, c); hi = Math.max(hi, c); top = Math.min(top, r); bot = Math.max(bot, r); }
  dc = clamp(dc, -lo, cols - 1 - hi); dr = clamp(dr, -top, rows - 1 - bot);
  if (!dc && !dr) return null;
  const nb = base.slice();
  for (const [c, r] of cells) nb[r * MAXC + c] = 0;
  for (const [c, r] of cells) nb[(r + dr) * MAXC + c + dc] = 1;
  return { bits: nb, dc, dr };
}
function movePicked(dc, dr) {
  const cells = pickedCells();
  if (!cells.length) return false;
  const m = movedBits(bitsSel(), cells, dc, dr);
  if (!m) { toast('Cannot move further: the pixels reached the edge of the grid', true); return true; }
  change(() => { P.glyphs.set(sel, m.bits); });
  setPick(cells.map(([c, r]) => [c + m.dc, r + m.dr]));
  glyphEdited();
  return true;
}
function cellFromEvent(e) {
  if (P.vector) return null;
  const svg = $('editor'), m = svg.getScreenCTM();
  if (!m) return null;
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  const c = Math.round(pt.x), r = Math.round(pt.y);
  if (c < 0 || r < 0 || c >= P.grid.cols || r >= P.grid.rows) return null;
  return { c, r };
}
function bindEditor() {
  const svg = $('editor');
  let drag = null;
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 2) return;
    const cell = cellFromEvent(e);
    if (!cell) return;
    e.preventDefault();
    svg.focus({ preventScroll: true });
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    flushText();
    const filled = bitsSel()[cell.r * MAXC + cell.c] === 1;
    cursor.c = cell.c; cursor.r = cell.r;
    if (tool === 'move' && e.button === 0) {
      const i = cell.r * MAXC + cell.c;
      pickedCells();
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        if (filled) { if (pick.cells.has(i)) pick.cells.delete(i); else pick.cells.add(i); }
        scheduleEditor(); return;
      }
      if (!filled) { pick.cells.clear(); pick.band = { c0: cell.c, r0: cell.r, c1: cell.c, r1: cell.r }; drag = { band: true, id: e.pointerId }; scheduleEditor(); return; }
      if (!pick.cells.has(i)) setPick([[cell.c, cell.r]]);
      drag = { move: true, id: e.pointerId, start: cell, base: bitsSel(), cells: pickedCells(), snap: snapshot(), changed: false, dc: 0, dr: 0 };
      svg.classList.add('grabbing');
      return;
    }
    const on = e.button === 2 || tool === 'erase' ? false : !filled;
    drag = { snap: snapshot(), on, last: cell, changed: false, id: e.pointerId };
    if (setCell(cell.c, cell.r, on)) { drag.changed = true; glyphEdited(); } else scheduleEditor();
  });
  svg.addEventListener('pointermove', e => {
    if (tool === 'move' && !drag) { const c = cellFromEvent(e); svg.classList.toggle('over-sel', !!c && pickedCells().some(q => q[0] === c.c && q[1] === c.r)); }
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.band || drag.move) {
      const m = svg.getScreenCTM(); if (!m) return;
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const c = clamp(Math.round(pt.x), 0, P.grid.cols - 1), r = clamp(Math.round(pt.y), 0, P.grid.rows - 1);
      if (drag.band) { pick.band.c1 = c; pick.band.r1 = r; scheduleEditor(); return; }
      const dc = c - drag.start.c, dr = r - drag.start.r;
      if (dc === drag.dc && dr === drag.dr) return;
      const mv = movedBits(drag.base, drag.cells, dc, dr);
      drag.dc = mv ? mv.dc : 0; drag.dr = mv ? mv.dr : 0;
      P.glyphs.set(sel, mv ? mv.bits : drag.base);
      setPick(drag.cells.map(([x, y]) => [x + drag.dc, y + drag.dr]));
      cursor.c = c; cursor.r = r;
      drag.changed = !!mv;
      glyphEdited();
      return;
    }
    const cell = cellFromEvent(e);
    if (!cell || (cell.c === drag.last.c && cell.r === drag.last.r)) return;
    // interpolate so fast strokes do not skip cells
    let x0 = drag.last.c, y0 = drag.last.r; const x1 = cell.c, y1 = cell.r;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, any = false;
    for (let guard = 0; guard < 100; guard++) {
      if (setCell(x0, y0, drag.on)) any = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    drag.last = cell; cursor.c = cell.c; cursor.r = cell.r;
    if (any) { drag.changed = true; glyphEdited(); } else scheduleEditor();
  });
  const end = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.band) {
      const q = pick.band, b = bitsSel(), out = [];
      for (let r = Math.min(q.r0, q.r1); r <= Math.max(q.r0, q.r1); r++) for (let c = Math.min(q.c0, q.c1); c <= Math.max(q.c0, q.c1); c++) if (b[r * MAXC + c]) out.push([c, r]);
      pick.band = null; setPick(out);
    }
    if (drag.changed) record(drag.snap);
    svg.classList.remove('grabbing');
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('lostpointercapture', end);
  svg.addEventListener('dblclick', e => {
    if (tool !== 'move') return;
    const cell = cellFromEvent(e);
    if (cell && bitsSel()[cell.r * MAXC + cell.c]) setPick(shapeAt(cell.c, cell.r));
  });
  svg.addEventListener('focus', scheduleEditor);
  svg.addEventListener('blur', scheduleEditor);
  svg.addEventListener('keydown', e => {
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); stepZoom(1); return; }
      if (e.key === '-' || e.key === '_') { e.preventDefault(); stepZoom(-1); return; }
      if (e.key === '0') { e.preventDefault(); setZoom(1); return; }
    }
    // Shift+arrows and Shift+Delete belong to the letter-wide shortcuts (see SHORTCUTS)
    if (e.shiftKey && /^(Arrow|Delete$|Backspace$)/.test(e.key) && !(tool === 'move' && pickedCells().length)) return;
    const { cols, rows } = P.grid;
    if (tool === 'move' && !P.vector) {
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && pickedCells().length) { e.preventDefault(); movePicked(...arrows[e.key]); return; }
      if (e.key === 'Escape' && pick.cells.size) { e.preventDefault(); pick.cells.clear(); scheduleEditor(); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); const b = bitsSel(), out = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (b[r * MAXC + c]) out.push([c, r]); setPick(out); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && pickedCells().length) {
        e.preventDefault();
        const nb = bitsSel().slice(); for (const [c, r] of pickedCells()) nb[r * MAXC + c] = 0;
        change(() => { P.glyphs.set(sel, nb); }); pick.cells.clear(); glyphEdited(); return;
      }
    }
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft': cursor.c = (cursor.c - 1 + cols) % cols; break;
      case 'ArrowRight': cursor.c = (cursor.c + 1) % cols; break;
      case 'ArrowUp': cursor.r = (cursor.r - 1 + rows) % rows; break;
      case 'ArrowDown': cursor.r = (cursor.r + 1) % rows; break;
      case 'Home': cursor.c = 0; break;
      case 'End': cursor.c = cols - 1; break;
      case ' ': case 'Enter': {
        const on = tool === 'erase' ? false : bitsSel()[cursor.r * MAXC + cursor.c] !== 1;
        change(() => setCell(cursor.c, cursor.r, on)) && glyphEdited();
        break;
      }
      case 'Delete': case 'Backspace': change(() => setCell(cursor.c, cursor.r, false)) && glyphEdited(); break;
      case '[': case 'PageUp': step(-1); break;
      case ']': case 'PageDown': step(1); break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); scheduleEditor(); }
  });
  for (const r of document.querySelectorAll('input[name=tool]')) r.addEventListener('change', e => { tool = e.target.value; if (tool !== 'move') pick.cells.clear(); scheduleEditor(); });
  $('prev').addEventListener('click', () => step(-1));
  $('next').addEventListener('click', () => step(1));
  $('t-clear').addEventListener('click', () => {
    if (!countAll(bitsSel())) return;
    change(() => { P.glyphs.set(sel, emptyBits()); }); glyphEdited(); toast('Glyph cleared — undo is available');
  });
  $('t-mirror').addEventListener('click', () => {
    const b = bitsSel(), { cols, rows } = P.grid, nb = b.slice();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) nb[r * MAXC + c] = b[r * MAXC + (cols - 1 - c)];
    change(() => { P.glyphs.set(sel, nb); }); glyphEdited();
  });
  const shiftV = dir => {
    if (tool === 'move' && movePicked(0, dir)) return;
    const b = bitsSel(), { cols, rows } = P.grid;
    for (let c = 0; c < cols; c++) if (b[(dir < 0 ? 0 : rows - 1) * MAXC + c]) { toast('Cannot shift: the glyph touches the edge', true); return; }
    const nb = b.slice();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const sr = r - dir; nb[r * MAXC + c] = sr >= 0 && sr < rows ? b[sr * MAXC + c] : 0; }
    change(() => { P.glyphs.set(sel, nb); }); glyphEdited();
  };
  $('t-up').addEventListener('click', () => shiftV(-1));
  $('t-down').addEventListener('click', () => shiftV(1));
  const shift = dir => {
    if (tool === 'move' && movePicked(dir, 0)) return;
    const b = bitsSel(), { cols, rows } = P.grid;
    for (let r = 0; r < rows; r++) if (b[r * MAXC + (dir < 0 ? 0 : cols - 1)]) { toast('Cannot shift: the glyph touches the edge', true); return; }
    const nb = b.slice();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const sc = c - dir; nb[r * MAXC + c] = sc >= 0 && sc < cols ? b[r * MAXC + sc] : 0; }
    change(() => { P.glyphs.set(sel, nb); }); glyphEdited();
  };
  $('t-left').addEventListener('click', () => shift(-1));
  $('t-right').addEventListener('click', () => shift(1));
}
function step(d) {
  const ids = allGlyphIds(P), i = ids.indexOf(sel);
  select(ids[(i + d + ids.length) % ids.length]);
}
function select(id) {
  if (!P.glyphs.has(id)) return;
  const old = tileEls.get(sel);
  if (old) old.btn.removeAttribute('aria-current');
  sel = id;
  const t = tileEls.get(id);
  if (t) { t.btn.setAttribute('aria-current', 'true'); t.btn.scrollIntoView({ block: 'nearest' }); }
  renderEditor();
  for (const el of document.querySelectorAll('#preview .pv-g')) el.classList.toggle('on', el.getAttribute('data-gid') === id);
}

/* ---------- alphabet ---------- */
function tileBox() { if (P.vector) { const b = lineBox(P); return { W: P.grid.cols + 2, H: b.height, top: b.top }; } const t = thicknessCells(P); return { W: P.grid.cols + t + 2, H: P.grid.rows + t, top: 0.5 + t / 2 }; }
function buildAlphabet() {
  const host = $('alphabet');
  tileEls.clear();
  const groups = new Map();
  for (const def of REGISTRY) { if (!groups.has(def.group)) groups.set(def.group, []); groups.get(def.group).push(def); }
  if (P.symbols.length) groups.set('Symbols', P.symbols.map(s => glyphDef(P, s.id)));
  if (P.ligatures && P.ligatures.length) groups.set('Ligatures', P.ligatures.map(l => glyphDef(P, l.id)));
  const frag = document.createDocumentFragment();
  for (const [name, defs] of groups) {
    frag.append(h('h3', { text: name }));
    const grid = h('div', { class: 'tiles', role: 'group', 'aria-label': name });
    for (const def of defs) {
      const label = def.symbol || def.mark || def.lig ? def.label : def.cp === 0x20 ? '␠' : charOf(def.cp);
      const desc = def.lig ? 'Ligature ' + def.label + ', ' + def.seq.map(c => 'U+' + hex(c)).join(' ') : (def.symbol ? 'Symbol ' + def.label : def.mark ? 'Mark ' + def.name : 'Glyph ' + (def.cp === 0x20 ? 'space' : def.label)) + (def.form ? ' ' + FORM_LABEL[def.form] : '') + ', ' + def.id;
      const path = sv('path', {});
      const svg = sv('svg', { 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'xMidYMid meet' });
      svg.append(path);
      const btn = h('button', { type: 'button', class: 'tile', title: desc, 'aria-label': desc, onclick: () => select(def.id) }, svg, h('span', { class: 'lb', text: label }));
      if (def.id === sel) btn.setAttribute('aria-current', 'true');
      tileEls.set(def.id, { btn, path, svg });
      grid.append(btn);
    }
    frag.append(grid);
  }
  host.replaceChildren(frag);
  queueTiles(allGlyphIds(P));
}
function renderTile(id) {
  const t = tileEls.get(id);
  if (!t) return;
  const o = glyphOutline(P, id), M = o.metrics, B = tileBox();
  const W = Math.max(B.W, M.adv);
  t.svg.setAttribute('viewBox', '0 0 ' + (+W.toFixed(3)) + ' ' + (+B.H.toFixed(3)));
  t.path.setAttribute('d', segsToD(o.contours, M.L - (W - M.adv) / 2, B.top, 1, 3));
  t.btn.classList.toggle('empty', !isDesigned(P, id));
}
function queueTiles(ids) {
  for (const i of ids) tileQueue.add(i);
  if (!tileRAF) tileRAF = nextFrame(processTiles);
}
function processTiles() {
  tileRAF = 0;
  const t0 = performance.now();
  for (const id of tileQueue) {
    tileQueue.delete(id);
    renderTile(id);
    if (performance.now() - t0 > 12) break;
  }
  if (tileQueue.size) tileRAF = nextFrame(processTiles);
}

/* ---------- preview ---------- */
function schedulePreview() { if (!previewRAF) previewRAF = nextFrame(() => { previewRAF = 0; renderPreview(); }); }
function renderPreview() {
  const svg = $('preview');
  const k = P.preview.size / P.grid.rows, pad = 0.5, box = lineBox(P);
  const room = $('pv-scroll').clientWidth;
  const L = layoutText(P, P.preview.text, room > 60 ? room / k - 2 * pad - 0.01 : 0);
  const W = Math.max(40, (L.width + 2 * pad) * k), H = Math.max(20, (L.height + 2 * pad + L.above + L.below) * k);
  svg.setAttribute('width', W.toFixed(1)); svg.setAttribute('height', H.toFixed(1));
  svg.setAttribute('viewBox', '0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2));
  $('pv-scroll').style.background = P.preview.paper;
  const kids = [sv('rect', { width: '100%', height: '100%', fill: P.preview.paper })];
  const defs = sv('defs', {}), made = new Set();
  const g = sv('g', { fill: P.preview.ink });
  const useGlyph = id => {
    const ref = 'pg-' + id.replace('+', '');
    if (!made.has(ref)) {
      made.add(ref);
      const o = glyphOutline(P, id);
      defs.append(sv('path', { id: ref, d: segsToD(o.contours, o.metrics.L, box.top, k, 2) }));
    }
    return ref;
  };
  const title = id => {
    const def = glyphDef(P, id), tt = sv('title', {});
    tt.textContent = 'Edit ' + (def ? (def.cp === 0x20 ? 'space' : def.mark ? def.name : def.label) + (def.form ? ' (' + FORM_LABEL[def.form] + ')' : '') : '') + ' · ' + id;
    return tt;
  };
  L.lines.forEach((ln, li) => {
    const top = pad + L.above + li * L.lineH;
    for (const it of ln.items) {
      for (const m of it.marks || []) {
        const grp = sv('g', { class: 'pv-g pv-mark', 'data-gid': m.id });
        grp.append(title(m.id), sv('use', { href: '#' + useGlyph(m.id), x: ((pad + it.x + m.dx) * k).toFixed(2), y: ((top - m.dy) * k).toFixed(2) }));
        if (m.id === sel) grp.classList.add('on');
        g.append(grp);
      }
      if (it.missing) {
        g.append(sv('rect', { x: ((pad + it.x + 0.5) * k).toFixed(2), y: ((top + 0.5) * k).toFixed(2), width: Math.max(1, (it.adv - 1) * k).toFixed(2), height: Math.max(1, (box.height - 1) * k).toFixed(2), fill: 'none', stroke: '#d33', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
        continue;
      }
      const ref = useGlyph(it.id);
      // each glyph is a clickable group: a transparent hit box over its advance plus the outline
      const grp = sv('g', { class: 'pv-g', 'data-gid': it.id });
      grp.append(title(it.id),
        sv('rect', { class: 'pv-hit', x: ((pad + it.x) * k).toFixed(2), y: (top * k).toFixed(2), width: Math.max(1, it.adv * k).toFixed(2), height: (box.height * k).toFixed(2), fill: 'transparent' }),
        sv('use', { href: '#' + ref, x: ((pad + it.x) * k).toFixed(2), y: (top * k).toFixed(2) }));
      if (it.id === sel) grp.classList.add('on');
      g.prepend(grp); // marks stay on top of the letters' hit boxes
    }
  });
  kids.push(defs, g);
  svg.replaceChildren(...kids);
  $('missing').textContent = L.missing.length ? 'Not in the alphabet (shown as dashed boxes): ' + L.missing.map(c => c === ' ' ? 'space' : c).join(' ') : '';
}
function bindText() {
  const ta = $('text');
  ta.addEventListener('input', () => {
    if (!textPending) textPending = snapshot();
    let v = ta.value;
    if ([...v].length > MAX_TEXT) { v = [...v].slice(0, MAX_TEXT).join(''); ta.value = v; toast('Preview text is limited to ' + MAX_TEXT + ' characters', true); }
    P.preview.text = cleanText(v, MAX_TEXT);
    clearTimeout(textTimer);
    textTimer = setTimeout(flushText, 900);
    updateHistButtons(); schedulePreview(); scheduleSave();
  });
  ta.addEventListener('blur', flushText);
  // click a glyph in the preview to open it in the editor
  $('preview').addEventListener('click', e => {
    const grp = e.target.closest && e.target.closest('.pv-g');
    if (!grp) return;
    const id = grp.getAttribute('data-gid');
    if (!id || !P.glyphs.has(id)) return;
    select(id);
    schedulePreview();
    const ed = $('editor');
    ed.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    ed.focus({ preventScroll: true });
    const def = glyphDef(P, id);
    toast('Editing ' + (def ? (def.cp === 0x20 ? 'space' : def.mark ? def.name : def.label) + (def.form ? ' — ' + FORM_LABEL[def.form] : '') : id));
  });
}

/* ---------- symbols ---------- */
function freePUA() { for (let cp = PUA_START; cp <= PUA_END; cp++) if (!P.symbolByCp.has(cp)) return cp; return null; }
function addSymbol(name, cp, cells) {
  const sym = { id: gidOf(cp), cp, name };
  change(() => {
    P.symbols.push(sym); reindexSymbols(P);
    P.glyphs.set(sym.id, bitsFromCells(cells || []));
  });
  buildAlphabet(); select(sym.id); renderSymbolList(); schedulePreview(); scheduleSave();
  return sym;
}
function bindSymbols() {
  $('sym-add').addEventListener('click', () => {
    showErr('sym-err', '');
    if (P.symbols.length >= MAX_SYMBOLS) { showErr('sym-err', 'Symbol limit reached'); return; }
    let name = cleanName($('sym-name').value);
    const chRaw = $('sym-char').value;
    let cp;
    if (chRaw.trim() === '') {
      cp = freePUA();
      if (cp == null) { showErr('sym-err', 'No free Private Use code point left'); return; }
    } else {
      const chars = [...chRaw.trim()];
      if (chars.length !== 1) { showErr('sym-err', 'Enter exactly one character — sequences (emoji with modifiers, flags, letters with marks) are not supported'); return; }
      cp = chars[0].codePointAt(0);
      const err = validateMapping(cp, P);
      if (err) { showErr('sym-err', err + ' (U+' + hex(cp) + ')'); return; }
    }
    if (!name) name = 'Symbol ' + (P.symbols.length + 1);
    addSymbol(name, cp, []);
    $('sym-name').value = ''; $('sym-char').value = '';
    toast('Symbol added as U+' + hex(cp) + ' — draw it in the editor');
  });
  $('sym-random').addEventListener('click', () => {
    showErr('sym-err', '');
    const cp = freePUA();
    if (cp == null || P.symbols.length >= MAX_SYMBOLS) { showErr('sym-err', 'No free Private Use code point left'); return; }
    while (P.symbols.some(s => s.name === 'Random ' + symbolCounter)) symbolCounter++;
    addSymbol('Random ' + symbolCounter++, cp, randomSymbolCells(P.grid.cols, P.grid.rows));
    toast('Random symbol created as U+' + hex(cp));
  });
}
function insertIntoText(ch) {
  const ta = $('text');
  flushText();
  const v = P.preview.text, start = Math.min(ta.selectionStart ?? v.length, v.length), end = Math.min(ta.selectionEnd ?? v.length, v.length);
  change(() => { P.preview.text = v.slice(0, start) + ch + v.slice(end); });
  ta.value = P.preview.text;
  ta.setSelectionRange(start + ch.length, start + ch.length);
  schedulePreview(); scheduleSave(); toast('Inserted into preview — undo is available');
}
function renderSymbolList() {
  const ul = $('sym-list');
  const items = P.symbols.map(s => {
    const o = glyphOutline(P, s.id), M = o.metrics, B = tileBox(), W = Math.max(B.W, M.adv);
    const svg = sv('svg', { viewBox: '0 0 ' + (+W.toFixed(3)) + ' ' + (+B.H.toFixed(3)), 'aria-hidden': 'true' });
    svg.append(sv('path', { d: segsToD(o.contours, M.L - (W - M.adv) / 2, B.top, 1, 3) }));
    return h('li', {}, svg,
      h('div', { class: 'nm' }, h('div', { class: 'nm', text: s.name }), h('div', { class: 'cp', text: 'U+' + hex(s.cp) + (s.cp >= PUA_START && s.cp <= PUA_END ? ' · private use' : ' · ' + charOf(s.cp)) })),
      h('div', { class: 'acts' },
        h('button', { type: 'button', text: 'Edit', 'aria-label': 'Edit symbol ' + s.name, onclick: () => select(s.id) }),
        h('button', { type: 'button', text: 'Insert', 'aria-label': 'Insert symbol ' + s.name + ' into preview text', onclick: () => insertIntoText(charOf(s.cp)) }),
        h('button', { type: 'button', text: 'Remove', 'aria-label': 'Remove symbol ' + s.name, onclick: () => removeSymbol(s.id) })));
  });
  ul.replaceChildren(...items);
}
function removeSymbol(id) {
  change(() => {
    P.symbols = P.symbols.filter(s => s.id !== id); reindexSymbols(P);
    P.glyphs.delete(id);
    if (sel === id) sel = REGISTRY[0].id;
  });
  buildAlphabet(); select(sel); renderSymbolList(); schedulePreview(); scheduleSave();
  toast('Symbol removed — undo is available');
}

/* ---------- export ---------- */
function baseName() { return psName(P.family).replace(/-Regular$/, ''); }
function download(name, data, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function downloadProject() { download(baseName() + '.qatra.json', serializeProject(P, true), 'application/json'); toast('Project downloaded'); }
function bindExports() {
  const svgOut = (file, svg) => { download(file, svg, 'image/svg+xml'); return { text: 'File: ' + file + ' (' + kb(new Blob([svg]).size) + ')' }; };
  $('ex-glyph').addEventListener('click', () => {
    const def = glyphDef(P, sel), file = baseName() + '-' + sel.replace('+', '') + '.svg';
    const done = [svgOut(file, glyphSvg(P, sel, false)), { text: 'Letter:', chars: def ? glyphChar(def) : sel }];
    showReport('SVG glyph exported', { done, skipped: isDesigned(P, sel) ? [] : [{ text: 'This letter is empty, so the image is blank' }] });
  });
  $('ex-alpha').addEventListener('click', () => {
    const done = [svgOut(baseName() + '-alphabet.svg', alphabetSvg(P)), { text: 'Drawn glyphs: ' + allGlyphIds(P).filter(id => isDesigned(P, id)).length }];
    showReport('SVG alphabet exported', { done, skipped: undrawnReport(P) });
  });
  $('ex-spec').addEventListener('click', () => {
    const L = layoutText(P, P.preview.text);
    const done = [svgOut(baseName() + '-specimen.svg', specimenSvg(P)), { text: 'Lines: ' + L.lines.length + ' · characters: ' + [...P.preview.text].filter(c => c.trim()).length }];
    const miss = [...new Set(L.missing || [])];
    showReport('SVG specimen exported', { done, skipped: miss.length ? [{ text: 'Not in the alphabet, drawn as dashed boxes: ' + miss.length, chars: miss.slice(0, 12).join(' ') + (miss.length > 12 ? ' …' : '') }] : [] });
  });
  const fontOut = async (kind, variable, woff) => {
    try {
      const r = variable ? buildVariableTTF(P) : buildOTF(P);
      const bytes = woff ? await buildWOFF(r.bytes) : r.bytes;
      const file = r.info.ps + (woff ? '.woff' : variable ? '.ttf' : '.otf');
      download(file, bytes, woff ? 'font/woff' : variable ? 'font/ttf' : 'font/otf');
      showReport(kind + ' exported', fontReport(P, r.info, file, bytes.length, variable));
    } catch (e) { toast('Font export failed: ' + e.message, true); }
  };
  $('ex-otf').addEventListener('click', () => fontOut('OTF font', false, false));
  $('ex-woff').addEventListener('click', () => fontOut('WOFF font', false, true));
  $('ex-vttf').addEventListener('click', () => fontOut('Variable TTF', true, false));
  $('ex-vwoff').addEventListener('click', () => fontOut('Variable WOFF', true, true));
  $('pj-save').addEventListener('click', downloadProject);
  $('pj-open').addEventListener('click', () => $('pj-file').click());
  $('pj-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (/\.(otf|ttf|woff2?)$/i.test(f.name) || /^font\//.test(f.type)) { openFontFile(f); return; }
    if (f.size > FILE_LIMIT) { toast('Import failed: file is larger than 20 MB. Current project kept.', true); return; }
    const rd = new FileReader();
    rd.onerror = () => toast('Import failed: file could not be read. Current project kept.', true);
    rd.onload = () => {
      let res;
      try { res = parseProject(String(rd.result)); }
      catch (err) { toast('Import failed: ' + (err instanceof ProjectError ? err.message : 'unreadable file') + '. Current project kept.', true); return; }
      change(() => { loadInto(res.project); });
      afterOpen();
      toast('Project opened' + (res.ignored ? ' (' + res.ignored + ' unknown glyphs ignored)' : ''));
    };
    rd.readAsText(f);
  });
  $('pj-new').addEventListener('click', () => {
    const start = blank => {
      $('banner').hidden = true;
      change(() => { loadInto(newProject(blank)); });
      sel = REGISTRY[0].id;
      afterOpen();
      toast('New project started — undo brings the previous one back');
    };
    showBanner('Start a new project with the default settings? The current one is replaced (undo brings it back; download JSON first to keep a copy).', [
      ['Start with starter letters', () => start(false)],
      ['Start with empty letters', () => start(true)]
    ]);
    $('banner').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    $('banner').querySelector('button').focus({ preventScroll: true });
  });
  $('pj-starter').addEventListener('click', () => { change(() => { const n = newProject(false); keepPreviewAndSymbols(n); loadInto(n); }); refreshEverything(); scheduleSave(); toast('Starter alphabet loaded — undo is available'); });
  $('pj-blank').addEventListener('click', () => { change(() => { const n = newProject(true); n.grid = Object.assign({}, P.grid); keepPreviewAndSymbols(n); loadInto(n); }); refreshEverything(); scheduleSave(); toast('Blank alphabet — undo is available'); });
}
function keepPreviewAndSymbols(n) {
  n.family = P.family; n.shape = Object.assign({}, P.shape); n.effects = Object.assign({}, P.effects); n.proportional = P.proportional; n.preview = Object.assign({}, P.preview);
  n.symbols = P.symbols.map(s => Object.assign({}, s)); reindexSymbols(n);
  for (const s of n.symbols) n.glyphs.set(s.id, P.glyphs.get(s.id) || emptyBits());
}
function loadInto(n) {
  P.family = n.family; P.grid = n.grid; P.shape = n.shape; P.proportional = n.proportional; P.preview = n.preview;
  P.glyphs = n.glyphs; P.symbols = n.symbols; P.ligatures = n.ligatures || []; reindexSymbols(P);
  P.vector = n.vector || null; P.effects = Object.assign({}, EFFECT_DEFAULTS, n.effects); P.nameTag = n.nameTag !== false;
  if (!P.glyphs.has(sel)) sel = REGISTRY[0].id;
}
function afterOpen() {
  SRC.last = null;
  cursor.c = Math.min(cursor.c, P.grid.cols - 1); cursor.r = Math.min(cursor.r, P.grid.rows - 1);
  refreshEverything(); scheduleSave();
}
/* A font exported from Qatra opens as its project: exactly, from the project stored inside it,
   or rebuilt from its pixels when it was exported before fonts carried the project. */
async function readQatraFont(buf) {
  let tables;
  try { tables = await sfntTables(buf); } catch (e) { return null; }
  return qatraFontInfo(tables);
}
async function openQatraFont(buf, file, info) {
  if (!info) info = await readQatraFont(buf);
  if (!info) { toast('“' + file + '” was not made with Qatra. To redraw it, use “Use a font” in the left panel.', true); return false; }
  let n, msg;
  if (info.project) {
    try { n = projectFromFont(info); }
    catch (err) { toast('Could not open the project inside the font: ' + (err instanceof ProjectError ? err.message : 'damaged data'), true); return false; }
    msg = 'Opened ' + file + ' with its original drawing and settings';
  } else {
    let r;
    try {
      const src = await loadSourceFont(buf, file);
      SRC.font = src; SRC.last = null;
      $('src-name').textContent = 'Loaded: ' + file + '.';
      await new Promise(res => setTimeout(res, 30));
      r = rebuildQatraFont(src, info);
    } catch (err) { toast('Could not rebuild the font: ' + err.message, true); return false; }
    n = r.project;
    n.preview = Object.assign({}, P.preview);
    msg = 'Rebuilt ' + r.drawn + ' glyphs from ' + file + ' · style ' + r.style + ' (' + Math.round(r.match * 100) + '% match)' + (r.marksAdded ? ' · starter tashkeel added' : '');
  }
  change(() => { loadInto(n); });
  afterOpen();
  toast(msg + ' — undo brings the previous project back');
  return true;
}
function openFontFile(f) {
  if (f.size > SOURCE_LIMIT) { toast('Font not opened: file is larger than 30 MB', true); return; }
  const rd = new FileReader();
  rd.onerror = () => toast('Font not opened: file could not be read', true);
  rd.onload = () => { toast('Opening ' + f.name + '…'); openQatraFont(rd.result, f.name); };
  rd.readAsArrayBuffer(f);
}
function refreshEverything() {
  syncControls(); buildAlphabet(); renderEditor(); renderSymbolList(); onShapeChanged(); renderPreview(); updateHistButtons();
}

/* ---------- font to pixels ---------- */
const SRC = { font: null, opt: Object.assign(JSON.parse(JSON.stringify(SOURCE_DEFAULTS)), { mode: 'pixel' }), last: null, timer: 0, busy: false };
function srcCtl(key, label, unit, host) {
  const [lo, hi] = SOURCE_LIMITS[key], id = 'src-n-' + key;
  const range = h('input', { type: 'range', min: lo, max: hi, step: 1, 'aria-label': label + ' slider' });
  const num = h('input', { type: 'number', id, min: lo, max: hi, step: 1, inputmode: 'numeric', 'aria-describedby': 'src-e-' + key });
  const err = h('p', { class: 'err', id: 'src-e-' + key, role: 'alert', hidden: true });
  host.append(h('div', { class: 'ctl' }, h('label', { for: id, text: label }), range, num, h('span', { class: 'unit', text: unit }), err));
  range.value = num.value = String(SRC.opt[key]);
  const set = v => { SRC.opt[key] = v; range.value = num.value = String(v); err.hidden = true; num.removeAttribute('aria-invalid'); scheduleSourceApply(); };
  range.addEventListener('input', () => set(+range.value));
  const commit = () => {
    const v = num.value.trim() === '' ? NaN : Number(num.value);
    if (!Number.isInteger(v) || v < lo || v > hi) { num.setAttribute('aria-invalid', 'true'); err.textContent = 'Use a whole number from ' + lo + ' to ' + hi; err.hidden = false; return; }
    set(v);
  };
  num.addEventListener('change', commit);
  num.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
}
/* After the first Apply, option changes re-apply automatically and replace that same undo step. */
function scheduleSourceApply() {
  if (!SRC.last) return;
  clearTimeout(SRC.timer);
  SRC.timer = setTimeout(() => applySource(true), 250);
}
function sourceStepIsLatest() {
  const L = SRC.last;
  if (!L || hist.undo[hist.undo.length - 1] !== L.snap || textPending || hist.redo.length) return false;
  if (P.grid.cols !== L.cols || P.grid.rows !== L.rows || P.grid.baseline !== L.baseline) return false;
  if (P.vector !== L.vector) return false;
  for (const [id, b] of L.set) if (P.glyphs.get(id) !== b) return false;
  return true;
}
function applySource(auto) {
  if (!SRC.font || SRC.busy) return;
  if (!Object.values(SRC.opt.groups).some(Boolean)) { $('src-report').textContent = 'Pick at least one group of characters.'; return; }
  SRC.busy = true;
  let res = null;
  const vec = SRC.opt.mode === 'vector';
  let ligNew = [];
  const run = () => {
    // ligatures of the font join the alphabet; the ones that cannot be drawn are taken out again
    const had = new Set((P.ligatures || []).map(l => l.id));
    if (SRC.opt.groups.ligs && SRC.font.ligatures && SRC.font.ligatures.length)
      addLigatures(P, SRC.font.ligatures.filter(l => l.seq.every(cp => REG_BY_ID.has(directGlyphId(cp, P)))));
    ligNew = (P.ligatures || []).filter(l => !had.has(l.id));
    const dropLigs = keep => {
      const gone = new Set(ligNew.filter(l => !keep(l.id)).map(l => l.id));
      if (!gone.size) return;
      P.ligatures = P.ligatures.filter(l => !gone.has(l.id));
      for (const id of gone) P.glyphs.delete(id);
      ligNew = ligNew.filter(l => !gone.has(l.id));
    };
    if (vec) {
      res = traceSourceFont(SRC.font, P, SRC.opt);
      // the pixel letters stay in the project; keep the grid they were drawn for, so going back restores it
      const pg = P.vector && P.vector.pg ? P.vector.pg : { cols: P.grid.cols, rows: P.grid.rows, baseline: P.grid.baseline };
      P.vector = Object.freeze(Object.assign({}, res.vector, { pg })); P.grid.rows = 20; P.grid.baseline = 15;
      let mx = 0; for (const g of P.vector.glyphs.values()) mx = Math.max(mx, g.adv);
      P.grid.cols = clamp(Math.ceil(mx / (UPM / 20)), MINC, MAXC);
      res.glyphs = new Map();
      dropLigs(id => { const g = res.vector.glyphs.get(id); return !!(g && g.contours.length); });
      return;
    }
    P.vector = null;
    if (SRC.opt.rows) { P.grid.rows = SRC.opt.rows; P.grid.baseline = clamp(Math.round(SRC.opt.rows * 0.75), 1, SRC.opt.rows); }
    res = EFFECTS.pixel.fromSource(SRC.font, P, SRC.opt);
    P.grid.cols = res.cols;
    for (const [id, b] of res.glyphs) P.glyphs.set(id, b);
    dropLigs(id => res.glyphs.has(id));
  };
  try {
    if (auto && sourceStepIsLatest()) {
      // start again from the state before the first Apply, without a new undo step
      const base = SRC.last.snap;
      P.glyphs = new Map(base.glyphs); P.grid = Object.assign({}, base.grid); P.vector = base.vector; P.ligatures = (base.ligatures || []).slice();
      run();
    } else {
      if (change(run) === false) return;
    }
  } catch (e) { toast('Font conversion failed: ' + e.message, true); return; }
  finally { SRC.busy = false; }
  SRC.last = { snap: hist.undo[hist.undo.length - 1], set: new Map(res.glyphs), cols: P.grid.cols, rows: P.grid.rows, baseline: P.grid.baseline, vector: P.vector };
  cursor.c = Math.min(cursor.c, P.grid.cols - 1); cursor.r = Math.min(cursor.r, P.grid.rows - 1);
  refreshEverything(); scheduleSave();
  const list = (a, n) => a.slice(0, n).join(' ') + (a.length > n ? ' …' : '');
  if (vec) {
    const n = [...res.vector.glyphs.values()].filter(g => g.contours.length).length;
    let m2 = 'Traced ' + n + ' of ' + res.total + ' glyphs from ' + SRC.font.file + ' as outlines. Pick effects in the Shape panel.';
    if (res.missing.length) m2 += ' The font lacks ' + res.missing.length + ': ' + list(res.missing, 12) + '.';
    if (ligNew.length) m2 += ' Ligatures found: ' + ligNew.length + '.';
    m2 += ' Undo restores the previous letters.';
    $('src-report').textContent = m2;
    if (!auto) toast('Outlines ready: ' + n + ' glyphs');
    return;
  }
  let msg = 'Converted ' + res.glyphs.size + ' of ' + res.total + ' glyphs from ' + SRC.font.file + '.';
  if (res.missing.length) msg += ' Kept your drawing for ' + res.missing.length + ' the font lacks: ' + list(res.missing, 12) + '.';
  if (res.thin.length) msg += ' ' + res.thin.length + ' have strokes thinner than the threshold and were kept visible with a lower one: ' + list(res.thin, 12) + '.';
  if (res.clipped.length) msg += ' ' + res.clipped.length + ' did not fit the grid and were cut: ' + list(res.clipped, 12) + '. Lower the size or add rows/columns.';
  if (ligNew.length) msg += ' Ligatures found: ' + ligNew.length + '.';
  if (res.ligCut && res.ligCut.length) msg += ' ' + res.ligCut.length + ' ligatures are wider than the grid and were left out: ' + list(res.ligCut, 8) + '.';
  msg += ' Undo restores the previous drawings.';
  $('src-report').textContent = msg;
  if (!auto) toast('Font applied: ' + res.glyphs.size + ' glyphs converted');
}
function bindSource() {
  const host = $('src-sliders');
  srcCtl('size', 'Size', '%', host);
  srcCtl('weight', 'Ink threshold', '%', host);
  srcCtl('shift', 'Vertical shift', 'cell', host);
  for (const g of ['latin', 'arabic', 'other', 'symbols', 'ligs'])
    $('src-g-' + g).addEventListener('change', e => { SRC.opt.groups[g] = e.target.checked; scheduleSourceApply(); });
  $('src-rows').addEventListener('change', e => { const v = Number(e.target.value); SRC.opt.rows = [0, 12, 16, 20, 24].includes(v) ? v : 0; scheduleSourceApply(); });
  $('src-widen').addEventListener('change', e => { SRC.opt.widen = e.target.checked; scheduleSourceApply(); });
  const syncMode = () => { const v = SRC.opt.mode === 'vector'; $('src-pixel-opts').hidden = v; $('src-widen-row').hidden = v; };
  for (const r of document.querySelectorAll('input[name=srcmode]')) r.addEventListener('change', e => { SRC.opt.mode = e.target.value; SRC.last = null; syncMode(); });
  syncMode();
  $('src-pick').addEventListener('click', () => { SRC.autoApply = false; $('src-file').click(); });
  $('src-qatra-open').addEventListener('click', async () => {
    const q = SRC.qatra; if (!q) return;
    $('src-qatra-open').disabled = true;
    try { if (await openQatraFont(q.buf, q.file, q.info)) $('src-qatra').hidden = true; }
    finally { $('src-qatra-open').disabled = false; }
  });
  $('src-apply').addEventListener('click', () => {
    clearTimeout(SRC.timer);
    if (SRC.opt.mode !== 'vector') { applySource(false); return; }
    $('src-report').textContent = 'Tracing outlines…'; $('src-apply').disabled = true;
    setTimeout(() => { try { applySource(false); } finally { $('src-apply').disabled = false; } }, 30);
  });
  $('src-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > SOURCE_LIMIT) { toast('Font not loaded: file is larger than 30 MB', true); return; }
    $('src-name').textContent = 'Loading ' + f.name + '…';
    const rd = new FileReader();
    rd.onerror = () => { $('src-name').textContent = SRC.font ? 'Loaded: ' + SRC.font.file : 'No font loaded.'; toast('Font not loaded: file could not be read', true); };
    rd.onload = async () => {
      try {
        SRC.font = await loadSourceFont(rd.result, f.name);
        SRC.last = null;
        try { SRC.font.ligatures = fontLigatures(await sfntTables(rd.result)); } catch (e) { SRC.font.ligatures = []; }
        $('src-name').textContent = 'Loaded: ' + f.name + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB). Adjust the options, then Apply.';
        $('src-opts').hidden = false; $('src-apply').disabled = false; $('src-report').textContent = '';
        syncLookMode();
        // picked from the Look tab: straight to outlines with effects
        if (SRC.autoApply) { SRC.autoApply = false; $('src-apply').click(); }
        const buf = rd.result, info = await readQatraFont(buf);
        SRC.qatra = info ? { buf, info, file: f.name } : null;
        $('src-qatra').hidden = !info;
        if (info) $('src-qatra-msg').textContent = 'This font was made with Qatra. ' + (info.project
          ? 'It carries its project: open it to edit the same drawing with the same style and settings, nothing redrawn.'
          : 'It was exported before fonts carried their project, so its pixels are read back from the letters and the closest style is picked.') + ' Apply below would trace it as a new font instead.';
      } catch (err) {
        $('src-name').textContent = SRC.font ? 'Loaded: ' + SRC.font.file : 'No font loaded.';
        SRC.autoApply = false;
        toast('Font not loaded: ' + err.message, true);
      }
    };
    rd.readAsArrayBuffer(f);
  });
}

/* ---------- outline effects ---------- */
const FX_DIRS = [[0, '→'], [45, '↘'], [90, '↓'], [135, '↙'], [180, '←'], [225, '↖'], [270, '↑'], [315, '↗']];
const FX_GROUPS = [
  { host: 'fx-corner-cards', name: 'Corners', cur: e => e.round > 0 ? 'round' : 'sharp', cards: [
    { id: 'sharp', label: 'Sharp', fx: () => ({ round: 0 }) },
    { id: 'round', label: 'Rounded', fx: e => ({ round: e.round > 0 ? e.round : 40 }) }] },
  { host: 'fx-fill-cards', name: 'Fill', cur: e => e.fill, cards: [
    { id: 'solid', label: 'Solid', fx: () => ({ fill: 'solid' }) },
    { id: 'outline', label: 'Outline', fx: () => ({ fill: 'outline' }) },
    { id: 'inline', label: 'Inline', fx: () => ({ fill: 'inline' }) },
    { id: 'stripes', label: 'Stripes', fx: () => ({ fill: 'stripes' }) },
    { id: 'double', label: 'Double', fx: () => ({ fill: 'double' }) },
    { id: 'dots', label: 'Dots', fx: () => ({ fill: 'dots' }) },
    { id: 'diagonal', label: 'Diagonal', fx: () => ({ fill: 'diagonal' }) },
    { id: 'tiles', label: 'Tiles', fx: () => ({ fill: 'tiles' }) },
    { id: 'strip', label: 'Pixel strips', fx: () => ({ fill: 'strip' }) },
    { id: 'taper', label: 'Tapered stripes', fx: () => ({ fill: 'taper' }) },
    { id: 'topo', label: 'Contours', fx: () => ({ fill: 'topo' }) },
    { id: 'dither', label: 'Dither', fx: () => ({ fill: 'dither' }) },
    { id: 'echo', label: 'Echoes', fx: () => ({ fill: 'echo' }) },
    { id: 'glitch', label: 'Glitch', fx: () => ({ fill: 'glitch' }) },
    { id: 'wavy', label: 'Wavy', fx: () => ({ fill: 'wavy' }) },
    { id: 'dashed', label: 'Dashed', fx: () => ({ fill: 'dashed' }) }] },
  { host: 'fx-tprof-cards', name: 'Stripe profile', cur: e => e.tprof, cards: [
    ['flat', 'Flat'], ['capsule', 'Capsule'], ['oval', 'Oval'], ['conic', 'Conic'], ['reverse', 'Reverse conic'], ['bulge', 'Bulge'],
    ['pinch', 'Pinch'], ['double', 'Double cone'], ['wave', 'Wave'], ['beaded', 'Beaded'], ['stepped', 'Stepped'], ['organic', 'Organic']
  ].map(([id, label]) => ({ id, label, fx: () => ({ tprof: id, fill: 'taper' }) })) },
  { host: 'fx-shadow-cards', name: 'Shadow', cur: e => e.shadow, cards: [
    { id: 'none', label: 'None', fx: () => ({ shadow: 'none' }) },
    { id: 'drop', label: 'Drop', fx: e => ({ shadow: 'drop', length: e.length || 80 }) },
    { id: 'extrude', label: '3D', fx: e => ({ shadow: 'extrude', length: e.length || 80 }) },
    { id: 'halo', label: 'Halo', fx: e => ({ shadow: 'halo', length: Math.min(e.length || 30, 40), sgap: e.sgap || 14 }) },
    { id: 'hatch', label: 'Hatched', fx: e => ({ shadow: 'hatch', length: e.length || 80 }) },
    { id: 'fade', label: 'Fade', fx: e => ({ shadow: 'fade', length: e.length || 120 }) }] },
  { host: 'fx-lines-cards', name: 'Behind the letters', cur: e => e.backdrop, cards: [
    { id: 'none', label: 'Nothing', fx: () => ({ backdrop: 'none' }) },
    { id: 'lines', label: 'Lines', fx: () => ({ backdrop: 'lines' }) },
    { id: 'dots', label: 'Dots', fx: () => ({ backdrop: 'dots' }) },
    { id: 'tag', label: 'Tag', fx: () => ({ backdrop: 'tag' }) }] }
];
function setEffect(k, v, msg) {
  if (P.effects[k] === v) return;
  change(() => { P.effects[k] = v; });
  syncEffects(); onShapeChanged(); scheduleSave();
  if (msg) toast(msg);
}
function pickEffect(g, c) {
  if (g.cur(P.effects) === c.id) return;
  change(() => { Object.assign(P.effects, c.fx(P.effects)); });
  syncControls(); onShapeChanged(); scheduleSave();
  toast(g.name + ': ' + c.label);
}
function cardKeys(host, ids, cur, pick) {
  host.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const n = ids[(ids.indexOf(cur()) + d + ids.length) % ids.length];
    pick(n); host.querySelector('[data-id="' + n + '"]').focus();
  });
}
function bindEffects() {
  const fx = (key, host) => { ctlWraps[key] = makeCtl(key, () => P.effects[key], v => { P.effects[key] = v; onShapeChanged(); }, $(host)); };
  fx('round', 'fx-round');
  fx('line', 'fx-fill-ctl'); fx('space', 'fx-fill-ctl');
  fx('length', 'fx-shadow-ctl'); fx('sgap', 'fx-shadow-ctl');
  for (const k of ['bcount', 'bspace', 'bwidth', 'bstart']) fx(k, 'fx-lines-ctl');
  for (const k of ['dsize', 'dspace', 'bpad']) fx(k, 'fx-back-ctl');
  for (const k of ['psize', 'pspace', 'pangle', 'gmin', 'gangle']) fx(k, 'fx-pixel-ctl');
  for (const k of ['dcell', 'ecount', 'gslice', 'gamp', 'wamp', 'wlen', 'dlen', 'dgap']) fx(k, 'fx-fill-ctl');
  fx('sfade', 'fx-shadow-ctl'); fx('sspace', 'fx-shadow-ctl');
  const PSHAPES = [['square', 'Square'], ['circle', 'Circle'], ['diamond', 'Diamond'], ['plus', 'Plus'], ['capsule', 'Capsule'], ['oval', 'Oval'], ['conic', 'Conic'], ['reverse', 'Reverse conic'], ['bulge', 'Bulge'], ['pinch', 'Pinch'], ['double', 'Double cone'], ['wave', 'Wave'], ['beaded', 'Beaded'], ['stepped', 'Stepped'], ['organic', 'Organic']];
  const psel = $('fx-pshape');
  for (const [v, l] of PSHAPES) psel.append(h('option', { value: v, text: l }));
  psel.addEventListener('change', () => {
    change(() => { P.effects.pshape = psel.value; P.effects.fill = 'strip'; });
    syncEffects(); onShapeChanged(); scheduleSave();
    toast('Pixel type: ' + psel.selectedOptions[0].textContent);
  });
  $('fx-pgrad').addEventListener('change', e => setEffect('pgrad', e.target.checked, e.target.checked ? 'Pixels get smaller across the letter' : 'Pixels all the same size'));
  $('fx-bcut').addEventListener('change', e => setEffect('bcut', e.target.checked, e.target.checked ? 'The background cuts through the letters' : 'The background sits behind the letters'));
  for (const g of FX_GROUPS) {
    const host = $(g.host);
    for (const c of g.cards) {
      const b = lookCard(c.label, g.name + ': ' + c.label, { 'data-id': c.id });
      b.addEventListener('click', () => pickEffect(g, c));
      host.append(b);
    }
    cardKeys(host, g.cards.map(c => c.id), () => g.cur(P.effects), id => pickEffect(g, g.cards.find(c => c.id === id)));
  }
  const dirs = $('fx-dir');
  for (const [a, ch] of FX_DIRS) {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-id': a, text: ch, 'aria-label': 'Shadow towards ' + ch, title: 'Shadow direction' });
    b.addEventListener('click', () => setEffect('angle', a));
    dirs.append(b);
  }
  cardKeys(dirs, FX_DIRS.map(d => d[0]), () => P.effects.angle, a => setEffect('angle', +a));
  $('fx-bfit').addEventListener('change', e => setEffect('bfit', e.target.checked, e.target.checked ? 'Lines cover the full letter height' : 'Lines: set count and height yourself'));
  $('fx-exit').addEventListener('click', () => {
    if (!P.vector) return;
    change(() => { const pg = P.vector.pg; P.vector = null; if (pg) P.grid = Object.assign({}, pg); });
    refreshEverything(); scheduleSave();
    toast('Back to pixel letters — undo returns to the outlines');
  });
}
/* previews: a letter of the uploaded font with the current effects plus each card's option */
let fxThumbKey = '', fxThumbTimer = 0;
function fxSample() {
  for (const id of ['U+0041', 'U+0052', 'U+0042']) { const g = P.vector.glyphs.get(id); if (g && g.contours.length) return g; }
  for (const g of P.vector.glyphs.values()) if (g.contours.length) return g;
  return null;
}
function renderFxThumbs() {
  if (!P.vector) return;
  const key = effectsKey(P.effects);
  if (fxThumbKey === key && renderFxThumbs.v === P.vector) return;
  fxThumbKey = key; renderFxThumbs.v = P.vector;
  const vg = fxSample(), ext = vectorExtent(P.vector);
  for (const g of FX_GROUPS) for (const c of g.cards) {
    if (g.host === 'fx-tprof-cards' && P.effects.fill !== 'taper') continue; // hidden now; the key changes when they show
    const b = $(g.host).querySelector('[data-id="' + c.id + '"]');
    if (!vg) { b._path.setAttribute('d', ''); continue; }
    const e = Object.assign({}, P.effects, c.fx(P.effects));
    const r = applyEffects(vg, e, ext), bb = segsBBox(r.segs);
    if (!bb) { b._path.setAttribute('d', ''); continue; }
    const size = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) * 1.18, cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
    b._svg.setAttribute('viewBox', [cx - size / 2, -cy - size / 2, size, size].map(v => +v.toFixed(1)).join(' '));
    b._path.setAttribute('d', segsToD(r.segs, 0, 0, 1, 1));
  }
}
function scheduleFxThumbs() { clearTimeout(fxThumbTimer); fxThumbTimer = setTimeout(renderFxThumbs, 180); }
/* the Look tab's switch: pixel letters, or a font's smooth outlines with effects.
   Choosing effects without outlines yet opens a short intro with a one-step font picker. */
let fxIntro = false;
function syncLookMode() {
  const on = !!P.vector; if (on) fxIntro = false;
  const want = on || fxIntro ? 'vector' : 'pixel';
  for (const r of document.querySelectorAll('input[name=lookmode]')) r.checked = r.value === want;
  $('fx-intro').hidden = on || !fxIntro;
  $('pixel-shape').hidden = on || fxIntro;
  const use = $('fx-use'), f = SRC.font;
  use.hidden = !f;
  if (f) use.textContent = 'Use ' + f.file;
}
function bindLookMode() {
  for (const r of document.querySelectorAll('input[name=lookmode]')) r.addEventListener('change', e => {
    if (e.target.value === 'pixel') { fxIntro = false; if (P.vector) $('fx-exit').click(); }
    else if (!P.vector) fxIntro = true;
    syncLookMode();
  });
  const vectorMode = () => { const r = document.querySelector('input[name=srcmode][value=vector]'); if (!r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } };
  $('fx-pick').addEventListener('click', () => { vectorMode(); SRC.autoApply = true; $('src-file').click(); });
  $('fx-use').addEventListener('click', () => { if (!SRC.font) return; vectorMode(); $('src-apply').click(); });
}
function syncEffects() {
  const on = !!P.vector, e = P.effects;
  $('fx-panel').hidden = !on; $('grid-sec').hidden = on;
  syncLookMode();
  const gt = document.querySelector('.side-tabs [data-tab=grid]'); if (gt && gt.hidden !== on) { gt.hidden = on; if (on && currentTab() === 'grid') showTab('look'); }
  $('look-mode').textContent = on ? 'Outline effects' : 'Pixel styles';
  for (const id of ['t-mirror', 't-left', 't-right', 't-up', 't-down', 't-clear']) $(id).disabled = on;
  for (const r of document.querySelectorAll('input[name=tool]')) r.disabled = on;
  for (const id of ['ex-vttf', 'ex-vwoff']) { $(id).disabled = on; $(id).setAttribute('data-tip', on ? 'Variable fonts are for the pixel styles; outline effects export as OTF or WOFF' : TIPS[id]); }
  $('editor').setAttribute('aria-roledescription', on ? 'glyph outline' : 'pixel grid');
  if (!on) return;
  $('fx-src').textContent = 'Outlines from ' + P.vector.name + '. Effects stack and apply to every letter and to the exported fonts. Sizes are in font units (1000 u = one em).';
  for (const g of FX_GROUPS) {
    const cur = g.cur(e);
    for (const b of $(g.host).children) { const on2 = b.dataset.id === cur; b.setAttribute('aria-checked', on2 ? 'true' : 'false'); b.tabIndex = on2 ? 0 : -1; }
  }
  for (const b of document.querySelectorAll('#fx-dir button')) {
    const sel = +b.dataset.id === e.angle;
    b.setAttribute('aria-checked', sel ? 'true' : 'false'); b.tabIndex = sel ? 0 : -1;
  }
  ctlWraps.round.hidden = !(e.round > 0);
  const px = e.fill === 'strip';
  $('fx-pixel-opts').hidden = !px;
  $('fx-taper-opts').hidden = e.fill !== 'taper';
  $('fx-pgrad').checked = !!e.pgrad;
  $('fx-pshape').value = e.pshape;
  ctlWraps.psize.hidden = ctlWraps.pspace.hidden = ctlWraps.pangle.hidden = !px;
  ctlWraps.gmin.hidden = ctlWraps.gangle.hidden = !(px && e.pgrad);
  // which sliders each fill reads
  const f = e.fill;
  ctlWraps.line.hidden = ['solid', 'strip', 'dither', 'glitch'].includes(f);
  ctlWraps.space.hidden = !['inline', 'stripes', 'double', 'dots', 'diagonal', 'tiles', 'taper', 'topo', 'echo', 'dither'].includes(f);
  ctlWraps.dcell.hidden = f !== 'dither';
  ctlWraps.ecount.hidden = f !== 'echo';
  ctlWraps.gslice.hidden = ctlWraps.gamp.hidden = f !== 'glitch';
  ctlWraps.wamp.hidden = ctlWraps.wlen.hidden = f !== 'wavy';
  ctlWraps.dlen.hidden = ctlWraps.dgap.hidden = f !== 'dashed';
  ctlWraps.sfade.hidden = ctlWraps.sspace.hidden = e.shadow !== 'fade';
  $('fx-shadow-opts').hidden = e.shadow === 'none';
  $('fx-dir').hidden = e.shadow === 'halo';
  ctlWraps.length.querySelector('label').textContent = e.shadow === 'halo' ? 'Halo width' : 'Shadow length';
  $('fx-lines-opts').hidden = e.backdrop !== 'lines';
  $('fx-bcut-row').hidden = e.backdrop !== 'lines' && e.backdrop !== 'dots';
  $('fx-bcut').checked = !!e.bcut;
  ctlWraps.dsize.hidden = ctlWraps.dspace.hidden = e.backdrop !== 'dots';
  ctlWraps.bpad.hidden = e.backdrop !== 'tag';
  $('fx-bfit').checked = e.bfit !== false;
  ctlWraps.bcount.hidden = ctlWraps.bstart.hidden = e.bfit !== false;
  scheduleFxThumbs();
}

/* ---------- settings tabs ---------- */
/* ---- zoom of the drawing grid: 100% fits the area; above it the area scrolls ---- */
const ZOOM_KEY = 'qatra.zoom', ZOOM_STEPS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5];
let edZoom = 1;
function applyZoom() {
  const wrap = $('ed-wrap'), svg = $('editor');
  if (edZoom === 1) { svg.style.width = ''; svg.style.height = ''; wrap.classList.remove('zoomed'); }
  else {
    wrap.classList.add('zoomed');
    // the grid's own box at 100% (the viewBox fitted into the area), times the zoom
    const vb = (svg.getAttribute('viewBox') || '0 0 1 1').split(' ').map(Number);
    const fit = Math.min(wrap.clientWidth / vb[2], wrap.clientHeight / vb[3]);
    svg.style.width = Math.round(vb[2] * fit * edZoom) + 'px';
    svg.style.height = Math.round(vb[3] * fit * edZoom) + 'px';
  }
  $('z-fit').textContent = Math.round(edZoom * 100) + '%';
  $('z-out').disabled = edZoom <= ZOOM_STEPS[0];
  $('z-in').disabled = edZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1];
}
/* keeps the point under (ax, ay) of the area, or its centre, in place */
function setZoom(z, ax, ay) {
  const wrap = $('ed-wrap');
  z = clamp(z, ZOOM_STEPS[0], ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  if (z === edZoom) return;
  if (ax == null) { ax = wrap.clientWidth / 2; ay = wrap.clientHeight / 2; }
  const fx = (wrap.scrollLeft + ax) / Math.max(1, wrap.scrollWidth), fy = (wrap.scrollTop + ay) / Math.max(1, wrap.scrollHeight);
  edZoom = z; applyZoom();
  wrap.scrollLeft = fx * wrap.scrollWidth - ax; wrap.scrollTop = fy * wrap.scrollHeight - ay;
  storageSet(ZOOM_KEY, String(z));
}
function stepZoom(dir, ax, ay) {
  const i = ZOOM_STEPS.findIndex(s => s >= edZoom - 1e-6);
  setZoom(ZOOM_STEPS[clamp((ZOOM_STEPS[i] > edZoom + 1e-6 && dir > 0 ? i - 1 : i) + dir, 0, ZOOM_STEPS.length - 1)], ax, ay);
}
function bindZoom() {
  const wrap = $('ed-wrap');
  const z = Number(storageGet(ZOOM_KEY));
  edZoom = ZOOM_STEPS.includes(z) ? z : 1;
  $('z-in').addEventListener('click', () => stepZoom(1));
  $('z-out').addEventListener('click', () => stepZoom(-1));
  $('z-fit').addEventListener('click', () => setZoom(1));
  wrap.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    stepZoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // middle-button drag moves around a zoomed grid
  let pan = null;
  wrap.addEventListener('pointerdown', e => {
    if (e.button !== 1 || edZoom === 1) return;
    e.preventDefault(); e.stopPropagation();
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, l: wrap.scrollLeft, t: wrap.scrollTop };
    wrap.setPointerCapture(e.pointerId); wrap.classList.add('panning');
  }, true);
  wrap.addEventListener('mousedown', e => { if (e.button === 1 && edZoom !== 1) e.preventDefault(); }); // no autoscroll
  wrap.addEventListener('pointermove', e => { if (pan && e.pointerId === pan.id) { wrap.scrollLeft = pan.l - (e.clientX - pan.x); wrap.scrollTop = pan.t - (e.clientY - pan.y); } });
  const end = e => { if (pan && e.pointerId === pan.id) { pan = null; wrap.classList.remove('panning'); } };
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
  if (typeof ResizeObserver === 'function') {
    let last = '';
    new ResizeObserver(() => { const k = wrap.clientWidth + 'x' + wrap.clientHeight; if (k !== last) { last = k; if (edZoom !== 1) applyZoom(); } }).observe(wrap);
  }
  applyZoom();
}
const TAB_KEY = 'qatra.tab', PANEL_KEY = 'qatra.panels';
const panels = { left: true, pv: true };
function setPanels(left, pv, quiet) {
  panels.left = !!left; panels.pv = !!pv;
  const w = document.querySelector('.work');
  w.classList.toggle('no-left', !panels.left); w.classList.toggle('no-pv', !panels.pv);
  $('tg-left').setAttribute('aria-pressed', String(panels.left)); $('tg-pv').setAttribute('aria-pressed', String(panels.pv));
  if (!quiet) storageSet(PANEL_KEY, JSON.stringify(panels));
  if (panels.pv) schedulePreview();
}
function showTab(name) {
  const tabs = [...document.querySelectorAll('.side-tabs [role=tab]')].filter(b => !b.hidden);
  if (!tabs.some(b => b.dataset.tab === name)) name = tabs[0].dataset.tab;
  for (const b of document.querySelectorAll('.side-tabs [role=tab]')) { const on = b.dataset.tab === name; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }
  for (const sec of document.querySelectorAll('#side-body > [data-tab]')) sec.classList.toggle('tab-off', sec.dataset.tab !== name);
  $('side-body').scrollTop = 0;
  storageSet(TAB_KEY, name);
}
function currentTab() { const b = document.querySelector('.side-tabs [aria-selected=true]'); return b ? b.dataset.tab : 'look'; }
function bindTabs() {
  const tabs = [...document.querySelectorAll('.side-tabs [role=tab]')];
  for (const b of tabs) {
    b.addEventListener('click', () => showTab(b.dataset.tab));
    b.addEventListener('keydown', e => {
      const vis = tabs.filter(x => !x.hidden), i = vis.indexOf(b);
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const rtl = document.documentElement.dir === 'rtl', n = vis[(i + (rtl ? -d : d) + vis.length) % vis.length];
      showTab(n.dataset.tab); n.focus();
    });
  }
  showTab(storageGet(TAB_KEY) || 'look');
  // the settings and preview panels can be hidden to give the drawing grid more room
  let pn = { left: true, pv: true };
  try { pn = Object.assign(pn, JSON.parse(storageGet(PANEL_KEY) || '{}')); } catch (e) { /* default */ }
  setPanels(pn.left !== false, pn.pv !== false, true);
  $('tg-left').addEventListener('click', () => setPanels(!panels.left, panels.pv));
  bindLookMode();
  bindZoom();
  $('tg-pv').addEventListener('click', () => setPanels(panels.left, !panels.pv));
  // phones: the preview stays pinned only while the settings are on screen
  if (typeof IntersectionObserver === 'function')
    new IntersectionObserver(es => { for (const e of es) document.querySelector('.work').classList.toggle('pv-pin', e.isIntersecting); }, { rootMargin: '-40% 0px 0px 0px' }).observe(document.querySelector('.left'));
  if (typeof ResizeObserver === 'function') {
    let w = 0;
    new ResizeObserver(() => { const nw = $('pv-scroll').clientWidth; if (Math.abs(nw - w) > 2) { w = nw; schedulePreview(); } }).observe($('pv-scroll'));
  }
}

/* ---------- start ---------- */
function init() {
  initTheme();
  initLanguage();
  initTips();
  $('lang').addEventListener('click', () => { setLanguage(I18N.lang === 'ar' ? 'en' : 'ar'); refreshEverything(); });
  // storage probe
  try { const k = '__qatra_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); }
  catch (e) { store.ok = false; }
  P = newProject(false);
  const raw = storageGet(STORE_KEY);
  if (raw != null) {
    try { loadInto(parseProject(raw).project); }
    catch (e) {
      store.blocked = true; store.raw = raw;
      showBanner('The autosaved project could not be read (' + (e instanceof ProjectError ? e.message : 'damaged data') + '). It has not been overwritten. Download it for recovery, or discard it to resume autosaving.', [
        ['Download raw autosave', () => download('qatra-autosave-recovery.json', store.raw, 'application/json')],
        ['Discard and autosave again', () => { store.blocked = false; store.raw = null; $('banner').hidden = true; saveNow(); }]
      ]);
    }
  }
  if (!store.ok) showBanner('Browser storage is unavailable here, so nothing is autosaved. Editing works — download a JSON backup to keep your work.', [['Download JSON', () => downloadProject()]]);
  sel = REGISTRY[0].id;
  bindControls(); bindEffects(); bindEditor(); bindText(); bindSymbols(); bindExports(); bindSource();
  bindTabs();
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  document.addEventListener('keydown', e => {
    const t = e.target;
    const typing = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button'].includes(t.type)));
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); }
  });
  window.addEventListener('beforeunload', () => { flushText(); if (store.timer) saveNow(); });
  refreshEverything();
  saveNow();
}
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}
