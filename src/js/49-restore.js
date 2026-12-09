/* ===================== Qatra fonts back into projects =====================
   Fonts exported now carry their project in the QTRA table, so opening one restores it exactly.
   Fonts exported before that table existed are rebuilt from their regular geometry: a cell is
   UPM / rows units (the post table's underline values record it) and the ascent gives the
   baseline, so each glyph is drawn on a canvas and read back cell by cell. The closest style
   and slider values are then found by drawing the cells with candidate settings and comparing. */

async function inflateBytes(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('this browser cannot unpack WOFF fonts');
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
/* Map tag -> bytes for an OTF, TTF or WOFF file; null for anything else (WOFF2 included:
   Qatra never writes it). Throws on a damaged table directory. */
async function sfntTables(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8.length < 12) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const sig = dv.getUint32(0), tables = new Map();
  const tagAt = o => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  const bad = () => { throw new Error('the font file is damaged'); };
  if (sig === 0x774F4646) {
    const n = dv.getUint16(12);
    if (44 + 20 * n > u8.length) bad();
    for (let i = 0; i < n; i++) {
      const o = 44 + 20 * i, tag = tagAt(o), off = dv.getUint32(o + 4), len = dv.getUint32(o + 8), orig = dv.getUint32(o + 12);
      if (off + len > u8.length) bad();
      const data = u8.subarray(off, off + len);
      tables.set(tag, len < orig ? await inflateBytes(data) : data);
    }
    return tables;
  }
  if (sig !== 0x00010000 && sig !== 0x4F54544F && sig !== 0x74727565) return null;
  const n = dv.getUint16(4);
  if (12 + 16 * n > u8.length) bad();
  for (let i = 0; i < n; i++) {
    const o = 12 + 16 * i, off = dv.getUint32(o + 8), len = dv.getUint32(o + 12);
    if (off + len > u8.length) bad();
    tables.set(tagAt(o), u8.subarray(off, off + len));
  }
  return tables;
}
function nameString(t, id) {
  if (!t || t.length < 6) return '';
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const n = dv.getUint16(2), store = dv.getUint16(4);
  let mac = '';
  for (let i = 0; i < n && 6 + 12 * i + 12 <= t.length; i++) {
    const o = 6 + 12 * i, plat = dv.getUint16(o), nid = dv.getUint16(o + 6), len = dv.getUint16(o + 8), off = store + dv.getUint16(o + 10);
    if (nid !== id || off + len > t.length) continue;
    if (plat === 3 || plat === 0) { let s = ''; for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(dv.getUint16(off + k)); return s; }
    if (plat === 1 && !mac) for (let k = 0; k < len; k++) mac += String.fromCharCode(t[off + k]);
  }
  return mac;
}
/* Ligatures of any font, from its GSUB: [{seq:[cp], jp, jn}]. Ligature lookups of the default
   features (liga, rlig, clig) are read; their component glyphs are traced back to characters
   through the cmap and the Arabic form features (isol, init, medi, fina), which also say how the
   ligature joins its neighbours. Lam-alef (built in) and ligatures with marks are left out. */
