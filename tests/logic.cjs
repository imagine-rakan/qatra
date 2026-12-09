// Logic tests: all join combinations over every glyph, extremes, random symbols, project validation.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'src', 'js');
let code = fs.readdirSync(dir).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
code += ';globalThis.api={newProject,glyphOutline,allGlyphIds,parseProject,serializeProject,randomSymbolCells,validateMapping,layoutText,isDesigned,segsBBox,glyphMetricsRaw,MAXC,lineBox,thicknessCells,specimenSvg,REGISTRY};';
const ctx = { console, Blob, Response, CompressionStream, Date, Math, JSON }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api;
let fails = 0; const check = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };

// 1. every join combination x outline x thickness over every glyph
const combos = [];
for (const merge of [false, true]) for (const mergeDir of ['h', 'v', 'both']) for (const diagonal of [false, true]) for (const outline of [false, true])
  for (const gap of [0, 10, 45]) for (const thickness of outline ? [15] : [0, 20]) {
    if (!merge && mergeDir !== 'both') continue;
    combos.push({ merge, mergeDir, diagonal, outline, gap, thickness });
  }
let glyphRuns = 0, t0 = Date.now();
for (const c of combos) {
  const p = A.newProject(false);
  Object.assign(p.shape, c);
  for (const id of A.allGlyphIds(p)) {
    const o = A.glyphOutline(p, id); glyphRuns++;
    check(o.bad === 0, 'bad contour ' + id + ' ' + JSON.stringify(c));
    if (A.isDesigned(p, id)) check(o.contours.length > 0, 'no contours ' + id + ' ' + JSON.stringify(c));
    for (const segs of o.contours) for (const s of segs) for (let k = 1; k < s.length; k++) check(Number.isFinite(s[k]), 'nonfinite ' + id);
    const bb = o.bbox, M = o.metrics, t = A.thicknessCells(p), lb = A.lineBox(p);
    if (bb) {
      check(bb.x0 >= M.L - 1e-6 && bb.x1 <= M.R + 1e-6, 'ink outside advance ' + id + ' ' + JSON.stringify(c) + ' ' + JSON.stringify(bb) + ' L' + M.L + ' R' + M.R);
      check(bb.y1 <= lb.top + 1e-6 && bb.y0 >= lb.top - lb.height - 1e-6, 'ink outside line box ' + id);
    }
  }
}
console.log('combos', combos.length, 'glyph outlines', glyphRuns, (Date.now() - t0) + 'ms');

// 2. values above slider ranges are kept exactly and geometry stays sane
{
  const p = A.newProject(false);
  Object.assign(p.shape, { roundness: 400, join: 400, gap: 99, thickness: 300 });
  for (const id of A.allGlyphIds(p)) { const o = A.glyphOutline(p, id); check(o.bad === 0, 'extreme bad ' + id); }
  const back = A.parseProject(A.serializeProject(p)).project;
  check(back.shape.roundness === 400 && back.shape.gap === 99 && back.shape.thickness === 300, 'exact values round-trip');
  p.shape.roundness = 123.456; check(A.parseProject(A.serializeProject(p)).project.shape.roundness === 123.456, 'decimal kept');
}

// 3. gap growth lengthens bridges (no steps): two merged cells -> single contour, straight run between them
{
  const p = A.newProject(true); const b = new Uint8Array(20 * 24); b[2 * 20 + 1] = 1; b[2 * 20 + 2] = 1; p.glyphs.set('U+0041', b);
  for (const gap of [0, 20, 60, 90]) {
    p.shape.gap = gap; p.shape.roundness = 0; p.shape.diagonal = false;
    const o = A.glyphOutline(p, 'U+0041');
    check(o.contours.length === 1, 'pair stays one mass at gap ' + gap);
    const verts = o.contours[0].filter(s => s[0] !== 'Z').length;
    check(verts <= 6, 'no connector steps at gap ' + gap + ' (segments ' + verts + ')');
  }
}

// 4. proportional vs monospace
{
  const p = A.newProject(false);
  const wi = A.glyphOutline(p, 'U+0069').metrics.adv, wm = A.glyphOutline(p, 'U+006D').metrics.adv;
  check(wi < wm, 'proportional i narrower than m');
  p.proportional = false;
  check(A.glyphOutline(p, 'U+0069').metrics.adv === A.glyphOutline(p, 'U+006D').metrics.adv, 'mono equal');
  p.proportional = true; p.shape.thickness = 40;
  check(Math.abs(A.glyphOutline(p, 'U+0069').metrics.adv - (wi + 0.4)) < 1e-9, 'thickness adds to advance');
}

// 5. Arabic joins meet exactly: init boundary == ink edge on join row
{
  const p = A.newProject(false); p.shape.thickness = 20;
  for (const id of ['U+FE91', 'U+FE92', 'U+FEB4', 'U+0640']) {
    const o = A.glyphOutline(p, id);
    check(Math.abs(o.bbox.x0 - o.metrics.L) < 1e-6, 'join reaches left boundary ' + id);
  }
  for (const id of ['U+FE90', 'U+FE92', 'U+FE8E']) {
    const o = A.glyphOutline(p, id);
    check(Math.abs(o.bbox.x1 - o.metrics.R) < 1e-6, 'join reaches right boundary ' + id);
  }
}

