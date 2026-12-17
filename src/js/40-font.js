/* ===================== OpenType (CFF) and WOFF writer =====================
   Writes: CFF, cmap(4,12), head, hhea, hmtx, maxp(0.5), name, OS/2(v4), post(v3), GSUB.
   GSUB carries Arabic init/medi/fina single substitutions and the lam-alef rlig ligatures. */

class BW {
  constructor() { this.a = []; }
  u8(v) { this.a.push(v & 255); return this; }
  u16(v) { this.a.push((v >> 8) & 255, v & 255); return this; }
  i16(v) { return this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); return this; }
  tag(s) { for (let i = 0; i < 4; i++) this.u8(s.charCodeAt(i)); return this; }
  bytes(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i]); return this; }
  get length() { return this.a.length; }
  out() { return Uint8Array.from(this.a); }
}

/* Every export carries its project (the same JSON as Download JSON) in a private table, so opening
   the font again in Qatra restores the exact drawing and settings. Font software ignores it. */
const QATRA_TAG = 'QTRA';
function projectTable(p) { return new TextEncoder().encode(serializeProject(p)); }

function psName(family) {
  let base = String(family || '').normalize('NFKD').replace(/[^A-Za-z0-9-]/g, '');
  if (!base) base = 'QatraLiquid';
  return base.slice(0, 63 - 8) + '-Regular';
}
function validateFamily(s) {
  const v = cleanName(s);
  if (!v) return { error: 'Family name cannot be empty' };
  if ([...v].length > 63) return { error: 'Family name must be 63 characters or fewer' };
  return { value: v, ps: psName(v) };
}

/* Exports carry the look in their name, so fonts installed from different settings never replace
   each other (operating systems and design apps cache fonts by name). */
const FILL_TAGS = { outline: 'Outline', inline: 'Inline', stripes: 'Stripes', double: 'Double', dots: 'Dots', diagonal: 'Diagonal', tiles: 'Tiles',
  strip: 'Pixel Strips', taper: 'Tapered', topo: 'Contours', dither: 'Dither', echo: 'Echoes', glitch: 'Glitch', wavy: 'Wavy', dashed: 'Dashed' };
const SHADOW_TAGS = { drop: 'Shadow', extrude: '3D', halo: 'Halo', hatch: 'Hatched', fade: 'Speed Lines' };
const BACKDROP_TAGS = { lines: 'Lines', dots: 'Dotted Back', tag: 'Tag' };
function styleTag(p) {
  if (p.vector) {
    const e = p.effects, t = [];
    if (e.round > 0) t.push('Round');
    if (e.fill !== 'solid') t.push(FILL_TAGS[e.fill]);
    if (e.shadow !== 'none' && e.length > 0) t.push(SHADOW_TAGS[e.shadow]);
    if (e.backdrop !== 'none') t.push(BACKDROP_TAGS[e.backdrop]);
    return t.length ? t.join(' ') : 'Plain';
  }
  const s = p.shape, st = STYLE_BY_ID.get(styleOf(s));
  let t = (st.title || st.name).replace(/^Liquid pixel$/, 'Pixel');
  if (styleOf(s) === 'pixel' && s.liquid === false) t = 'Separate Pixel';
  if (styleOf(s) === 'pixel' && s.outline) t += ' Outline';
  return t;
}
function exportFamily(p) {
  const fam = validateFamily(p.family);
  if (fam.error || p.nameTag === false) return fam;
  const v = (fam.value + ' ' + styleTag(p)).slice(0, 63).trim();
  return { value: v, ps: psName(v) };
}

