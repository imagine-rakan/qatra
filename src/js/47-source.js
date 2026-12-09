/* ===================== Source fonts and effects =====================
   An uploaded font (TTF, OTF, WOFF or WOFF2, whatever the browser can read) is loaded with the
   FontFace API from an ArrayBuffer: nothing is fetched. Each glyph is drawn on a canvas with the
   browser's own shaper, so Arabic initial/medial/final forms and lam-alef come from the font's
   own GSUB (requested with ZERO WIDTH JOINER context).
   A blank "last resort" font built here sits after the uploaded font in the font stack, so a
   character the uploaded font lacks draws nothing instead of falling back to a system font.
   Effects turn the drawn glyphs into project glyph data; 'pixel' is the only effect for now. */

const SOURCE_LIMIT = 30 * 1024 * 1024;
const ZWJ = '‍';
const SRC_K = 12; // canvas pixels per grid cell when sampling
const SOURCE_DEFAULTS = { rows: 20, size: 100, weight: 45, shift: 0, widen: true, groups: { latin: true, arabic: true, other: true, symbols: true, ligs: true } };
const SOURCE_LIMITS = { size: [40, 250], weight: [5, 95], shift: [-6, 6] };

/* A font with one empty glyph mapped (cmap 3/10 format 13) to every code point. */
function buildBlankFont() {
  const glyphs = [{ name: '.notdef', cs: Uint8Array.from([139, 14]) }, { name: 'blank', cs: Uint8Array.from([139, 14]) }];
  const cff = buildCFF('QatraBlank-Regular', 'QatraBlank', glyphs, [0, 0, 0, 0]);
  const f13 = new BW().u16(13).u16(0).u32(28).u32(0).u32(1).u32(0).u32(0x10FFFF).u32(1).out();
  const cmap = new BW().u16(0).u16(1).u16(3).u16(10).u32(12).bytes(f13).out();
  const head = buildHead([0, 0, 0, 0], 0);
  const hhea = new BW().u32(0x00010000).i16(800).i16(-200).i16(0).u16(0).i16(0).i16(0).i16(0)
    .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(2).out();
  const hmtx = new BW().u16(0).i16(0).u16(0).i16(0).out();
  const maxp = new BW().u32(0x00005000).u16(2).out();
  const os2 = buildOS2({ cmap: new Map([[0x20, 1], [0xFFFD, 1]]), P: 100, avgAdv: 0, asc: 800, desc: -200, winAsc: 800, winDesc: 200, xH: 0, capH: 0, nLigs: 0 });
  const post = new BW().u32(0x00030000).u32(0).i16(0).i16(0).u32(0).u32(0).u32(0).u32(0).u32(0).out();
  const name = buildName([[1, 'QatraBlank'], [2, 'Regular'], [3, 'QatraBlank'], [4, 'QatraBlank Regular'], [5, 'Version 1.000'], [6, 'QatraBlank-Regular']]);
  return assembleSfnt({ 'CFF ': cff, 'OS/2': os2, cmap, head, hhea, hmtx, maxp, name, post }, 0x4F54544F);
}

const sourceFonts = { blank: null, n: 0 };
async function ensureBlankFont() {
  if (sourceFonts.blank) return;
  const ff = new FontFace('QatraBlank', buildBlankFont());
  await ff.load();
  document.fonts.add(ff);
  sourceFonts.blank = ff;
}
/* Load an uploaded font. Returns {family, file}. Throws Error with a readable message. */
async function loadSourceFont(buf, fileName) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength < 12) throw new Error('the file is empty or too small to be a font');
  if (buf.byteLength > SOURCE_LIMIT) throw new Error('the file is larger than 30 MB');
  const sig = new Uint8Array(buf, 0, 4), tag = String.fromCharCode(...sig);
  const ok = tag === 'OTTO' || tag === 'true' || tag === 'wOFF' || tag === 'wOF2' || (sig[0] === 0 && sig[1] === 1 && sig[2] === 0 && sig[3] === 0);
  if (!ok) throw new Error(tag === 'ttcf' ? 'font collections (.ttc) are not supported; upload a single font' : 'not a TTF, OTF, WOFF or WOFF2 font');
  await ensureBlankFont();
  const family = 'QatraSource' + (++sourceFonts.n);
  const ff = new FontFace(family, buf);
  try { await ff.load(); } catch (e) { throw new Error('the browser could not read this font (it may be damaged)'); }
  document.fonts.add(ff);
  if (sourceFonts.current) document.fonts.delete(sourceFonts.current.face);
  sourceFonts.current = { family, face: ff, file: String(fileName || 'font') };
  return sourceFonts.current;
}

