// Outline mode: effects on known shapes (areas against exact values), joins, files and fonts.
const fs = require('fs'), vm = require('vm'), path = require('path');
let code = '';
for (const f of ['00-core.js', '10-glyphs.js', '20-geometry.js', '25-styles.js', '30-model.js', '40-font.js', '45-varfont.js', '48-vector.js'])
  code += fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8') + '\n';
code += 'globalThis.A={newProject,glyphOutline,serializeProject,parseProject,buildOTF,buildWOFF,applyEffects,EFFECT_DEFAULTS,isDesigned,lineBox,buildVariableTTF};';
vm.runInThisContext(code);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const segArea = segs => { // area of flattened M/L/C contours
  const pts = []; let cx = 0, cy = 0;
  for (const s of segs) {
    if (s[0] === 'M' || s[0] === 'L') { pts.push([s[1], s[2]]); cx = s[1]; cy = s[2]; }
    else if (s[0] === 'C') { for (let k = 1; k <= 32; k++) { const t = k / 32, u = 1 - t; pts.push([u*u*u*cx + 3*u*u*t*s[1] + 3*u*t*t*s[3] + t*t*t*s[5], u*u*u*cy + 3*u*u*t*s[2] + 3*u*t*t*s[4] + t*t*t*s[6]]); } cx = s[5]; cy = s[6]; }
  }
  let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2;
};
const area = r => -r.segs.reduce((s, c) => s + segArea(c), 0); // outer contours are clockwise
const sq = (x0, y0, x1, y1, ccw) => { const c = [x0, y0, x0, y1, x1, y1, x1, y0]; if (ccw) { const r = []; for (let i = c.length - 2; i >= 0; i -= 2) r.push(c[i], c[i + 1]); return r; } return c; };
const E = o => Object.assign({}, A.EFFECT_DEFAULTS, o);
const box = { adv: 600, l: false, r: false, contours: [sq(100, 0, 500, 400)] };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ': ' + a.toFixed(1) + ' vs ' + b.toFixed(1));
near(area(A.applyEffects(box, E({}))), 160000, 0.5, 'plain square');
near(area(A.applyEffects(box, E({ round: 50 }))), 160000 - (4 - Math.PI) * 2500, 30, 'rounded square');
near(area(A.applyEffects(box, E({ fill: 'outline', line: 40 }))), 160000 - 320 * 320, 900, 'outline ring');
near(area(A.applyEffects(box, E({ fill: 'inline', line: 20, space: 60 }))), 160000 - (280 * 4 * 20), 900, 'inline');
near(area(A.applyEffects(box, E({ shadow: 'drop', angle: 0, length: 100, sgap: 0 }))), 160000 + 100 * 400, 1200, 'drop shadow right');
near(area(A.applyEffects(box, E({ shadow: 'extrude', angle: 45, length: 100 * Math.SQRT2, sgap: 0 }))), 160000 + 2 * 100 * 400, 1500, 'extrude 45°');
const ex = A.applyEffects(box, E({ shadow: 'extrude', angle: 90, length: 100, sgap: 10 }));
near(area(ex), 160000 + 400 * 90, 1500, 'extrude down with gap');
ok(ex.segs.length === 2, 'gap separates the shadow (' + ex.segs.length + ' pieces)');
ok(ex.padR === 0, 'downward shadow adds no width');
ok(A.applyEffects(box, E({ shadow: 'drop', angle: 0, length: 100 })).padR === 100, 'right shadow widens the advance');
// lines behind: 3 lines of 10 across the 600 advance, cut through the square
const lr = A.applyEffects(box, E({ backdrop: 'lines', bfit: false, bcount: 3, bspace: 100, bwidth: 10, bstart: 150 }));
near(area(lr), 160000 + 3 * 10 * (602 - 400) - 3 * 10 * 400, 900, 'lines behind (cut)');
const lr2 = A.applyEffects(box, E({ backdrop: 'lines', bfit: false, bcount: 3, bspace: 100, bwidth: 10, bstart: 150, bcut: false }));
// full height: lines spread over the ink extent, first and last inside it, gaps no larger than the spacing
{
  const ext = { bottom: -200, top: 700 };
  const r = A.applyEffects({ adv: 300, l: false, r: false, contours: [] }, E({ backdrop: 'lines', bspace: 90, bwidth: 14 }), ext);
  let y0 = Infinity, y1 = -Infinity; for (const c of r.segs) for (const s of c) if (s[0] !== 'Z') { y0 = Math.min(y0, s[2]); y1 = Math.max(y1, s[2]); }
  ok(r.segs.length === 10, 'full-height lines: ' + r.segs.length + ' lines over 900 units at 90 spacing');
  ok(y0 >= -200 - 1e-6 && y1 <= 700 + 1e-6 && y0 - -200 < 45 + 1 && 700 - y1 < 45 + 1, 'lines cover the full height: ' + y0.toFixed(1) + '…' + y1.toFixed(1));
}
near(area(lr2), 160000 + 3 * 10 * 202, 900, 'lines behind (not cut)');
// lines reach the exact advance edges, so they continue across glyphs
let lx0 = Infinity, lx1 = -Infinity;
for (const c of lr.segs) for (const s of c) if (s[0] !== 'Z') { lx0 = Math.min(lx0, s[1]); lx1 = Math.max(lx1, s[1]); }
near(lx0, -1, 0.01, 'lines start at the left edge'); near(lx1, 601, 0.01, 'lines end at the right edge');
// joining: a stub past the joining edge is cut exactly at the edge, and an outline stays open there
const joined = { adv: 400, l: true, r: false, contours: [sq(-150, 100, 300, 200)] };
for (const fx of [{}, { fill: 'outline', line: 20 }, { round: 40 }]) {
  const r = A.applyEffects(joined, E(fx));
  let mx = Infinity; for (const c of r.segs) for (const s of c) if (s[0] !== 'Z') mx = Math.min(mx, s[1]);
  near(mx, -1, 0.01, 'cut at joining edge ' + JSON.stringify(fx));
}
near(area(A.applyEffects(joined, E({ fill: 'outline', line: 20 }))), 301 * 100 - 281 * 60, 600, 'outline open at the join');
// a hole stays a hole
const ring = { adv: 600, l: false, r: false, contours: [sq(100, 0, 500, 400), sq(200, 100, 400, 300, true)] };
near(area(A.applyEffects(ring, E({}))), 160000 - 40000, 0.5, 'hole plain');
near(area(A.applyEffects(ring, E({ fill: 'outline', line: 20 }))), (160000 - 360 * 360) + (240 * 240 - 40000), 900, 'hole outline');
// project with outline data: outlines, files, fonts
const p = A.newProject(false);
const g = new Map([['U+0041', box], ['U+0042', ring]]);
p.vector = Object.freeze({ name: 'test.ttf', asc: 800, desc: 200, space: 250, glyphs: g });
p.grid.rows = 20; p.grid.baseline = 15;
ok(A.isDesigned(p, 'U+0041') && !A.isDesigned(p, 'U+0043'), 'designed follows outline data');
const lb = A.lineBox(p); near(lb.height, 20, 1e-9, 'line box covers ascent + descent');
for (const fx of [{}, { round: 30, fill: 'stripes', line: 20, space: 60, shadow: 'extrude', angle: 135, length: 60, sgap: 8, backdrop: 'lines' }]) {
  p.effects = E(fx);
  const o = A.glyphOutline(p, 'U+0041');
  ok(o.contours.length && o.contours.every(c => c.every(s => s.slice(1).every(Number.isFinite))), 'finite outline ' + JSON.stringify(fx));
  const otf = A.buildOTF(p); ok(otf.bytes.length > 500, 'OTF builds');
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'vec_' + (Object.keys(fx).length ? 'fx' : 'plain') + '.otf'), otf.bytes);
  const sp = A.glyphOutline(p, 'U+0020');
  ok(fx.backdrop ? sp.contours.length > 0 : sp.contours.length === 0, 'space carries the lines only when lines are on');
  near(sp.metrics.adv, 250 / 50, 1e-9, 'space advance');
}
const q = A.parseProject(A.serializeProject(p)).project;
ok(q.vector && q.vector.glyphs.size === 2 && q.effects.backdrop === 'lines', 'outline data and effects survive save/load');
ok(JSON.stringify(A.glyphOutline(q, 'U+0042').contours) === JSON.stringify(A.glyphOutline(p, 'U+0042').contours), 'same outline after reload');
for (const bad of [{ effects: { bfit: 3 } }, { nameTag: 'yes' }, { effects: { fill: 'neon' } }, { effects: { angle: 30 } }, { effects: { bcut: 'x' } }, { vector: { asc: 1, desc: 1, glyphs: { 'U+0041': { a: 5, c: [[1, 2, 3]] } } } }, { vector: { asc: -5, desc: 1, glyphs: {} } }]) {
  const o = JSON.parse(A.serializeProject(A.newProject(false))); Object.assign(o, bad);
  try { A.parseProject(JSON.stringify(o)); ok(false, 'accepted ' + JSON.stringify(bad)); } catch (e) { console.log('  reject', JSON.stringify(bad).slice(0, 60), '→', e.message); }
}
// exported names follow the look, with a unique id, so installed fonts never replace each other
{
  const q2 = A.newProject(false);
  const n1 = A.buildOTF(q2).info.ps; q2.shape.style = 'rings'; const n2 = A.buildOTF(q2).info.ps;
  q2.nameTag = false; const n3 = A.buildOTF(q2).info.ps;
  ok(n1 !== n2 && n3 === 'QatraLiquid-Regular', 'names: ' + n1 + ' / ' + n2 + ' / ' + n3);
  p.effects = E({ shadow: 'extrude', backdrop: 'lines', fill: 'outline' });
  ok(A.buildOTF(p).info.family === 'Qatra Liquid Outline 3D Lines', 'outline family: ' + A.buildOTF(p).info.family);
}
try { A.buildVariableTTF(p); ok(false, 'variable font built in outline mode'); } catch (e) { ok(/pixel styles only/.test(e.message), 'variable font refused'); }
console.log(fails ? fails + ' FAILURES' : 'ALL VECTOR TESTS PASSED');
process.exit(fails ? 1 : 0);