// 6. random symbols
{
  const sizes = [[7, 12], [3, 5], [20, 24], [11, 9]];
  for (const [cols, rows] of sizes) {
    const cents = [], counts = []; let sym = 0, touchCentre = 0;
    for (let i = 0; i < 400; i++) {
      const cells = A.randomSymbolCells(cols, rows);
      const keys = new Set(cells.map(([c, r]) => c + ',' + r));
      check(keys.size === cells.length, 'no duplicates');
      check(cells.length >= 4, 'at least 4 marks');
      check(cells.every(([c, r]) => Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < cols && r < rows), 'inside grid');
      const cx = cells.reduce((a, b) => a + b[0], 0) / cells.length, cy = cells.reduce((a, b) => a + b[1], 0) / cells.length;
      cents.push([cx / (cols - 1), cy / (rows - 1)]); counts.push(cells.length);
      const mir = cells.every(([c, r]) => keys.has((cols - 1 - c) + ',' + r)); if (mir) sym++;
    }
    const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
    console.log(`random ${cols}x${rows}: cells min ${Math.min(...counts)} max ${Math.max(...counts)} | centroid spread x ${sd(cents.map(c => c[0])).toFixed(2)} y ${sd(cents.map(c => c[1])).toFixed(2)} | mirror-symmetric ${sym}/400`);
  }
}

// 7. mapping validation
{
  const p = A.newProject(false);
  const cases = { 'A': 0x41, 'ب': 0x628, 'space': 0x20, 'ctrl': 0x7, 'combining': 0x301, 'zwj': 0x200D, 'vs16': 0xFE0F, 'surrogate': 0xD800, 'nonchar': 0xFFFF, 'emoji': 0x1F600, 'e-acute': 0xE9, 'pua': 0xE000, 'presentation': 0xFE91, 'han': 0x6C34 };
  const res = {}; for (const [k, cp] of Object.entries(cases)) res[k] = A.validateMapping(cp, p) || 'ok';
  console.log('mapping', JSON.stringify(res));
  check(res.emoji === 'ok' && res['e-acute'] === 'ok' && res.han === 'ok' && res.pua === 'ok', 'valid mappings accepted');
  check(res.A !== 'ok' && res['ب'] !== 'ok' && res.ctrl !== 'ok' && res.combining !== 'ok' && res.zwj !== 'ok' && res.vs16 !== 'ok' && res.surrogate !== 'ok' && res.nonchar !== 'ok' && res.presentation !== 'ok', 'invalid mappings rejected');
}

// 8. project parsing: malformed inputs rejected with messages, good ones accepted
{
  const p = A.newProject(false); const good = JSON.parse(A.serializeProject(p));
  const bad = {
    notjson: '{oops', array: '[]', wrongformat: JSON.stringify({ ...good, format: 'x' }), newer: JSON.stringify({ ...good, version: 99 }),
    nan: JSON.stringify(good).replace('"roundness":35', '"roundness":"NaN"'), big: JSON.stringify({ ...good, shape: { ...good.shape, gap: 100 } }),
    cols: JSON.stringify({ ...good, grid: { cols: 50, rows: 12, baseline: 9 } }), cell: JSON.stringify({ ...good, glyphs: { 'U+0041': [[25, 1]] } }),
    cellfloat: JSON.stringify({ ...good, glyphs: { 'U+0041': [[1.5, 1]] } }), sym: JSON.stringify({ ...good, symbols: [{ cp: 0x41, name: 'x' }] }),
    color: JSON.stringify({ ...good, preview: { ...good.preview, ink: 'red;x' } }), huge: 'x'.repeat(20 * 1024 * 1024 + 1)
  };
  for (const [k, v] of Object.entries(bad)) { let msg = null; try { A.parseProject(v); } catch (e) { msg = e.message; } check(msg, 'should reject ' + k); console.log('  reject', k.padEnd(12), '→', msg); }
  const r = A.parseProject(JSON.stringify({ ...good, glyphs: { ...good.glyphs, 'U+9999': [[1, 1]] } }));
  check(r.ignored === 1, 'unknown glyph ignored');
  const minimal = A.parseProject(JSON.stringify({ format: 'qatra-project', version: 1, grid: { cols: 7, rows: 12 } }));
  check(minimal.project.grid.baseline === 9, 'missing optional fields get defaults');
  const html = A.parseProject(JSON.stringify({ ...good, family: '<img src=x onerror=alert(1)>', preview: { ...good.preview, text: '<script>alert(1)</script>' } })).project;
  check(!A.specimenSvg(html).includes('<script') && !A.specimenSvg(html).includes('<img'), 'names escaped in svg');
}
console.log(fails ? fails + ' FAILURES' : 'ALL LOGIC TESTS PASSED');
