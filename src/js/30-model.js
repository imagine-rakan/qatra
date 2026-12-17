/* ===================== Project model, shaping, layout, SVG, files ===================== */

const DEFAULT_SHAPE = { style: 'pixel', roundness: 35, join: 40, gap: 10, thickness: 0, weight: 40, dot: 80, merge: true, mergeDir: 'both', diagonal: true, outline: false, liquid: true };
const DEFAULT_PREVIEW = {
  text: 'Qatra liquid pixels\nسلام من قطرة بكسل\nABC xyz 0123 ٤٥٦٧',
  size: 56, tracking: 0, leading: 2, ink: '#17171c', paper: '#f3f0e8'
};

function newProject(blank) {
  const p = {
    family: 'Qatra Liquid',
    grid: Object.assign({}, DEFAULT_GRID),
    shape: Object.assign({}, DEFAULT_SHAPE),
    proportional: true,
    nameTag: true,                                  // add the style to exported font names
    preview: Object.assign({}, DEFAULT_PREVIEW),
    glyphs: new Map(),
    vector: null,                                   // outline mode: shapes traced from an uploaded font
    effects: Object.assign({}, EFFECT_DEFAULTS),
    symbols: [],
    symbolByCp: new Map(),
    ligatures: []                                   // [{id, seq:[cp], jp, jn, name}]
  };
  for (const def of REGISTRY) p.glyphs.set(def.id, blank ? emptyBits() : bitsFromCells(def.starter));
  return p;
}
function reindexSymbols(p) {
  p.symbolByCp = new Map();
  for (const s of p.symbols) p.symbolByCp.set(s.cp, s);
}
function glyphDef(p, id) {
  const d = REG_BY_ID.get(id);
  if (d) return d;
  if (isLigId(id)) {
    const l = (p.ligatures || []).find(x => x.id === id);
    return l ? { id: l.id, cp: null, seq: l.seq, label: String.fromCodePoint(...l.seq), name: l.name, group: 'Ligatures', join: joinOf(id), lig: true, jp: l.jp, jn: l.jn } : null;
  }
  const s = p.symbols.find(x => x.id === id);
  return s ? { id: s.id, cp: s.cp, label: s.name, group: 'Symbols', join: {}, symbol: true } : null;
}
function allGlyphIds(p) { return REGISTRY.map(d => d.id).concat(p.symbols.map(s => s.id), (p.ligatures || []).map(l => l.id)); }
/* Ligatures (compound letters, from uploaded fonts): one glyph for a run of characters. The id
   carries the joining: r = joins the letter before (right side in Arabic), l = joins the one after. */
const MAX_LIGATURES = 500, MAX_LIG_LEN = 8;
function ligId(seq, jp, jn) { return 'LIG_' + seq.map(hex).join('_') + '-' + (jp ? 'r' : '') + (jn ? 'l' : ''); }
function isLigId(id) { return typeof id === 'string' && id.startsWith('LIG_'); }
function joinOf(id) {
  const d = REG_BY_ID.get(id);
  if (d) return d.join;
  if (isLigId(id)) { const m = /-(r?)(l?)$/.exec(id); return m ? { r: !!m[1], l: !!m[2] } : {}; }
  return {};
}
/* Joining forms of each character inside a ligature: [{cp, jp, jn}] */
function ligParts(seq, jp, jn) {
  const types = seq.map(joiningType);
  const canNext = t => t === 'D' || t === 'C', canPrev = t => t === 'D' || t === 'R' || t === 'C';
  return seq.map((cp, k) => ({
    cp,
    jp: k > 0 ? canNext(types[k - 1]) && canPrev(types[k]) : jp,
    jn: k < seq.length - 1 ? canNext(types[k]) && canPrev(types[k + 1]) : jn
  }));
}
/* Adds ligatures (deduplicated) with empty drawings; returns how many were new. */
function addLigatures(p, list) {
  if (!p.ligatures) p.ligatures = [];
  let added = 0;
  for (const l of list) {
    if (p.ligatures.length >= MAX_LIGATURES) break;
    const id = ligId(l.seq, l.jp, l.jn);
    if (p.ligatures.some(x => x.id === id)) continue;
    p.ligatures.push({ id, seq: l.seq.slice(), jp: !!l.jp, jn: !!l.jn, name: l.name || '' });
    if (!p.glyphs.has(id)) p.glyphs.set(id, emptyBits());
    added++;
  }
  return added;
}
function isDesigned(p, id) {
  if (p.vector) return vectorDesigned(p, id);
  const b = p.glyphs.get(id);
  return !!b && countVisible(b, p.grid.cols, p.grid.rows) > 0;
}

