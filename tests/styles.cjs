// Every style × several settings × every starter glyph: finite outlines, ink inside the advance and
// the line box, Arabic joining forms touching their joining side, exact project round-trip.
const load = require('./load.cjs');
const ctx = load();
const { newProject, glyphOutline, allGlyphIds, glyphDef, STYLES, serializeProject, parseProject, lineBox } = ctx.eval ? ctx : ctx;
const run = new (require('vm').Script)('({newProject, glyphOutline, allGlyphIds, glyphDef, STYLES, serializeProject, parseProject, lineBox, segsBBox})');
const A = run.runInContext(ctx);
let fails = 0, n = 0;
const t0 = Date.now();
for (const st of A.STYLES.map(s => s.id).concat(['sep', 'sep_outline'])) {
  for (const set of [{ weight: 40, dot: 80 }, { weight: 100, dot: 100 }, { weight: 1, dot: 1 }, { weight: 70, dot: 30, merge: false }, { weight: 20, dot: 60, mergeDir: 'h', diagonal: false }]) {
    for (const prop of [true, false]) {
      const p = A.newProject(false);
      p.shape.style = st.startsWith('sep') ? 'pixel' : st; Object.assign(p.shape, set); p.proportional = prop;
      if (st.startsWith('sep')) { p.shape.liquid = false; p.shape.outline = st === 'sep_outline'; p.shape.thickness = 15; p.shape.roundness = set.dot === 1 ? 400 : 60; p.shape.gap = set.dot === 1 ? 0 : 20; }
      const box = A.lineBox(p);
      for (const id of A.allGlyphIds(p)) {
        const o = A.glyphOutline(p, id); n++;
        const def = A.glyphDef(p, id), M = o.metrics;
        let bad = o.bad;
        for (const C of o.contours) for (const s of C) for (let k = 1; k < s.length; k++) if (!Number.isFinite(s[k])) bad++;
        if (bad) { fails++; console.log('BAD', st, JSON.stringify(set), id); continue; }
        if (!o.bbox) continue;
        const e = 1e-6;
        if (o.bbox.x0 < M.L - e || o.bbox.x1 > M.R + e) { fails++; console.log('outside advance', st, JSON.stringify(set), prop, id, o.bbox, M.L, M.R); }
        if (o.bbox.y1 > box.top + e || o.bbox.y0 < box.top - box.height - e) { fails++; console.log('outside line box', st, id); }
        // joining sides: for line styles ink reaches the boundary on the join row
        if ((st === 'monoline' || st === 'hlines' || st === 'pixel') && def.join) {
          if (def.join.l && o.bbox.x0 > M.L + 1e-6) { fails++; console.log('join l not reached', st, id); }
          if (def.join.r && o.bbox.x1 < M.R - 1e-6) { fails++; console.log('join r not reached', st, id); }
        }
      }
    }
  }
}
// round trip + validation
// separate pixels: no two pixels share ink (each contour stays inside its own cell)
{
  const p = A.newProject(false); p.shape.liquid = false; p.shape.gap = 0; p.shape.thickness = 40;
  for (const id of A.allGlyphIds(p)) {
    const o = A.glyphOutline(p, id);
    for (const C of o.contours) {
      const b = A.segsBBox([C]);
      const cx = Math.round((b.x0 + b.x1) / 2), cy = Math.round((b.y0 + b.y1) / 2);
      if (b.x0 < cx - 0.5 - 1e-9 || b.x1 > cx + 0.5 + 1e-9 || b.y0 < cy - 0.5 - 1e-9 || b.y1 > cy + 0.5 + 1e-9) { fails++; console.log('separate pixel leaves its cell', id, b); break; }
    }
  }
  const o = A.glyphOutline(p, 'U+0041'), q = A.newProject(false); q.shape.liquid = true; q.shape.gap = 0;
  console.log('  A: separate contours', o.contours.length, 'liquid contours', A.glyphOutline(q, 'U+0041').contours.length);
}
const p = A.newProject(false); p.shape.style = 'rings'; p.shape.weight = 12.5; p.shape.dot = 77;
const q = A.parseProject(A.serializeProject(p)).project;
p.shape.liquid = false; const q2 = A.parseProject(A.serializeProject(p)).project;
if (q2.shape.liquid !== false) { fails++; console.log('liquid flag lost'); }
if (q.shape.style !== 'rings' || q.shape.weight !== 12.5 || q.shape.dot !== 77) { fails++; console.log('round trip failed', q.shape); }
for (const bad of [{ liquid: 'no' }, { style: 'evil' }, { style: 'dots', dot: 101 }, { style: 'dots', weight: 0 }, { style: 5 }]) {
  const o = JSON.parse(A.serializeProject(A.newProject(false))); Object.assign(o.shape, bad);
  try { A.parseProject(JSON.stringify(o)); fails++; console.log('accepted bad', bad); } catch (e) { console.log('  reject', JSON.stringify(bad), '→', e.message); }
}
console.log(n, 'outlines in', Date.now() - t0, 'ms');
console.log(fails ? fails + ' FAILURES' : 'ALL STYLE TESTS PASSED');