/* ---- CFF ---- */
function cffIndex(items) {
  const w = new BW();
  if (!items.length) return w.u16(0).out();
  let total = 1; for (const it of items) total += it.length;
  const off = total < 0x100 ? 1 : total < 0x10000 ? 2 : total < 0x1000000 ? 3 : 4;
  w.u16(items.length).u8(off);
  let o = 1;
  const put = v => { for (let k = off - 1; k >= 0; k--) w.u8((v >>> (8 * k)) & 255); };
  put(o);
  for (const it of items) { o += it.length; put(o); }
  for (const it of items) w.bytes(it);
  return w.out();
}
function dictInt(v) {
  v = Math.round(v);
  if (v >= -107 && v <= 107) return [v + 139];
  if (v >= 108 && v <= 1131) { v -= 108; return [(v >> 8) + 247, v & 255]; }
  if (v >= -1131 && v <= -108) { v = -v - 108; return [(v >> 8) + 251, v & 255]; }
  if (v >= -32768 && v <= 32767) return [28, (v >> 8) & 255, v & 255];
  return dictInt5(v);
}
function dictInt5(v) { return [29, (v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
function csInt(v, out) {
  v = Math.round(v);
  if (v >= -107 && v <= 107) out.push(v + 139);
  else if (v >= 108 && v <= 1131) { v -= 108; out.push((v >> 8) + 247, v & 255); }
  else if (v >= -1131 && v <= -108) { v = -v - 108; out.push((v >> 8) + 251, v & 255); }
  else if (v >= -32768 && v <= 32767) out.push(28, (v >> 8) & 255, v & 255);
  else throw new Error('Coordinate out of range for CFF: ' + v);
}
/* contours in font units -> Type 2 charstring */
function charString(width, contours) {
  const o = [];
  csInt(width, o);
  let cx = 0, cy = 0;
  for (const segs of contours) {
    if (!segs.length) continue;
    const sx = segs[0][1], sy = segs[0][2];
    csInt(sx - cx, o); csInt(sy - cy, o); o.push(21);
    cx = sx; cy = sy;
    const body = segs.slice(1).filter(s => s[0] !== 'Z');
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if (s[0] === 'L') {
        if (s[1] === cx && s[2] === cy) continue;
        if (i === body.length - 1 && s[1] === sx && s[2] === sy) continue; // implicit closepath
        csInt(s[1] - cx, o); csInt(s[2] - cy, o); o.push(5);
        cx = s[1]; cy = s[2];
      } else if (s[0] === 'C') {
        if (s[1] === cx && s[2] === cy && s[3] === cx && s[4] === cy && s[5] === cx && s[6] === cy) continue;
        csInt(s[1] - cx, o); csInt(s[2] - cy, o); csInt(s[3] - s[1], o); csInt(s[4] - s[2], o); csInt(s[5] - s[3], o); csInt(s[6] - s[4], o); o.push(8);
        cx = s[5]; cy = s[6];
      }
    }
  }
  o.push(14);
  return Uint8Array.from(o);
}
function latin1(s) { return Uint8Array.from([...s].map(c => { const k = c.charCodeAt(0); return k < 32 || k > 126 ? 63 : k; })); }
function buildCFF(ps, family, glyphs, bbox) {
  const strings = [];
  const sid = s => { strings.push(s); return 390 + strings.length; };
  const asciiFamily = family.normalize('NFKD').replace(/[^\x20-\x7E]/g, '') || ps.replace(/-Regular$/, '');
  const sVersion = sid('1.000'), sNotice = sid('Made with Qatra'), sFull = sid(asciiFamily + ' Regular'), sFam = sid(asciiFamily), sWeight = sid('Regular');
  const glyphSids = glyphs.slice(1).map(g => sid(g.name));
  const charset = new BW().u8(0); glyphSids.forEach(s => charset.u16(s));
  const charsetBytes = charset.out();
  const csIndex = cffIndex(glyphs.map(g => g.cs));
  const priv = Uint8Array.from([].concat(dictInt(0), [20], dictInt(0), [21]));
  const top = (cs, cso, po) => Uint8Array.from([].concat(
    dictInt(sVersion), [0], dictInt(sNotice), [1], dictInt(sFull), [2], dictInt(sFam), [3], dictInt(sWeight), [4],
    dictInt(bbox[0]), dictInt(bbox[1]), dictInt(bbox[2]), dictInt(bbox[3]), [5],
    dictInt5(cs), [15], dictInt5(cso), [17], dictInt(priv.length), dictInt5(po), [18]));
  const header = Uint8Array.from([1, 0, 4, 4]);
  const nameIdx = cffIndex([latin1(ps)]);
  const strIdx = cffIndex(strings.map(latin1));
  const gsubrs = cffIndex([]);
  const topLen = cffIndex([top(0, 0, 0)]).length;
  const base = header.length + nameIdx.length + topLen + strIdx.length + gsubrs.length;
  const oCharset = base, oCS = oCharset + charsetBytes.length, oPriv = oCS + csIndex.length;
  const topIdx = cffIndex([top(oCharset, oCS, oPriv)]);
  if (topIdx.length !== topLen) throw new Error('CFF top dict size changed');
  const w = new BW();
  [header, nameIdx, topIdx, strIdx, gsubrs, charsetBytes, csIndex, priv].forEach(b => w.bytes(b));
  return w.out();
}

/* ---- cmap ---- */
function buildCmap(map) {
  const entries = [...map.entries()].sort((a, b) => a[0] - b[0]);
  const bmp = entries.filter(e => e[0] <= 0xFFFF);
  // format 4: merge runs of consecutive codes with consecutive glyph ids
  const segs = [];
  for (const [c, g] of bmp) {
    const last = segs[segs.length - 1];
    if (last && c === last.end + 1 && g === last.g + (c - last.start)) last.end = c;
    else segs.push({ start: c, end: c, g });
  }
  segs.push({ start: 0xFFFF, end: 0xFFFF, g: 0, last: true });
  const n = segs.length, sr = 2 * (1 << Math.floor(Math.log2(n))), es = Math.floor(Math.log2(n));
  const f4 = new BW();
  f4.u16(4).u16(16 + 8 * n).u16(0).u16(2 * n).u16(sr).u16(es).u16(2 * n - sr);
  segs.forEach(s => f4.u16(s.end)); f4.u16(0);
  segs.forEach(s => f4.u16(s.start));
  segs.forEach(s => f4.u16(s.last ? 1 : (s.g - s.start + 65536) % 65536));
  segs.forEach(() => f4.u16(0));
  const groups = [];
  for (const [c, g] of entries) {
    const last = groups[groups.length - 1];
    if (last && c === last.end + 1 && g === last.g + (c - last.start)) last.end = c;
    else groups.push({ start: c, end: c, g });
  }
  const f12 = new BW();
  f12.u16(12).u16(0).u32(16 + 12 * groups.length).u32(0).u32(groups.length);
  groups.forEach(gr => f12.u32(gr.start).u32(gr.end).u32(gr.g));
  const b4 = f4.out(), b12 = f12.out();
  const w = new BW();
  const hdr = 4 + 8 * 4, o4 = hdr, o12 = hdr + b4.length;
  w.u16(0).u16(4);
  w.u16(0).u16(3).u32(o4);
  w.u16(0).u16(4).u32(o12);
  w.u16(3).u16(1).u32(o4);
  w.u16(3).u16(10).u32(o12);
  w.bytes(b4).bytes(b12);
  return w.out();
}

/* ---- GSUB ---- */
function coverage(gids) { const w = new BW().u16(1).u16(gids.length); gids.forEach(g => w.u16(g)); return w.out(); }
function singleSubst(pairs) {
  pairs.sort((a, b) => a[0] - b[0]);
  const w = new BW(), cov = coverage(pairs.map(p => p[0]));
  const head = 6 + 2 * pairs.length;
  w.u16(2).u16(head).u16(pairs.length); pairs.forEach(p => w.u16(p[1])); w.bytes(cov);
  return w.out();
}
function ligSubst(ligs) { // ligs: [[first, [rest...], lig]]
  const byFirst = new Map();
  const seen = new Set();
  for (const l of ligs) {
    const key = l[0] + ':' + l[1].join(',');
    if (seen.has(key)) continue; // the first wins
    seen.add(key);
    if (!byFirst.has(l[0])) byFirst.set(l[0], []);
    byFirst.get(l[0]).push(l);
  }
  for (const list of byFirst.values()) list.sort((a, b) => b[1].length - a[1].length); // longest first
  const firsts = [...byFirst.keys()].sort((a, b) => a - b);
  const sets = firsts.map(f => {
    const list = byFirst.get(f), w = new BW();
    w.u16(list.length);
    let off = 2 + 2 * list.length;
    const bodies = list.map(l => { const b = new BW().u16(l[2]).u16(l[1].length + 1); l[1].forEach(c => b.u16(c)); return b.out(); });
    bodies.forEach(b => { w.u16(off); off += b.length; });
    bodies.forEach(b => w.bytes(b));
    return w.out();
  });
  const cov = coverage(firsts);
  const w = new BW();
  const head = 6 + 2 * sets.length;
  let off = head;
  const setOffs = sets.map(s => { const o = off; off += s.length; return o; });
  w.u16(1).u16(off).u16(sets.length); setOffs.forEach(o => w.u16(o));
  sets.forEach(s => w.bytes(s)); w.bytes(cov);
  return w.out();
}
/* ---- GDEF and GPOS for Arabic marks ---- */
function classDef2(classes) { // classes[gid] -> class (0 skipped)
  const ranges = [];
  for (let g = 0; g < classes.length; g++) {
    const c = classes[g];
    if (!c) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === g - 1 && last[2] === c) last[1] = g; else ranges.push([g, g, c]);
  }
  const w = new BW().u16(2).u16(ranges.length);
  ranges.forEach(r => w.u16(r[0]).u16(r[1]).u16(r[2]));
  return w.out();
}
function buildGDEF(classes) { return new BW().u16(1).u16(0).u16(12).u16(0).u16(0).u16(0).bytes(classDef2(classes)).out(); }
function anchorBytes(a) { return new BW().u16(1).i16(a[0]).i16(a[1]).out(); }
/* MarkBasePos and MarkMarkPos share one layout: marks [{gid, cls, a}], bases [{gid, a: [anchor|null per class]}] */
function markAttach(marks, bases, nc) {
  marks = marks.slice().sort((x, y) => x.gid - y.gid); bases = bases.slice().sort((x, y) => x.gid - y.gid);
  const ma = new BW().u16(marks.length);
  let off = 2 + 4 * marks.length;
  marks.forEach(m => { ma.u16(m.cls).u16(off); off += 6; });
  marks.forEach(m => ma.bytes(anchorBytes(m.a)));
  const ba = new BW().u16(bases.length), anchors = [];
  off = 2 + 2 * nc * bases.length;
  for (const b of bases) for (let c = 0; c < nc; c++) {
    if (!b.a[c]) { ba.u16(0); continue; }
    ba.u16(off); off += 6; anchors.push(b.a[c]);
  }
  anchors.forEach(a => ba.bytes(anchorBytes(a)));
  const mc = coverage(marks.map(m => m.gid)), bc = coverage(bases.map(b => b.gid)), MA = ma.out(), BA = ba.out();
  const w = new BW().u16(1).u16(12).u16(12 + mc.length).u16(nc).u16(12 + mc.length + bc.length).u16(12 + mc.length + bc.length + MA.length);
  return w.bytes(mc).bytes(bc).bytes(MA).bytes(BA).out();
}
/* Mark tables from the outlines being exported (font units: X = x·P, Y = (y − yb)·P).
   Returns {gdef, gpos, top, bottom} where top/bottom are the highest and lowest stacked mark ink. */
function markTables(p, plan, P, yb) {
  const n = plan.entries.length + 1, classes = new Array(n).fill(0);
  const X = v => Math.round(v * P), Y = v => Math.round((v - yb) * P);
  const marks = [], bases = [], mark2 = [], hs = { above: [], below: [] };
  let hi = -Infinity, lo = Infinity;
  const SIDES = ['above', 'below'];
  for (const e of plan.entries) {
    const gid = plan.gidById.get(e.id);
    classes[gid] = e.def.mark ? 3 : 1;
    if (e.def.mark) {
      const m = markAnchor(p, e.id); if (!m) continue;
      const b = inkBox(p, e.id), cls = SIDES.indexOf(e.def.mark), q = attachAnchor(p, e.id, e.def.mark);
      marks.push({ gid, cls, a: [X(m.x), Y(m.y)] });
      mark2.push({ gid, a: SIDES.map((s, i) => i === cls ? [X(q.x), Y(q.y)] : null) });
      hs[e.def.mark].push(b.top - b.bottom);
    } else {
      const up = attachAnchor(p, e.id, 'above'), dn = attachAnchor(p, e.id, 'below');
      if (!up) continue;
      bases.push({ gid, a: [[X(up.x), Y(up.y)], [X(dn.x), Y(dn.y)]] });
      hi = Math.max(hi, up.y); lo = Math.min(lo, dn.y);
    }
  }
  const gdef = buildGDEF(classes);
  if (!marks.length || !bases.length) return { gdef, gpos: null, top: -Infinity, bottom: Infinity };
  const stack = a => { const s = a.sort((x, y) => y - x); return (s[0] || 0) + (s.length > 1 ? MARK_GAP + s[1] : 0); };
  const gpos = buildGSUB([
    { tag: 'mark', type: 4, flag: 0, sub: markAttach(marks, bases, 2) },
    { tag: 'mkmk', type: 6, flag: 0, sub: markAttach(marks, mark2, 2) }
  ]);
  return { gdef, gpos, top: Y(hi + stack(hs.above)), bottom: Y(lo - stack(hs.below)) };
}

/* GSUB, and GPOS with the same script/feature/lookup layout */
function buildGSUB(features) { // features: [{tag, type, sub, flag?}] already sorted by tag
  if (!features.length) return null;
  const nf = features.length;
  const langSys = new BW().u16(0).u16(0xFFFF).u16(nf); features.forEach((f, i) => langSys.u16(i));
  const ls = langSys.out();
  const script = new BW().u16(4).u16(0).bytes(ls).out();
  const scripts = ['DFLT', 'arab'];
  const sl = new BW().u16(scripts.length);
  let off = 2 + 6 * scripts.length;
  scripts.forEach(t => { sl.tag(t).u16(off); off += script.length; });
  scripts.forEach(() => sl.bytes(script));
  const fl = new BW().u16(nf);
  off = 2 + 6 * nf;
  features.forEach(f => { fl.tag(f.tag).u16(off); off += 6; });
  features.forEach((f, i) => fl.u16(0).u16(1).u16(i));
  const lookups = features.map(f => { const w = new BW().u16(f.type).u16(f.flag == null ? 8 : f.flag).u16(1).u16(8); return w.bytes(f.sub).out(); });
  const ll = new BW().u16(nf);
  off = 2 + 2 * nf;
  lookups.forEach(l => { ll.u16(off); off += l.length; });
  lookups.forEach(l => ll.bytes(l));
  const S = sl.out(), F = fl.out(), L = ll.out();
  const w = new BW().u16(1).u16(0).u16(10).u16(10 + S.length).u16(10 + S.length + F.length);
  return w.bytes(S).bytes(F).bytes(L).out();
}

/* ---- name ---- */
function buildName(records) {
  const w = new BW(), store = new BW();
  w.u16(0).u16(records.length).u16(6 + 12 * records.length);
  for (const [id, str] of records) {
    const bytes = new BW();
    for (const ch of str) {
      const cp = ch.codePointAt(0);
      if (cp > 0xFFFF) { const v = cp - 0x10000; bytes.u16(0xD800 + (v >> 10)).u16(0xDC00 + (v & 0x3FF)); }
      else bytes.u16(cp);
    }
    const b = bytes.out();
    w.u16(3).u16(1).u16(0x409).u16(id).u16(b.length).u16(store.length);
    store.bytes(b);
  }
  return w.bytes(store.out()).out();
}

function checksum(b) {
  let s = 0;
  for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | ((b[i + 1] || 0) << 16) | ((b[i + 2] || 0) << 8) | (b[i + 3] || 0)) >>> 0)) >>> 0;
  return s;
}
function glyphName(def, used) {
  let n;
  if (def.lig) n = 'uni' + def.seq.map(hex).join('') + (def.jp && def.jn ? '.medi' : def.jp ? '.fina' : def.jn ? '.init' : '');
  else if (def.cp === 0x20) n = 'space';
  else if (def.ligAlef) n = 'uni0644' + hex(def.ligAlef) + (def.form === 'fina' ? '.fina' : '');
  else if (def.base && def.form) n = 'uni' + hex(def.base) + (def.form === 'isol' ? '' : '.' + def.form);
  else n = def.cp <= 0xFFFF ? 'uni' + hex(def.cp) : 'u' + hex(def.cp);
  let k = n, i = 1;
  while (used.has(k)) k = n + '.' + (i++);
  used.add(k);
  return k;
}