/* ---- outline cache: bits arrays are immutable, so identity + settings key is enough ---- */
const OUTLINE_CACHE = new WeakMap();
function settingsKey(p) {
  const s = p.shape, g = p.grid;
  return [styleOf(s), s.liquid === false ? 0 : 1, s.weight, s.dot, g.cols, g.rows, g.baseline, s.roundness, s.join, s.gap, s.thickness, s.merge ? 1 : 0, s.mergeDir, s.diagonal ? 1 : 0, s.outline ? 1 : 0, p.proportional ? 1 : 0].join('|');
}
function glyphOutline(p, id) {
  if (p.vector) return vectorGlyphOutline(p, id);
  const bits = p.glyphs.get(id) || emptyBits();
  const join = joinOf(id);
  const key = settingsKey(p) + '|' + (join.l ? 1 : 0) + (join.r ? 1 : 0);
  let m = OUTLINE_CACHE.get(bits);
  if (!m) { m = new Map(); OUTLINE_CACHE.set(bits, m); }
  let o = m.get(key);
  if (!o) {
    o = glyphOutlineRaw(bits, p.grid, p.shape, p.proportional, join);
    if (m.size > 8) m.clear();
    m.set(key, o);
  }
  return o;
}
function hasCachedOutline(p, id) {
  if (p.vector) return hasCachedVector(p, id);
  const bits = p.glyphs.get(id); if (!bits) return true;
  const m = OUTLINE_CACHE.get(bits); if (!m) return false;
  const join = joinOf(id);
  return m.has(settingsKey(p) + '|' + (join.l ? 1 : 0) + (join.r ? 1 : 0));
}
function thicknessCells(p) { if (p.vector) return 0; const t = effectiveShape(p.shape).thickness / 100; return t < G_MIN_FEATURE ? 0 : t; }
function lineBox(p) { if (p.vector) return vectorLineBox(p); const t = thicknessCells(p); return { top: 0.5 + t / 2, height: p.grid.rows + t }; }

/* ---- Arabic shaping (logical order) ---- */
function joiningType(cp) {
  if ((cp >= 0x064B && cp <= 0x065F) || cp === 0x0670 || (cp >= 0x0610 && cp <= 0x061A)) return 'T';
  const a = ARABIC_BASE.get(cp);
  return a ? a.type : 'U';
}
function usable(p, id) { return id && (isDesigned(p, id)); }

function shapeLine(p, cps) {
  const n = cps.length, types = cps.map(joiningType), items = [];
  const prevIdx = i => { for (let j = i - 1; j >= 0; j--) if (types[j] !== 'T') return j; return -1; };
  const nextIdx = i => { for (let j = i + 1; j < n; j++) if (types[j] !== 'T') return j; return -1; };
  const canNext = t => t === 'D' || t === 'C';
  const canPrev = t => t === 'D' || t === 'R' || t === 'C';
  const joinsPrev = i => { const j = prevIdx(i); return j >= 0 && canNext(types[j]) && canPrev(types[i]); };
  const joinsNext = i => { const j = nextIdx(i); return j >= 0 && canNext(types[i]) && canPrev(types[j]); };
  // a mark rides on the last base before it (bidi then moves the cluster as one); with no base it
  // stands on its own, and a mark that is not drawn is only reported
  const attach = cp => {
    const id = gidOf(cp), def = REG_BY_ID.get(id);
    if (!def || !def.mark || !usable(p, id)) { items.push({ cps: [cp], id: null, missing: true, mark: true }); return; }
    for (let j = items.length - 1; j >= 0; j--) if (!items[j].mark) { (items[j].marks || (items[j].marks = [])).push(id); return; }
    items.push({ cps: [cp], id, lone: true });
  };
  // drawn ligatures, longest first: a run of characters (no marks inside) in the same joining
  // context becomes one glyph
  const ligs = (p.ligatures || []).filter(l => usable(p, l.id)).sort((a, b) => b.seq.length - a.seq.length);
  const ligAt = i => {
    for (const l of ligs) {
      const m = l.seq.length;
      if (i + m > n || l.seq[0] !== cps[i]) continue;
      let k = 1; while (k < m && cps[i + k] === l.seq[k]) k++;
      if (k < m) continue;
      if (l.jp !== joinsPrev(i) || l.jn !== joinsNext(i + m - 1)) continue;
      return l;
    }
    return null;
  };
  for (let i = 0; i < n; i++) {
    const cp = cps[i], t = types[i];
    if (t === 'T') { attach(cp); continue; }
    const lg = ligs.length ? ligAt(i) : null;
    if (lg) { items.push({ cps: lg.seq.slice(), id: lg.id }); i += lg.seq.length - 1; continue; }
    if (cp === 0x0644) {
      const k = nextIdx(i);
      if (k >= 0 && LAM_ALEF_MAP.has(cps[k])) {
        const lig = LAM_ALEF_MAP.get(cps[k]);
        const id = joinsPrev(i) ? lig.fina : lig.isol;
        if (usable(p, id)) { items.push({ cps: [cp, cps[k]], id }); for (let j = i + 1; j < k; j++) attach(cps[j]); i = k; continue; }
      }
    }
    const ar = ARABIC_BASE.get(cp);
    if (ar && !p.symbolByCp.has(cp)) {
      const jp = joinsPrev(i), jn = joinsNext(i);
      const form = ar.type === 'C' ? 'isol' : jp && jn ? 'medi' : jn ? 'init' : jp ? 'fina' : 'isol';
      let id = ar.forms[form] || ar.forms.isol;
      if (!usable(p, id)) id = ar.forms.isol;
      items.push({ cps: [cp], id: usable(p, id) ? id : null, missing: !usable(p, id) });
      continue;
    }
    let id = directGlyphId(cp, p);
    if (cp === 0xA0) id = gidOf(0x20);
    const ok = id && (usable(p, id) || cp === 0x20 || cp === 0xA0);
    items.push({ cps: [cp], id: ok ? id : null, missing: !ok });
  }
  return items;
}