/* How to draw a registry entry with the source font: {text, tail} or null to skip.
   A ZWJ before a letter gives its right-joining shape, but browsers drop a trailing ZWJ, so the
   left-joining (initial/medial) shapes are drawn followed by a tatweel that is then cut away. */
const TATWEEL = 'ـ';
function sourceJob(def, has) {
  if (!def || def.cp === 0x20) return null;
  if (def.lig) {
    const t = String.fromCodePoint(...def.seq);
    if (!def.seq.some(cp => ARABIC_BASE.has(cp))) return { text: t, tail: false };
    return { text: (def.jp ? ZWJ : '') + t, tail: !!def.jn && has(TATWEEL) };
  }
  const pf = String.fromCodePoint(def.cp);
  if (def.mark) return { text: ' ' + pf, tail: false, mark: def.mark }; // a mark on a no-break space
  if (def.ligAlef) return { text: (def.form === 'fina' ? ZWJ : '') + 'ل' + String.fromCodePoint(def.ligAlef), tail: false };
  if (def.base && def.form) {
    const c = String.fromCodePoint(def.base);
    if (def.form === 'isol') return { text: c, tail: false };
    if (def.form === 'fina') return { text: ZWJ + c, tail: false };
    if (has(TATWEEL)) return { text: (def.form === 'medi' ? ZWJ : '') + c, tail: true };
    return { text: pf, tail: false }; // no tatweel: use the presentation-form code point if the font maps it
  }
  return { text: pf, tail: false };
}
function sourceGroupOf(def) {
  if (def.lig) return 'ligs';
  if (def.symbol) return 'symbols';
  if (def.group === 'Uppercase' || def.group === 'Lowercase') return 'latin';
  if (def.group === 'Arabic' || def.group === 'Lam-alef' || def.group === 'Tashkeel') return 'arabic';
  return 'other';
}