/* Shared plan for every font flavour: glyph order and names, cmap and GSUB features. */
function fontPlan(p) {
  const fam = exportFamily(p);
  if (fam.error) throw new Error(fam.error);
  const used = new Set(['.notdef']);
  const spaceDef = REG_BY_ID.get(gidOf(0x20));
  const order = [spaceDef.id].concat(allGlyphIds(p).filter(id => id !== spaceDef.id && isDesigned(p, id)));
  const entries = [], gidById = new Map();
  for (const id of order) {
    const def = glyphDef(p, id);
    gidById.set(id, entries.length + 1);
    entries.push({ id, def, name: glyphName(def, used) });
  }
  const cmap = new Map();
  for (const [id, gid] of gidById) {
    const def = entries[gid - 1].def;
    if (def.lig) continue;
    cmap.set(def.cp, gid);
    if (def.base && def.form === 'isol' && !def.ligAlef) cmap.set(def.base, gid);
  }
  cmap.set(0xA0, gidById.get(spaceDef.id));
  const feats = [];
  const pos = { fina: [], init: [], medi: [] };
  for (const [base, info] of ARABIC_BASE) {
    if (info.type !== 'D' && info.type !== 'R') continue;
    const iso = gidById.get(info.forms.isol);
    if (iso == null) continue;
    for (const f of ['fina', 'init', 'medi']) {
      const g = info.forms[f] && gidById.get(info.forms[f]);
      if (g != null) pos[f].push([iso, g]);
    }
  }
  const ligs = [];
  const lamInit = gidById.get(gidOf(0xFEDF)), lamMedi = gidById.get(gidOf(0xFEE0));
  for (const [alef, lig] of LAM_ALEF_MAP) {
    const af = ARABIC_BASE.get(alef).forms.fina, ag = af && gidById.get(af);
    if (ag == null) continue;
    const li = gidById.get(lig.isol), lf = gidById.get(lig.fina);
    if (lamInit != null && li != null) ligs.push([lamInit, [ag], li]);
    if (lamMedi != null && lf != null) ligs.push([lamMedi, [ag], lf]);
  }
  // drawn ligatures: their characters in the forms they take inside the ligature
  const formGid = (cp, jp, jn) => {
    const ar = ARABIC_BASE.get(cp);
    if (!ar) return gidById.get(directGlyphId(cp, p));
    const form = ar.type === 'C' ? 'isol' : jp && jn ? 'medi' : jn ? 'init' : jp ? 'fina' : 'isol';
    return gidById.get(ar.forms[form]) ?? (form !== 'isol' ? undefined : gidById.get(ar.forms.isol));
  };
  for (const l of (p.ligatures || [])) {
    const lg = gidById.get(l.id);
    if (lg == null) continue;
    const comps = ligParts(l.seq, l.jp, l.jn).map(q => formGid(q.cp, q.jp, q.jn));
    if (comps.some(g => g == null)) continue;
    ligs.push([comps[0], comps.slice(1), lg]);
  }
  for (const f of ['fina', 'init', 'medi']) if (pos[f].length) feats.push({ tag: f, type: 1, sub: singleSubst(pos[f]) });
  if (ligs.length) feats.push({ tag: 'rlig', type: 4, sub: ligSubst(ligs) });
  return { family: fam.value, ps: fam.ps, uid: Date.now().toString(36), entries, gidById, cmap, feats, nLigs: ligs.length };
}
/* .notdef: a hollow box (outer counter-clockwise, PostScript convention) */
function notdefBox(p, P) {
  const nw = Math.round(Math.max(3, p.grid.cols * 0.6) * P), nh = Math.round(p.grid.baseline * P * 0.7), m = Math.round(P * 0.5), sw = Math.max(20, Math.round(P * 0.35));
  const box = (x0, y0, x1, y1, ccw) => ccw ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
  return { adv: nw, polys: [box(m, 0, nw - m, nh, true), box(m + sw, sw, nw - m - sw, nh - sw, false)] };
}
function buildOS2(o) {
  const cps = [...o.cmap.keys()];
  const has = (a, b) => cps.some(c => c >= a && c <= b);
  let r1 = 0, r2 = 0, r3 = 0;
  if (has(0x20, 0x7E)) r1 |= 1;
  if (has(0xA0, 0xFF)) r1 |= 2;
  if (has(0x0600, 0x06FF)) r1 |= 1 << 13;
  if (has(0x10000, 0x10FFFF)) r2 |= 1 << 25;
  if (has(0xE000, 0xF8FF)) r2 |= 1 << 28;
  if (has(0xFB50, 0xFDFF)) r2 |= 1 << 31;
  if (has(0xFE70, 0xFEFF)) r3 |= 1 << 3;
  const bmp = cps.filter(c => c <= 0xFFFF);
  const P = o.P;
  return new BW().u16(4).i16(o.avgAdv).u16(400).u16(5).u16(0)
    .i16(Math.round(UPM * 0.65)).i16(Math.round(UPM * 0.6)).i16(0).i16(Math.round(UPM * 0.075))
    .i16(Math.round(UPM * 0.65)).i16(Math.round(UPM * 0.6)).i16(0).i16(Math.round(UPM * 0.35))
    .i16(Math.round(P * 0.5)).i16(Math.round(o.xH / 2))
    .i16(0).bytes([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    .u32(r1 >>> 0).u32(r2 >>> 0).u32(r3 >>> 0).u32(0).tag('UKWN')
    .u16(0x40 | 0x80).u16(Math.min(...bmp)).u16(Math.max(...bmp))
    .i16(o.asc).i16(o.desc).i16(0).u16(o.winAsc).u16(o.winDesc)
    .u32((has(0x20, 0x7E) ? 1 : 0) | (has(0x0600, 0x06FF) ? 1 << 6 : 0)).u32(0)
    .i16(o.xH).i16(o.capH).u16(0).u16(0x20).u16(o.nLigs ? 2 : 1).out();
}
function buildHead(bbox, locFormat) {
  const now = Math.floor(Date.now() / 1000) + 2082844800;
  return new BW().u32(0x00010000).u32(0x00010000).u32(0).u32(0x5F0F3CF5).u16(0x000B).u16(UPM)
    .u32(Math.floor(now / 4294967296)).u32(now >>> 0).u32(Math.floor(now / 4294967296)).u32(now >>> 0)
    .i16(bbox[0]).i16(bbox[1]).i16(bbox[2]).i16(bbox[3]).u16(0).u16(8).i16(2).i16(locFormat).i16(0).out();
}

/* Build an OTF from the project. Returns {bytes, info}. */
function buildOTF(p) {
  const plan = fontPlan(p);
  const { family, ps, cmap, feats } = plan;
  const rows = p.grid.rows, P = UPM / rows, yb = 0.5 - p.grid.baseline, t = thicknessCells(p);
  const toFont = (contours, L) => contours.map(segs => segs.map(s => {
    if (s[0] === 'Z') return s;
    const o = [s[0]];
    for (let k = 1; k < s.length; k += 2) { o.push(Math.round((s[k] - L) * P)); o.push(Math.round((s[k + 1] - yb) * P)); }
    return o;
  }));
  const glyphs = [];
  const nd = notdefBox(p, P);
  glyphs.push({ name: '.notdef', adv: nd.adv, contours: nd.polys.map(q => q.map((pt, i) => [i ? 'L' : 'M', pt[0], pt[1]]).concat([['Z']])), cps: [] });
  for (const e of plan.entries) {
    const o = glyphOutline(p, e.id);
    glyphs.push({ id: e.id, def: e.def, name: e.name, adv: e.def.mark ? 0 : Math.round(o.metrics.adv * P), contours: toFont(o.contours, o.metrics.L) });
  }
  const gidById = plan.gidById;
  // charstrings + bounds
  let xMin = 0, yMin = 0, xMax = 0, yMax = 0, any = false;
  let minLsb = Infinity, minRsb = Infinity, maxExt = 0, advMax = 0, advSum = 0, advN = 0;
  const hm = new BW();
  for (const g of glyphs) {
    g.cs = charString(g.adv, g.contours);
    const bb = segsBBox(g.contours);
    let lsb = 0;
    if (bb) {
      const b = [Math.floor(bb.x0), Math.floor(bb.y0), Math.ceil(bb.x1), Math.ceil(bb.y1)];
      if (!any) { xMin = b[0]; yMin = b[1]; xMax = b[2]; yMax = b[3]; any = true; }
      else { xMin = Math.min(xMin, b[0]); yMin = Math.min(yMin, b[1]); xMax = Math.max(xMax, b[2]); yMax = Math.max(yMax, b[3]); }
      lsb = b[0];
      minLsb = Math.min(minLsb, b[0]); minRsb = Math.min(minRsb, g.adv - b[2]); maxExt = Math.max(maxExt, b[2]);
    }
    advMax = Math.max(advMax, g.adv);
    if (g.adv > 0) { advSum += g.adv; advN++; }
    hm.u16(g.adv).i16(lsb);
  }
  if (minLsb === Infinity) { minLsb = 0; minRsb = 0; }
  const asc = p.vector ? Math.round(p.vector.asc) : Math.round((p.grid.baseline + t / 2) * P);
  const desc = p.vector ? -Math.round(p.vector.desc) : -Math.round((rows - p.grid.baseline + t / 2) * P);
  const mt = markTables(p, plan, P, yb);
  const winAsc = Math.max(asc, yMax, mt.top), winDesc = Math.max(-desc, -yMin, -mt.bottom);
  const capH = (() => { const g = gidById.get(gidOf(0x48)); const bb = g != null && segsBBox(glyphs[g].contours); return bb ? Math.round(bb.y1) : Math.round((p.grid.baseline - 2) * P); })();
  const xH = (() => { const g = gidById.get(gidOf(0x78)); const bb = g != null && segsBBox(glyphs[g].contours); return bb ? Math.round(bb.y1) : Math.round(capH * 0.7); })();
  const head = buildHead([xMin, yMin, xMax, yMax], 0);
  const hhea = new BW().u32(0x00010000).i16(asc).i16(desc).i16(0).u16(advMax).i16(minLsb).i16(minRsb).i16(maxExt)
    .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(glyphs.length).out();
  const maxp = new BW().u32(0x00005000).u16(glyphs.length).out();
  const os2 = buildOS2({ cmap, P, avgAdv: Math.round(advN ? advSum / advN : 0), asc, desc, winAsc, winDesc, xH, capH, nLigs: plan.nLigs });
  const post = new BW().u32(0x00030000).u32(0).i16(-Math.round(P * 0.75)).i16(Math.round(P * 0.5))
    .u32(p.proportional ? 0 : 1).u32(0).u32(0).u32(0).u32(0).out();
  const name = buildName([
    [0, 'Glyph outlines designed by the font author with Qatra.'],
    [1, family], [2, 'Regular'], [3, '1.000;UKWN;' + ps + ';' + plan.uid], [4, family + ' Regular'],
    [5, 'Version 1.000'], [6, ps]
  ]);
  const cff = buildCFF(ps, family, glyphs, [xMin, yMin, xMax, yMax]);
  const gsub = buildGSUB(feats);
  const tables = { 'CFF ': cff, 'OS/2': os2, cmap: buildCmap(cmap), head, hhea, hmtx: hm.out(), maxp, name, post };
  if (gsub) tables.GSUB = gsub;
  tables.GDEF = mt.gdef;
  if (mt.gpos) tables.GPOS = mt.gpos;
  tables[QATRA_TAG] = projectTable(p);
  const bytes = assembleSfnt(tables, 0x4F54544F);
  return { bytes, info: { family, ps, glyphs: glyphs.length, mapped: cmap.size, features: feats.map(f => f.tag).concat(mt.gpos ? ['mark', 'mkmk'] : []), unitsPerCell: P } };
}

function assembleSfnt(tables, flavor) {
  const tags = Object.keys(tables).sort();
  const n = tags.length, es = Math.floor(Math.log2(n)), sr = (1 << es) * 16;
  const w = new BW().u32(flavor).u16(n).u16(sr).u16(es).u16(n * 16 - sr);
  let off = 12 + 16 * n;
  const offs = {};
  for (const t of tags) { offs[t] = off; off += (tables[t].length + 3) & ~3; }
  for (const t of tags) w.tag(t).u32(checksum(tables[t])).u32(offs[t]).u32(tables[t].length);
  for (const t of tags) { w.bytes(tables[t]); while (w.length % 4) w.u8(0); }
  const out = w.out();
  if (tables.head) {
    const adj = (0xB1B0AFBA - checksum(out)) >>> 0;
    const ho = offs.head + 8;
    out[ho] = adj >>> 24; out[ho + 1] = (adj >>> 16) & 255; out[ho + 2] = (adj >>> 8) & 255; out[ho + 3] = adj & 255;
  }
  return out;
}

async function deflate(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const cs = new CompressionStream('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(cs);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) { return null; }
}
async function buildWOFF(otf) {
  const dv = new DataView(otf.buffer, otf.byteOffset, otf.byteLength);
  const flavor = dv.getUint32(0), n = dv.getUint16(4);
  const recs = [];
  for (let i = 0; i < n; i++) {
    const o = 12 + 16 * i;
    const tag = String.fromCharCode(otf[o], otf[o + 1], otf[o + 2], otf[o + 3]);
    const sum = dv.getUint32(o + 4), off = dv.getUint32(o + 8), len = dv.getUint32(o + 12);
    const data = otf.subarray(off, off + len);
    const z = await deflate(data);
    recs.push({ tag, sum, orig: data, data: z && z.length < len ? z : data });
  }
  let off = 44 + 20 * n, sfntSize = 12 + 16 * n;
  for (const r of recs) { r.off = off; off += (r.data.length + 3) & ~3; sfntSize += (r.orig.length + 3) & ~3; }
  const w = new BW().tag('wOFF').u32(flavor).u32(off).u16(n).u16(0).u32(sfntSize).u16(1).u16(0)
    .u32(0).u32(0).u32(0).u32(0).u32(0);
  for (const r of recs) w.tag(r.tag).u32(r.off).u32(r.data.length).u32(r.orig.length).u32(r.sum);
  for (const r of recs) { w.bytes(r.data); while (w.length % 4) w.u8(0); }
  return w.out();
}