/* ---- minimal bidi (paragraph level, no explicit embeddings) ---- */
function bidiClass(cp) {
  if (cp >= 0x0660 && cp <= 0x0669) return 'AN';
  if (cp >= 0x06F0 && cp <= 0x06F9) return 'EN';
  if (cp >= 0x30 && cp <= 0x39) return 'EN';
  if ((cp >= 0x0590 && cp <= 0x08FF) || (cp >= 0xFB1D && cp <= 0xFDFF) || (cp >= 0xFE70 && cp <= 0xFEFF)) return 'R';
  if ((cp >= 0x41 && cp <= 0x5A) || (cp >= 0x61 && cp <= 0x7A)) return 'L';
  if (cp < 0x80 || cp === 0xA0 || cp === 0xAB || cp === 0xBB) return 'N';
  if (cp >= PUA_START && cp <= PUA_END) return 'N';
  return /\p{L}/u.test(String.fromCodePoint(cp)) ? 'L' : 'N';
}
const MIRROR = { 0x28: 0x29, 0x29: 0x28, 0x5B: 0x5D, 0x5D: 0x5B, 0x7B: 0x7D, 0x7D: 0x7B, 0x3C: 0x3E, 0x3E: 0x3C, 0xAB: 0xBB, 0xBB: 0xAB };

function bidiReorder(p, items) {
  const cls = items.map(it => bidiClass(it.cps[0]));
  let base = 0;
  for (const c of cls) { if (c === 'L') { base = 0; break; } if (c === 'R') { base = 1; break; } }
  let lastStrong = base ? 'R' : 'L';
  const t = cls.map(c => {
    if (c === 'L' || c === 'R') { lastStrong = c; return c; }
    if (c === 'EN') return lastStrong === 'R' ? 'AN' : (base ? 'AN' : 'L');
    return c;
  });
  const strongAt = i => (t[i] === 'L' ? 'L' : (t[i] === 'R' || t[i] === 'AN') ? 'R' : null);
  const res = t.slice();
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== 'N') continue;
    let j = i; while (j < t.length && t[j] === 'N') j++;
    let before = base ? 'R' : 'L';
    for (let k = i - 1; k >= 0; k--) { const s = strongAt(k); if (s) { before = s; break; } }
    const after = j < t.length ? strongAt(j) : (base ? 'R' : 'L');
    const dir = before === after ? before : (base ? 'R' : 'L');
    for (let k = i; k < j; k++) res[k] = dir;
    i = j - 1;
  }
  const levels = res.map(c => base === 0 ? (c === 'L' ? 0 : c === 'R' ? 1 : 2) : (c === 'R' ? 1 : 2));
  const order = items.map((_, i) => i);
  const maxL = Math.max(0, ...levels);
  for (let lev = maxL; lev >= 1; lev--) {
    let i = 0;
    while (i < order.length) {
      if (levels[order[i]] >= lev) {
        let j = i; while (j < order.length && levels[order[j]] >= lev) j++;
        const seg = order.slice(i, j).reverse();
        for (let k = 0; k < seg.length; k++) order[i + k] = seg[k];
        i = j;
      } else i++;
    }
  }
  const out = order.map(i => {
    const it = items[i];
    if (levels[i] % 2 === 1 && MIRROR[it.cps[0]] && it.cps.length === 1) {
      const mid = directGlyphId(MIRROR[it.cps[0]], p);
      if (mid && usable(p, mid)) return Object.assign({}, it, { id: mid });
    }
    return it;
  });
  return { items: out, rtl: base === 1 };
}