/* ---- the pixel effect ---- */
const EFFECTS = {
  pixel: {
    name: 'Liquid pixel',
    /* Returns {glyphs: Map id->bits, cols, missing: [labels], clipped: [labels], done} */
    fromSource(src, p, opt) {
      const stack = '"' + src.family + '", "QatraBlank"';
      const rows = p.grid.rows, base = p.grid.baseline, k = SRC_K;
      const cv = document.createElement('canvas');
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.font = '100px ' + stack;
      // the blank fallback font has zero advance, so a positive width means the source font has it
      const has = ch => ctx.measureText(ch).width > 0;
      const ids = [], jobs = new Map();
      for (const id of allGlyphIds(p)) {
        const d = glyphDef(p, id);
        if (!d || !opt.groups[sourceGroupOf(d)]) continue;
        const j = sourceJob(d, has);
        if (j) { ids.push(id); jobs.set(id, j); }
      }
      // scale at 100%: cap height (H, else alef, else x) maps to baseline-2 cells, reduced if
      // letters would rise above the grid or descend below it
      const capOf = s => { const m = ctx.measureText(s); return has(s) && m.actualBoundingBoxAscent > 1 ? m.actualBoundingBoxAscent : 0; };
      let cap100 = capOf('H') || capOf('ا') || capOf('x') * 1.4;
      if (!cap100) { const m = ctx.measureText('H'); cap100 = (m.fontBoundingBoxAscent || 80) * 0.7; }
      let scale = Math.max(2, base - 2) * k / cap100; // px per 1px at 100px
      let asc = 0, desc = 0;
      for (const id of ids) {
        const d = glyphDef(p, id), g = sourceGroupOf(d);
        if (d.mark || (g !== 'latin' && g !== 'arabic' && d.group !== 'Digits')) continue;
        const m = ctx.measureText(jobs.get(id).text);
        asc = Math.max(asc, m.actualBoundingBoxAscent || 0); desc = Math.max(desc, m.actualBoundingBoxDescent || 0);
      }
      if (asc > 0) scale = Math.min(scale, (base - 0.15) * k / asc);
      if (desc > 0 && rows > base) scale = Math.min(scale, (rows - base - 0.15) * k / desc);
      const px = scale * 100 * (opt.size / 100);
      ctx.font = px.toFixed(2) + 'px ' + stack;
      const tatW = ctx.measureText(TATWEEL).width;
      const inkWidth = j => { const m = ctx.measureText(j.tail ? j.text + TATWEEL : j.text); return (m.actualBoundingBoxRight || 0) + (m.actualBoundingBoxLeft || 0) - (j.tail ? tatW : 0); };
      // pass 1: widen the grid for the widest glyph if asked
      let cols = p.grid.cols;
      if (opt.widen) {
        let need = 0;
        for (const id of ids) { if (isLigId(id)) continue; const w = inkWidth(jobs.get(id)); if (w > 0) need = Math.max(need, Math.ceil(w / k) + 1); }
        cols = clamp(Math.max(cols, need), MINC, MAXC);
      }
      // pass 2: draw each glyph and sample cell coverage
      const mx = 6, my = 4; // margin cells around the grid, to detect clipping
      const W = (MAXC + 2 * mx) * k, H = (rows + 2 * my) * k, top = my * k, ox = mx * k;
      cv.width = W; cv.height = H;
      ctx.font = px.toFixed(2) + 'px ' + stack; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#000';
      const out = new Map(), missing = [], clipped = [], thin = [], ligCut = [];
      const thr = opt.weight / 100 * k * k * 255;
      const cover = new Float64Array(MAXC * rows);
      for (const id of ids) {
        const def = glyphDef(p, id), job = jobs.get(id);
        if (!job.mark && !has([...job.text.replace(ZWJ, '')][0] || job.text)) { missing.push(def.label); continue; }
        ctx.clearRect(0, 0, W, H);
        let by = top + (base - opt.shift) * k;
        if (job.mark) {
          // marks: only the shape matters (anchors place them), so park them in the free rows
          // above the letters (or below the baseline) instead of where the source font puts them
          const m = ctx.measureText(job.text), a = m.actualBoundingBoxAscent || 0, d = m.actualBoundingBoxDescent || 0;
          if (a + d <= 0) { missing.push(def.label); continue; }
          by = job.mark === 'below' ? top + Math.min(rows - 0.2, base + 1) * k + a : top + Math.max(1, base - 4) * k - d;
        }
        if (job.tail) {
          // the tatweel sits visually left of the letter: cut everything left of the letter's advance
          const full = ctx.measureText(job.text + TATWEEL).width;
          const x = ox + (W - 2 * ox) / 2 - full / 2;
          ctx.fillText(job.text + TATWEEL, x, by);
          ctx.clearRect(0, 0, Math.round(x + tatW), H);
        } else ctx.fillText(job.text, ox + (W - 2 * ox) / 2 - ctx.measureText(job.text).width / 2, by);
        const img = ctx.getImageData(0, 0, W, H).data;
        let x0 = W, x1 = -1, y0 = H, y1 = -1;
        for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) if (img[(row + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
        if (x1 < 0) { missing.push(def.label); continue; }
        // left ink edge on a cell boundary, centred by whole cells
        const wCells = Math.ceil((x1 - x0 + 1) / k);
        const gx = x0 - Math.max(0, Math.floor((cols - wCells) / 2)) * k;
        if (wCells > cols || y0 < top || y1 >= top + rows * k) {
          if (def.lig) { ligCut.push(def.label); continue; } // a cut ligature would look broken: leave it out
          clipped.push(def.label);
        }
        let best = 0;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          let sum = 0;
          const bx = gx + c * k, byy = top + r * k;
          for (let y = byy; y < byy + k; y++) { const row = y * W; for (let x = bx; x < bx + k; x++) if (x >= 0 && x < W) sum += img[(row + x) * 4 + 3]; }
          cover[r * MAXC + c] = sum; if (sum > best) best = sum;
        }
        // strokes thinner than the threshold still show: use half the strongest cell instead
        const t = best < thr ? best * 0.5 : thr;
        if (best < thr) thin.push(def.label);
        const bits = emptyBits();
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (cover[r * MAXC + c] >= t && cover[r * MAXC + c] > 0) bits[r * MAXC + c] = 1;
        out.set(id, bits);
      }
      return { glyphs: out, cols, missing, clipped, thin, ligCut, total: ids.length };
    }
  }
};