function fontLigatures(tables) {
  const g = tables && tables.get('GSUB'), cm = tables && tables.get('cmap');
  if (!g || !cm || g.length < 10) return [];
  const dv = new DataView(g.buffer, g.byteOffset, g.byteLength), len = g.length;
  const u16 = o => (o >= 0 && o + 2 <= len ? dv.getUint16(o) : 0), u32 = o => (o >= 0 && o + 4 <= len ? dv.getUint32(o) : 0);
  const featList = u16(6), lookupList = u16(8);
  if (!featList || !lookupList) return [];
  const want = { liga: 'lig', rlig: 'lig', clig: 'lig', isol: 'isol', init: 'init', medi: 'medi', fina: 'fina' };
  const lookups = { lig: new Set(), isol: new Set(), init: new Set(), medi: new Set(), fina: new Set() };
  const fc = u16(featList);
  for (let i = 0; i < fc && i < 2000; i++) {
    const r = featList + 2 + 6 * i, tag = String.fromCharCode(g[r], g[r + 1], g[r + 2], g[r + 3]), kind = want[tag];
    if (!kind) continue;
    const f = featList + u16(r + 4), n = u16(f + 2);
    for (let k = 0; k < n && k < 500; k++) lookups[kind].add(u16(f + 4 + 2 * k));
  }
  const lc = u16(lookupList);
  // subtables of a lookup as [type, offset], extension lookups (type 7) unwrapped
  const subs = idx => {
    if (idx >= lc) return [];
    const L = lookupList + u16(lookupList + 2 + 2 * idx), type = u16(L), n = u16(L + 4), out = [];
    for (let j = 0; j < n && j < 1000; j++) {
      const st = L + u16(L + 6 + 2 * j);
      if (type === 7) out.push([u16(st + 2), st + u32(st + 4)]); else out.push([type, st]);
    }
    return out;
  };
  const coverage = off => {
    const fmt = u16(off), out = [];
    if (fmt === 1) { const n = u16(off + 2); for (let i = 0; i < n && i < 30000; i++) out.push(u16(off + 4 + 2 * i)); }
    else if (fmt === 2) {
      const n = u16(off + 2);
      for (let i = 0; i < n && i < 10000; i++) { const r = off + 4 + 6 * i, a = u16(r), b = u16(r + 2); for (let x = a; x <= b && out.length < 30000; x++) out.push(x); }
    }
    return out;
  };
  // glyph -> character, preferring real letters over presentation forms
  const isPres = cp => (cp >= 0xFB50 && cp <= 0xFDFF) || (cp >= 0xFE70 && cp <= 0xFEFF);
  const rev = new Map();
  for (const [cp, gid] of cmapGlyphs(cm)) { const old = rev.get(gid); if (old == null || (isPres(old) && !isPres(cp)) || (isPres(old) === isPres(cp) && cp < old)) rev.set(gid, cp); }
  // glyph -> {base glyph, form} from the Arabic form features
  const formOf = new Map();
  for (const form of ['isol', 'init', 'medi', 'fina']) for (const idx of lookups[form]) for (const [type, st] of subs(idx)) {
    if (type !== 1) continue;
    const fmt = u16(st), cov = coverage(st + u16(st + 2));
    if (fmt === 1) { const d = u16(st + 4); for (const gid of cov) { const to = (gid + d) & 0xFFFF; if (!formOf.has(to)) formOf.set(to, { gid, form }); } }
    else if (fmt === 2) cov.forEach((gid, i) => { const to = u16(st + 6 + 2 * i); if (to && !formOf.has(to)) formOf.set(to, { gid, form }); });
  }
  const resolve = gid => {
    const f = formOf.get(gid);
    const cp = rev.get(f ? f.gid : gid);
    if (cp == null) return null;
    if (f) return { cp, form: f.form };
    const def = isPres(cp) ? REG_BY_ID.get(gidOf(cp)) : null;
    if (def && def.base && def.form) return { cp: def.base, form: def.form };
    return isPres(cp) ? null : { cp, form: null };
  };
  const out = [], seen = new Set();
  for (const idx of [...lookups.lig].sort((a, b) => a - b)) for (const [type, st] of subs(idx)) {
    if (type !== 4 || u16(st) !== 1) continue;
    const cov = coverage(st + u16(st + 2)), ns = u16(st + 4);
    for (let i = 0; i < ns && i < cov.length; i++) {
      const set = st + u16(st + 6 + 2 * i), nl = u16(set);
      for (let k = 0; k < nl && k < 2000; k++) {
        const lg = set + u16(set + 2 + 2 * k), cc = u16(lg + 2);
        if (cc < 2 || cc > MAX_LIG_LEN) continue;
        const comps = [cov[i]];
        for (let c = 1; c < cc; c++) comps.push(u16(lg + 4 + 2 * (c - 1)));
        const parts = comps.map(resolve);
        if (parts.some(x => !x)) continue;
        const seq = parts.map(x => x.cp);
        if (seq.some(cp => cp < 0x21 || joiningType(cp) === 'T' || isControl(cp))) continue;
        if (seq.length === 2 && seq[0] === 0x0644 && LAM_ALEF_MAP.has(seq[1])) continue;
        const jp = parts[0].form === 'medi' || parts[0].form === 'fina';
        const jn = parts[parts.length - 1].form === 'init' || parts[parts.length - 1].form === 'medi';
        const key = seq.join(',') + (jp ? 'r' : '') + (jn ? 'l' : '');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ seq, jp, jn });
        if (out.length >= 5000) return out; // filtered to the alphabet and MAX_LIGATURES later
      }
    }
  }
  return out;
}
/* [cp, glyph] pairs of a Unicode cmap subtable (format 12 preferred, else 4) */
function cmapGlyphs(t) {
  const out = [];
  if (!t || t.length < 4) return out;
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength), n = dv.getUint16(2);
  let f4 = -1, f12 = -1;
  for (let i = 0; i < n && 4 + 8 * i + 8 <= t.length; i++) {
    const plat = dv.getUint16(4 + 8 * i), enc = dv.getUint16(6 + 8 * i), off = dv.getUint32(8 + 8 * i);
    if (off + 2 > t.length || !(plat === 0 || (plat === 3 && (enc === 1 || enc === 10)))) continue;
    const fmt = dv.getUint16(off);
    if (fmt === 12) f12 = off; else if (fmt === 4) f4 = off;
  }
  if (f12 >= 0) {
    const ng = dv.getUint32(f12 + 12);
    for (let i = 0; i < ng && f12 + 16 + 12 * i + 12 <= t.length; i++) {
      const o = f12 + 16 + 12 * i, a = dv.getUint32(o), b = Math.min(dv.getUint32(o + 4), 0x10FFFF), g = dv.getUint32(o + 8);
      for (let c = a; c <= b && out.length < 70000; c++) if (g + c - a) out.push([c, g + c - a]);
    }
    return out;
  }
  if (f4 >= 0) {
    const sc = dv.getUint16(f4 + 6) / 2, ends = f4 + 14, starts = ends + 2 * sc + 2, deltas = starts + 2 * sc, ros = deltas + 2 * sc;
    for (let i = 0; i < sc && ros + 2 * i + 2 <= t.length; i++) {
      const e = dv.getUint16(ends + 2 * i), s = dv.getUint16(starts + 2 * i), d = dv.getUint16(deltas + 2 * i), ro = dv.getUint16(ros + 2 * i);
      for (let c = s; c <= e && c !== 0xFFFF; c++) {
        let gl;
        if (!ro) gl = (c + d) & 0xFFFF;
        else { const at = ros + 2 * i + ro + 2 * (c - s); gl = at + 2 <= t.length ? dv.getUint16(at) : 0; if (gl) gl = (gl + d) & 0xFFFF; }
        if (gl) out.push([c, gl]);
      }
    }
  }
  return out;
}
function cmapCodes(t) { return new Set(cmapGlyphs(t).map(x => x[0])); }
/* What a font file says about itself; null when it was not made with Qatra. */
function qatraFontInfo(tables) {
  if (!tables) return null;
  const proj = tables.get(QATRA_TAG), name = tables.get('name');
  const note = nameString(name, 0);
  if (!proj && !/Qatra/.test(note)) return null;
  const rd = (tag, need) => { const t = tables.get(tag); return t && t.length >= need ? new DataView(t.buffer, t.byteOffset, t.byteLength) : null; };
  const head = rd('head', 54), hhea = rd('hhea', 36), post = rd('post', 16), hmtx = rd('hmtx', 2);
  return {
    project: proj ? new TextDecoder().decode(proj) : null,
    family: nameString(name, 16) || nameString(name, 1),
    upm: head ? head.getUint16(18) : 1000,
    asc: hhea ? hhea.getInt16(4) : 0, desc: hhea ? hhea.getInt16(6) : 0,
    up: post ? post.getInt16(8) : 0, ut: post ? post.getInt16(10) : 0, fixed: post ? post.getUint32(12) !== 0 : false,
    notdefAdv: hmtx ? hmtx.getUint16(0) : 0,
    cmap: cmapCodes(tables.get('cmap'))
  };
}
/* Grid of a pixel export: post holds -round(P*0.75) and round(P*0.5) with P = UPM / rows; the
   ascent is (baseline + t/2) * P and ascent - descent is (rows + t) * P. Null for outline exports. */