/* ---- layout in cell units ---- */
/* ---- Arabic marks: anchors in cell units (pen space x, y up), shared by the preview and GPOS ---- */
const MARK_GAP = 1;
const INK_CACHE = new WeakMap();
function inkBox(p, id) {
  const o = glyphOutline(p, id);
  let b = INK_CACHE.get(o);
  if (b === undefined) {
    const bb = o.contours.length ? segsBBox(o.contours) : null;
    b = bb ? { cx: (bb.x0 + bb.x1) / 2 - o.metrics.L, top: bb.y1, bottom: bb.y0 } : null;
    INK_CACHE.set(o, b);
  }
  return b;
}
function markSide(id) { const d = REG_BY_ID.get(id); return d ? d.mark || null : null; }
/* where a mark of this side attaches on a base (or, for mkmk, on a mark of the same side) */
function attachAnchor(p, id, side) { const b = inkBox(p, id); return b && { x: b.cx, y: side === 'below' ? b.bottom - MARK_GAP : b.top + MARK_GAP }; }
/* the mark's own anchor: the edge facing the base */
function markAnchor(p, id) { const b = inkBox(p, id); return b && { x: b.cx, y: markSide(id) === 'below' ? b.top : b.bottom }; }
function sortMarks(ids) { const k = id => MARK_ORDER[REG_BY_ID.get(id).cp] || 230; return ids.slice().sort((a, b) => k(a) - k(b)); }
/* offsets (cell units, y up) of each mark's origin from its base's origin */
function placeMarks(p, baseId, baseAdv, ids) {
  const out = [];
  let prev = null;
  for (const id of sortMarks(ids)) {
    const side = markSide(id), m = markAnchor(p, id);
    if (!m) continue;
    let a = null;
    if (prev && prev.side === side) { const q = attachAnchor(p, prev.id, side); a = { x: q.x + prev.dx, y: q.y + prev.dy }; }
    else if (baseId) a = attachAnchor(p, baseId, side);
    if (!a) a = { x: baseAdv / 2, y: m.y };
    prev = { id, side, dx: a.x - m.x, dy: a.y - m.y };
    out.push(prev);
  }
  return out;
}

/* the line box grown to hold these glyphs' ink: outline effects (echoes, halos, shadows) can reach past it */
function inkLineBox(p, ids) {
  const box = lineBox(p);
  if (!p.vector) return box;
  let top = box.top, bottom = box.top - box.height;
  for (const id of ids) { const b = inkBox(p, id); if (b) { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); } }
  return { top, height: top - bottom };
}
/* maxWidth (cells, optional) wraps lines at spaces so they fit */
function layoutText(p, text, maxWidth) {
  const t = thicknessCells(p);
  const box0 = lineBox(p);
  let above = 0, below = 0;
  const reach = ms => { for (const m of ms) { const b = inkBox(p, m.id); above = Math.max(above, b.top + m.dy - box0.top); below = Math.max(below, box0.top - box0.height - (b.bottom + m.dy)); } return ms; };
  const lines = [], missing = new Set();
  const trk = p.preview.tracking;
  const lay = (line, record) => {
    const cps = [];
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      if (cp === 9) { cps.push(32, 32, 32, 32); continue; }
      if (isControl(cp) || isSurrogate(cp)) continue;
      cps.push(cp);
    }
    const shaped = shapeLine(p, cps);
    const { items, rtl } = bidiReorder(p, shaped);
    const placed = [];
    let pen = 0, prev = null;
    for (const it of items) {
      if (it.mark) { if (record) missing.add(String.fromCodePoint(it.cps[0])); continue; }
      const j = it.id ? joinOf(it.id) : {};
      if (prev && !(prev.join.r && j.l)) pen += trk;
      if (!it.id) {
        if (record) missing.add(String.fromCodePoint(...it.cps));
        const adv = Math.max(2, Math.round(p.grid.cols * 0.6)) + t + 1;
        const e = { x: pen, adv, missing: true, text: String.fromCodePoint(...it.cps), join: {} };
        if (it.marks && record) e.marks = reach(placeMarks(p, null, adv, it.marks));
        placed.push(e);
        pen += adv; prev = { join: {} }; continue;
      }
      const o = glyphOutline(p, it.id);
      const e = { x: pen, adv: o.metrics.adv, id: it.id, L: o.metrics.L, join: j };
      if (it.marks && record) e.marks = reach(placeMarks(p, it.id, o.metrics.adv, it.marks));
      placed.push(e);
      pen += o.metrics.adv; prev = { join: j };
    }
    return { items: placed, width: pen, rtl };
  };
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n');
  const rows = [];
  for (const line of raw) {
    if (!(maxWidth > 0) || lay(line, false).width <= maxWidth) { rows.push(line); continue; }
    let cur = '';
    for (const w of line.split(' ')) {
      const cand = cur ? cur + ' ' + w : w;
      if (!cur || lay(cand, false).width <= maxWidth) cur = cand; else { rows.push(cur); cur = w; }
    }
    rows.push(cur);
  }
  let width = 0;
  for (const line of rows) { const ln = lay(line, true); lines.push(ln); width = Math.max(width, ln.width); }
  for (const ln of lines) if (ln.rtl) { const dx = width - ln.width; for (const it of ln.items) it.x += dx; }
  const box = lineBox(p);
  if (p.vector) {
    const ib = inkLineBox(p, lines.flatMap(ln => ln.items.filter(it => !it.missing).map(it => it.id)));
    above = Math.max(above, ib.top - box.top); below = Math.max(below, ib.height - box.height - (ib.top - box.top));
  }
  const lineH = box.height + p.preview.leading;
  return { lines, width, lineH, height: lines.length ? (lines.length - 1) * lineH + box.height : box.height, missing: [...missing], above: Math.max(0, above), below: Math.max(0, below) };
}

/* ---- SVG export (strings; every label is XML-escaped) ---- */
function xmlEscape(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '');
}
function svgDoc(w, h, body, title, paper) {
  const W = +w.toFixed(2), H = +h.toFixed(2);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">\n' +
    '<title>' + xmlEscape(title) + '</title>\n' +
    (paper ? '<rect width="100%" height="100%" fill="' + paper + '"/>\n' : '') + body + '</svg>\n';
}
const SVG_CELL = 20;
function glyphSvg(p, id, withPaper) {
  const o = glyphOutline(p, id), M = o.metrics, box = inkLineBox(p, [id]), k = SVG_CELL;
  const d = segsToD(o.contours, M.L, box.top, k, 3);
  const def = glyphDef(p, id);
  return svgDoc(M.adv * k, box.height * k, d ? '<path fill="' + p.preview.ink + '" fill-rule="nonzero" d="' + d + '"/>\n' : '',
    p.family + ' — ' + (def ? def.label : id) + ' (' + id + ')', withPaper ? p.preview.paper : null);
}
function alphabetSvg(p) {
  const k = SVG_CELL, ids = allGlyphIds(p).filter(id => isDesigned(p, id)), box = inkLineBox(p, ids);
  const widest = p.vector ? Math.max(0, ...ids.map(id => glyphOutline(p, id).metrics.adv)) : 0;
  const perRow = 12, cellW = Math.max(p.grid.cols + thicknessCells(p) + 2, widest + 2) * k, labelH = 18, cellH = box.height * k + labelH + 10;
  let body = '';
  ids.forEach((id, i) => {
    const o = glyphOutline(p, id), M = o.metrics;
    const gx = (i % perRow) * cellW, gy = Math.floor(i / perRow) * cellH;
    const ox = gx + (cellW - M.adv * k) / 2;
    const d = segsToD(o.contours, M.L - ox / k, box.top + (gy + labelH) / k, k, 3);
    const def = glyphDef(p, id);
    body += '<text x="' + (gx + 4) + '" y="' + (gy + 13) + '" font-family="monospace" font-size="11" fill="' + p.preview.ink + '" opacity="0.6">' + xmlEscape(id) + '</text>\n';
    if (d) body += '<path fill="' + p.preview.ink + '" d="' + d + '"><title>' + xmlEscape(def ? def.label : id) + '</title></path>\n';
  });
  const rows = Math.max(1, Math.ceil(ids.length / perRow));
  return svgDoc(perRow * cellW, rows * cellH, body, p.family + ' — alphabet', p.preview.paper);
}
function specimenSvg(p) {
  const k = p.preview.size / p.grid.rows, L = layoutText(p, p.preview.text), box = lineBox(p);
  const pad = 0.5;
  let body = '';
  L.lines.forEach((ln, li) => {
    const top = pad + L.above + li * L.lineH;
    for (const it of ln.items) {
      if (it.missing) {
        body += '<rect x="' + ((pad + it.x + 0.5) * k).toFixed(2) + '" y="' + ((top + 0.5) * k).toFixed(2) + '" width="' + ((it.adv - 1) * k).toFixed(2) + '" height="' + ((box.height - 1) * k).toFixed(2) + '" fill="none" stroke="#d33" stroke-dasharray="4 3"/>\n';
        continue;
      }
      const o = glyphOutline(p, it.id);
      const d = segsToD(o.contours, it.L - (pad + it.x), box.top + top, k, 2);
      if (d) body += '<path d="' + d + '"/>\n';
    }
    for (const it of ln.items) for (const m of it.marks || []) {
      const o = glyphOutline(p, m.id);
      const d = segsToD(o.contours, o.metrics.L - (pad + it.x + m.dx), box.top + top - m.dy, k, 2);
      if (d) body += '<path d="' + d + '"/>\n';
    }
  });
  const W = (L.width + 2 * pad) * k, H = (L.height + 2 * pad + L.above + L.below) * k;
  return svgDoc(Math.max(W, 10), Math.max(H, 10), '<g fill="' + p.preview.ink + '">\n' + body + '</g>\n', p.family + ' — specimen', p.preview.paper);
}