function qatraGrid(info) {
  let best = null;
  for (let rows = MINR; rows <= MAXR; rows++) {
    const P = info.upm / rows;
    const err = Math.abs(Math.round(P * 0.5) - info.ut) + Math.abs(-Math.round(P * 0.75) - info.up);
    if (err > 2) continue;
    const t = (info.asc - info.desc) / P - rows, b = info.asc / P - Math.max(0, t) / 2, baseline = Math.round(b);
    const off = Math.abs(b - baseline);
    if (t < -0.08 || t > 3.1 || off > 0.08 || baseline < 1 || baseline > rows) continue;
    const score = err + off;
    if (!best || score < best.score) best = { rows, baseline, t: Math.max(0, t), P, score };
  }
  return best;
}
/* A project restored from the table inside the font (exact). Throws ProjectError. */
function projectFromFont(info) {
  const res = parseProject(info.project);
  return res.project;
}

/* ---- rebuilding fonts exported before the table existed (browser only: needs a canvas) ---- */
const RB_K = 12; // canvas pixels per cell
function rebuildQatraFont(src, info) {
  const g = qatraGrid(info);
  if (!g) throw new Error('this Qatra font was made from outlines, not pixels. Open it with “Use a font” and “Outlines + effects”');
  const { rows, baseline, t } = g, k = RB_K;
  const p = newProject(true);
  p.grid = { cols: MAXC, rows, baseline };
  p.proportional = !info.fixed;
  const jobs = [];
  for (const def of REGISTRY) if (def.cp !== 0x20 && info.cmap.has(def.cp)) jobs.push({ id: def.id, text: String.fromCodePoint(def.cp) });
  for (const cp of [...info.cmap].sort((a, b) => a - b)) {
    if (p.symbols.length >= MAX_SYMBOLS) break;
    if (cp < 0x21 || validateMapping(cp, p)) continue;
    const sym = { id: gidOf(cp), cp, name: 'Symbol ' + hex(cp) };
    p.symbols.push(sym); p.symbolByCp.set(cp, sym); p.glyphs.set(sym.id, emptyBits());
    jobs.push({ id: sym.id, text: String.fromCodePoint(cp) });
  }
  if (!jobs.length) throw new Error('the font has no letters Qatra knows');
  const W = (MAXC + 8) * k, H = (rows + 8) * k, x0 = 3 * k, y0 = (4 + baseline) * k;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const fontCss = (k * rows) + 'px "' + src.family + '", "QatraBlank"';
  const grab = () => { const d = ctx.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return a; };
  const prep = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#000'; };
  for (const j of jobs) {
    prep(); ctx.font = fontCss; ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(j.text, x0, y0);
    j.alpha = grab();
    j.adv = ctx.measureText(j.text).width / k;
  }
  // mean ink in a square around a point (pixel coords), 0..1
  const cov = (a, cx, cy, half) => {
    const xa = Math.max(0, Math.round(cx - half)), xb = Math.min(W, Math.round(cx + half));
    const ya = Math.max(0, Math.round(cy - half)), yb = Math.min(H, Math.round(cy + half));
    let s = 0, n = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { s += a[y * W + x]; n++; }
    return n ? s / (255 * n) : 0;
  };
  // the inner part of a cell, clear of the outline thickness that spills from neighbours
  const half = (0.5 - Math.min(0.3, 0.1 + t / 2)) * k, core = 0.15 * k;
  const jLo = -2, jHi = MAXC + 4;
  const cellCov = (a, j, r, ph) => cov(a, x0 + (j + ph) * k, (4 + r + 0.5) * k, half);
  // horizontal phase of the cell centres, per kind of glyph: the one where cells read most clearly
  const kindOf = j => info.fixed ? 'm' : (joinOf(j.id).l ? 'j' : 'n');
  const phase = {};
  for (const kind of ['m', 'j', 'n']) {
    const sample = jobs.filter(j => kindOf(j) === kind).slice(0, 40);
    if (!sample.length) continue;
    let bestPh = 0, bestAmb = Infinity;
    for (let ph = 0; ph < 1; ph += 0.05) {
      let amb = 0;
      for (const j of sample) for (let r = 0; r < rows; r++) for (let c = jLo; c < jHi; c++) { const v = cellCov(j.alpha, c, r, ph); amb += v * (1 - v); }
      if (amb < bestAmb - 1e-9) { bestAmb = amb; bestPh = ph; }
    }
    phase[kind] = bestPh;
  }
  // read the cells
  let cols = MINC;
  for (const j of jobs) {
    const ph = phase[kindOf(j)];
    j.cells = [];
    for (let r = 0; r < rows; r++) for (let c = jLo; c < jHi; c++) {
      const v = cellCov(j.alpha, c, r, ph);
      if (v >= 0.3 || (v > 0.05 && cov(j.alpha, x0 + (c + ph) * k, (4 + r + 0.5) * k, core) >= 0.5)) j.cells.push([c, r]);
    }
    if (j.cells.length) { const xs = j.cells.map(q => q[0]); j.lo = Math.min(...xs); j.hi = Math.max(...xs); cols = Math.max(cols, j.hi - j.lo + 1); }
  }
  if (info.fixed) { const ref = jobs.find(j => j.adv > 0); if (ref) cols = Math.round(ref.adv - t); }
  else if (info.notdefAdv / g.P / 0.6 >= 5) cols = Math.max(cols, Math.round(info.notdefAdv / g.P / 0.6));
  cols = clamp(cols, MINC, MAXC);
  p.grid.cols = cols;
  let drawn = 0, clipped = 0;
  for (const j of jobs) {
    const b = emptyBits();
    if (j.cells.length) {
      drawn++;
      // fixed pitch: a cell centre sits at (c + 0.5 + t/2) cells from the origin
      const shift = info.fixed ? Math.round(phase.m - 0.5 - t / 2) : Math.floor((cols - (j.hi - j.lo + 1)) / 2) - j.lo;
      for (const [c0, r] of j.cells) { const c = c0 + shift; if (c >= 0 && c < cols) b[r * MAXC + c] = 1; else clipped++; }
      // fixed pitch: an Arabic joining stub runs from the letter to the edge of the advance and
      // reads as cells; drop the cells of the joining row that lie past the rest of the letter
      const jn = joinOf(j.id), jr = baseline - 1;
      if (info.fixed && (jn.l || jn.r) && jr >= 0 && jr < rows) {
        let lo = Infinity, hi = -Infinity;
        for (let r = 0; r < rows; r++) if (r !== jr) for (let c = 0; c < cols; c++) if (b[r * MAXC + c]) { lo = Math.min(lo, c); hi = Math.max(hi, c); }
        if (hi >= 0) for (let c = 0; c < cols; c++) if ((jn.r && c > hi) || (jn.l && c < lo)) b[jr * MAXC + c] = 0;
      }
    }
    p.glyphs.set(j.id, b);
  }
  // fonts made before tashkeel get the starter marks
  const hasMarks = REGISTRY.some(d => d.mark && isDesigned(p, d.id));
  if (!hasMarks) for (const d of REGISTRY) if (d.mark) p.glyphs.set(d.id, bitsFromCells(d.starter));
  // which look: compare a few large glyphs drawn with candidate settings against the font
  const tests = jobs.filter(j => j.cells.length).sort((a, b) => b.cells.length - a.cells.length);
  const pick = [], seen = new Set();
  for (const j of tests) { const gr = glyphDef(p, j.id).group; if (!seen.has(gr) || pick.length < 3) { pick.push(j); seen.add(gr); } if (pick.length >= 6) break; }
  const yb = 0.5 - baseline;
  const score = shape => {
    p.shape = shape;
    let s = 0;
    for (const j of pick) {
      const o = glyphOutline(p, j.id);
      prep();
      ctx.fill(new Path2D(segsToD(o.contours, o.metrics.L - x0 / k, y0 / k + yb, k)));
      const a = grab(), f = j.alpha;
      let both = 0, either = 0;
      for (let i = 0; i < a.length; i++) { const u = a[i], v = f[i]; if (u || v) { both += u < v ? u : v; either += u > v ? u : v; } }
      s += either ? both / either : 1;
    }
    return s / pick.length;
  };
  const base = Object.assign({}, DEFAULT_SHAPE, { thickness: Math.round(t * 100) });
  let best = null;
  const tryShape = sh => { const v = score(sh); if (!best || v > best.v + 1e-6) best = { sh, v }; };
  const starts = STYLES.map(st => Object.assign({}, base, { style: st.id })).concat([Object.assign({}, base, { style: 'pixel', liquid: false })]);
  // exported names end with the style ("… Dots"): when they do, that settles the style
  let fam = cleanName(info.family || '') || 'Qatra Liquid', named = '';
  for (const sh of starts) { const tag = ' ' + styleTag({ shape: sh }); if (fam.endsWith(tag) && fam.length > tag.length && tag.length > named.length) named = tag; }
  for (const sh of starts) if (!named || ' ' + styleTag({ shape: sh }) === named) tryShape(sh);
  const st = STYLE_BY_ID.get(best.sh.style);
  const nums = st.controls.filter(c => LIMITS[c]);
  const bools = st.controls.filter(c => c === 'merge' || c === 'diagonal').concat(best.sh.style === 'pixel' ? ['liquid'] : []);
  for (let pass = 0; pass < 2; pass++) {
    for (const c of nums) {
      const [lo, hi] = LIMITS[c].slider, step = (hi - lo) / 10;
      const from = best.sh[c];
      const vals = pass === 0 ? Array.from({ length: 11 }, (_, i) => lo + i * step) : [-2, -1, 1, 2].map(d => from + d * step / 4);
      for (const v of vals) if (v >= lo && v <= hi) tryShape(Object.assign({}, best.sh, { [c]: Math.round(v) }));
    }
    for (const c of bools) tryShape(Object.assign({}, best.sh, { [c]: !best.sh[c] }));
  }
  p.shape = best.sh;
  // exported names carry the style: take it off the family
  const tag = named || ' ' + styleTag(p);
  if (fam.endsWith(tag) && fam.length > tag.length) fam = fam.slice(0, -tag.length);
  p.family = fam;
  return { project: p, drawn, clipped, match: best.v, style: styleTag(p).replace(/^Pixel$/, 'Liquid pixel'), marksAdded: !hasMarks };
}