/* ---- project files ---- */
function serializeProject(p, pretty) {
  const glyphs = {};
  for (const [id, b] of p.glyphs) { const cells = cellsFromBits(b); if (cells.length) glyphs[id] = cells; }
  const obj = {
    format: APP.schema, version: APP.schemaVersion, app: APP.name + ' ' + APP.version,
    family: p.family, grid: p.grid, shape: p.shape, proportional: p.proportional,
    preview: p.preview, symbols: p.symbols.map(s => ({ id: s.id, cp: s.cp, name: s.name })), glyphs
  };
  obj.effects = p.effects;
  obj.nameTag = p.nameTag !== false;
  if (p.ligatures && p.ligatures.length) obj.ligatures = p.ligatures.map(l => { const o = { seq: l.seq, jp: l.jp, jn: l.jn }; if (l.name) o.name = l.name; return o; });
  if (p.vector) {
    const vg = {};
    for (const [id, g] of p.vector.glyphs) { const e = { a: g.adv, c: g.contours }; if (g.l) e.l = 1; if (g.r) e.r = 1; vg[id] = e; }
    obj.vector = { name: p.vector.name, asc: p.vector.asc, desc: p.vector.desc, space: p.vector.space, glyphs: vg };
    if (p.vector.pg) obj.vector.pixelGrid = Object.assign({}, p.vector.pg);
  }
  return pretty ? JSON.stringify(obj, null, 1) : JSON.stringify(obj);
}

class ProjectError extends Error {}
function fail(msg) { throw new ProjectError(msg); }
function vNum(v, lim, name) {
  if (!isNum(v)) fail(name + ' must be a finite number');
  if (v < lim.min || v > lim.max) fail(name + ' must be between ' + lim.min + ' and ' + lim.max);
  return v;
}
function vInt(v, a, b, name) {
  if (!Number.isInteger(v) || v < a || v > b) fail(name + ' must be a whole number from ' + a + ' to ' + b);
  return v;
}
function validateMapping(cp, p, ignoreId) {
  if (!Number.isInteger(cp) || cp < 0x20 || cp > 0x10FFFF) return 'Not a valid Unicode code point';
  if (isControl(cp)) return 'Control characters cannot be mapped';
  if (isSurrogate(cp)) return 'Lone surrogates cannot be mapped';
  if (isNonChar(cp)) return 'Unicode noncharacters cannot be mapped';
  if (isFormatOrMark(cp)) return 'Combining marks, joiners and selectors are not supported';
  if (cp === 0x20 || cp === 0xA0) return 'Space is reserved';
  if (ARABIC_BASE.has(cp)) return 'Already used by the Arabic letter ' + charOf(cp);
  const id = gidOf(cp);
  if (REG_BY_ID.has(id)) return 'Already used by the built-in glyph ' + REG_BY_ID.get(id).label;
  const s = p.symbolByCp.get(cp);
  if (s && s.id !== ignoreId) return 'Already used by the symbol “' + s.name + '”';
  return null;
}
const MAX_VECTOR_NUMBERS = 4e6;
function parseVector(v, p) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail('Outline data must be an object');
  const name = typeof v.name === 'string' ? cleanName(v.name) || 'font' : 'font';
  const num = (x, lo, hi, what) => { if (!isNum(x) || x < lo || x > hi) fail(what + ' must be a number from ' + lo + ' to ' + hi); return x; };
  const asc = num(v.asc, 0, 5000, 'Outline ascent'), desc = num(v.desc, 0, 5000, 'Outline descent');
  const space = v.space == null ? 250 : num(v.space, 0, 5000, 'Outline space width');
  if (!v.glyphs || typeof v.glyphs !== 'object' || Array.isArray(v.glyphs)) fail('Outline glyphs must be an object');
  const glyphs = new Map();
  let total = 0;
  for (const id of Object.keys(v.glyphs)) {
    if (!p.glyphs.has(id)) continue;
    const g = v.glyphs[id];
    if (!g || typeof g !== 'object' || !Array.isArray(g.c)) fail('Outline glyph ' + id + ' is invalid');
    const adv = num(g.a, 0, 10000, 'Outline glyph ' + id + ' advance');
    const contours = [];
    for (const c of g.c) {
      if (!Array.isArray(c) || c.length < 6 || c.length % 2) fail('Outline glyph ' + id + ' has an invalid contour');
      total += c.length;
      if (total > MAX_VECTOR_NUMBERS) fail('Outline data is too large');
      for (const x of c) if (!isNum(x) || Math.abs(x) > 20000) fail('Outline glyph ' + id + ' has an invalid point');
      contours.push(c.slice());
    }
    glyphs.set(id, Object.freeze({ adv, l: g.l === 1 || g.l === true, r: g.r === 1 || g.r === true, contours }));
  }
  // the grid of the pixel letters kept under the outlines (absent in older projects)
  let pg = null;
  const g0 = v.pixelGrid;
  if (g0 && typeof g0 === 'object' && Number.isInteger(g0.cols) && Number.isInteger(g0.rows) && Number.isInteger(g0.baseline) &&
    g0.cols >= MINC && g0.cols <= MAXC && g0.rows >= MINR && g0.rows <= MAXR && g0.baseline >= 1 && g0.baseline <= g0.rows)
    pg = Object.freeze({ cols: g0.cols, rows: g0.rows, baseline: g0.baseline });
  return Object.freeze(pg ? { name, asc, desc, space, glyphs, pg } : { name, asc, desc, space, glyphs });
}
function parseProject(text) {
  if (typeof text !== 'string') fail('File could not be read as text');
  if (text.length > FILE_LIMIT) fail('File is larger than 20 MB');
  let o;
  try { o = JSON.parse(text); } catch (e) { fail('Not valid JSON'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail('Project must be a JSON object');
  if (o.format !== APP.schema) fail('Not a Qatra project file');
  if (!Number.isInteger(o.version) || o.version < 1) fail('Unknown project version');
  if (o.version > APP.schemaVersion) fail('Project was saved by a newer version (v' + o.version + ')');
  const p = newProject(true);
  if (o.family != null) { if (typeof o.family !== 'string') fail('Family name must be text'); p.family = cleanName(o.family) || p.family; }
  const g = o.grid || {};
  p.grid.cols = vInt(g.cols, MINC, MAXC, 'Columns');
  p.grid.rows = vInt(g.rows, MINR, MAXR, 'Rows');
  p.grid.baseline = g.baseline == null ? Math.min(p.grid.rows, Math.round(p.grid.rows * 0.75)) : vInt(g.baseline, 1, p.grid.rows, 'Baseline');
  const s = o.shape || {};
  if (s.style != null && !STYLE_BY_ID.has(s.style)) fail('Unknown style: ' + String(s.style).slice(0, 40));
  p.shape.style = s.style || 'pixel';
  for (const k of ['roundness', 'join', 'gap', 'thickness', 'weight', 'dot']) p.shape[k] = s[k] == null ? DEFAULT_SHAPE[k] : vNum(s[k], LIMITS[k], LIMITS[k].label);
  for (const k of ['merge', 'diagonal', 'outline', 'liquid']) { if (s[k] != null && typeof s[k] !== 'boolean') fail('Shape setting ' + k + ' must be true or false'); p.shape[k] = s[k] == null ? DEFAULT_SHAPE[k] : s[k]; }
  if (s.mergeDir != null && !['h', 'v', 'both'].includes(s.mergeDir)) fail('Merge direction must be h, v or both');
  p.shape.mergeDir = s.mergeDir || 'both';
  if (o.proportional != null && typeof o.proportional !== 'boolean') fail('Proportional must be true or false');
  p.proportional = o.proportional == null ? true : o.proportional;
  const pv = o.preview || {};
  if (pv.text != null) { if (typeof pv.text !== 'string') fail('Preview text must be text'); p.preview.text = cleanText(pv.text, MAX_TEXT); }
  for (const k of ['size', 'tracking', 'leading']) if (pv[k] != null) p.preview[k] = vNum(pv[k], LIMITS[k], LIMITS[k].label);
  for (const k of ['ink', 'paper']) if (pv[k] != null) { if (typeof pv[k] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(pv[k])) fail('Colour ' + k + ' must look like #rrggbb'); p.preview[k] = pv[k].toLowerCase(); }
  const syms = o.symbols == null ? [] : o.symbols;
  if (!Array.isArray(syms)) fail('Symbols must be a list');
  if (syms.length > MAX_SYMBOLS) fail('Too many symbols (max ' + MAX_SYMBOLS + ')');
  for (const sy of syms) {
    if (!sy || typeof sy !== 'object') fail('Invalid symbol entry');
    const cp = sy.cp;
    if (!Number.isInteger(cp)) fail('Symbol code point must be an integer');
    const err = validateMapping(cp, p);
    if (err) fail('Symbol U+' + hex(cp) + ': ' + err);
    const name = typeof sy.name === 'string' ? cleanName(sy.name) : '';
    const sym = { id: gidOf(cp), cp, name: name || 'Symbol ' + hex(cp) };
    p.symbols.push(sym); p.symbolByCp.set(cp, sym);
    p.glyphs.set(sym.id, emptyBits());
  }
  const lg = o.ligatures == null ? [] : o.ligatures;
  if (!Array.isArray(lg)) fail('Ligatures must be a list');
  if (lg.length > MAX_LIGATURES) fail('Too many ligatures (max ' + MAX_LIGATURES + ')');
  const ligs = [];
  for (const l of lg) {
    if (!l || typeof l !== 'object' || !Array.isArray(l.seq) || l.seq.length < 2 || l.seq.length > MAX_LIG_LEN) fail('Invalid ligature entry');
    for (const cp of l.seq) if (!Number.isInteger(cp) || cp < 0x21 || cp > 0x10FFFF || isControl(cp) || isSurrogate(cp) || joiningType(cp) === 'T') fail('Ligature has an invalid character');
    if (typeof l.jp !== 'boolean' || typeof l.jn !== 'boolean') fail('Ligature joining must be true or false');
    ligs.push({ seq: l.seq, jp: l.jp, jn: l.jn, name: typeof l.name === 'string' ? cleanName(l.name) : '' });
  }
  addLigatures(p, ligs);
  const gl = o.glyphs || {};
  if (typeof gl !== 'object' || Array.isArray(gl)) fail('Glyphs must be an object');
  const keys = Object.keys(gl);
  if (keys.length > MAX_GLYPHS) fail('Too many glyphs');
  let ignored = 0;
  for (const id of keys) {
    if (!p.glyphs.has(id)) { ignored++; continue; }
    const cells = gl[id];
    if (!Array.isArray(cells) || cells.length > MAXC * MAXR) fail('Glyph ' + id + ' has invalid cells');
    const b = emptyBits();
    for (const cell of cells) {
      if (!Array.isArray(cell) || cell.length !== 2) fail('Glyph ' + id + ': each cell must be [column, row]');
      const c = vInt(cell[0], 0, MAXC - 1, 'Glyph ' + id + ' column'), r = vInt(cell[1], 0, MAXR - 1, 'Glyph ' + id + ' row');
      b[r * MAXC + c] = 1;
    }
    p.glyphs.set(id, b);
  }
  // projects saved before tashkeel existed get the starter marks
  if (o.version < 2 && !keys.some(id => { const d = REG_BY_ID.get(id); return d && d.mark; }) && keys.length)
    for (const d of REGISTRY) if (d.mark) p.glyphs.set(d.id, bitsFromCells(d.starter));
  if (o.nameTag != null && typeof o.nameTag !== 'boolean') fail('nameTag must be true or false');
  p.nameTag = o.nameTag !== false;
  const ef = o.effects || {};
  if (typeof ef !== 'object' || Array.isArray(ef)) fail('Effects must be an object');
  if (ef.fill != null && !EFFECT_FILLS.includes(ef.fill)) fail('Unknown fill effect: ' + String(ef.fill).slice(0, 40));
  if (ef.shadow != null && !EFFECT_SHADOWS.includes(ef.shadow)) fail('Unknown shadow effect: ' + String(ef.shadow).slice(0, 40));
  if (ef.pshape != null && !EFFECT_PSHAPES.includes(ef.pshape)) fail('Unknown pixel shape: ' + String(ef.pshape).slice(0, 40));
  if (ef.tprof != null && !EFFECT_TPROFS.includes(ef.tprof)) fail('Unknown stripe profile: ' + String(ef.tprof).slice(0, 40));
  if (ef.angle != null && (!Number.isInteger(ef.angle) || ef.angle < 0 || ef.angle >= 360 || ef.angle % 45)) fail('Shadow direction must be 0, 45, … or 315');
  p.effects = Object.assign({}, EFFECT_DEFAULTS);
  if (ef.backdrop != null && !EFFECT_BACKDROPS.includes(ef.backdrop)) fail('Unknown backdrop effect: ' + String(ef.backdrop).slice(0, 40));
  for (const k of ['bcut', 'bfit', 'pgrad']) if (ef[k] != null && typeof ef[k] !== 'boolean') fail('Effect setting ' + k + ' must be true or false');
  for (const k of ['fill', 'shadow', 'angle', 'backdrop', 'bcut', 'bfit', 'pshape', 'pgrad', 'tprof']) if (ef[k] != null) p.effects[k] = ef[k];
  for (const k of Object.keys(EFFECT_LIMITS)) if (ef[k] != null) p.effects[k] = vNum(ef[k], LIMITS[k], LIMITS[k].label);
  if (o.vector != null) p.vector = parseVector(o.vector, p);
  return { project: p, ignored };
}
