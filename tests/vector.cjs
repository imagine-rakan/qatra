// Outline mode: effects on known shapes (areas against exact values), joins, files and fonts.
const fs = require('fs'), vm = require('vm'), path = require('path');
let code = '';
for (const f of ['00-core.js', '10-glyphs.js', '20-geometry.js', '25-styles.js', '30-model.js', '40-font.js', '45-varfont.js', '48-vector.js'])
  code += fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8') + '\n';
code += 'globalThis.A={newProject,glyphOutline,serializeProject,parseProject,buildOTF,buildWOFF,applyEffects,EFFECT_DEFAULTS,isDesigned,lineBox,buildVariableTTF,EFFECT_FILLS,EFFECT_SHADOWS,EFFECT_BACKDROPS,glyphSvg,specimenSvg,SVG_CELL};';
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
// pixel strips: the lattice of pixels inside the square (~ 40² of every 70² cell), the shapes differ, the gradient shrinks pixels
{
  const strip = A.applyEffects(box, E({ fill: 'strip' }));
  const a0 = area(strip);
  ok(a0 > 0.2 * 160000 && a0 < 0.45 * 160000, 'strip pixels fill about a third of the square: ' + a0.toFixed(0));
  const circ = area(A.applyEffects(box, E({ fill: 'strip', pshape: 'circle' })));
  ok(Math.abs(circ - a0) > 1000 && circ < a0, 'circles are smaller than squares: ' + circ.toFixed(0) + ' vs ' + a0.toFixed(0));
  const grad = area(A.applyEffects(box, E({ fill: 'strip', pgrad: true, gmin: 20 })));
  ok(grad > 0 && grad < a0, 'gradient makes the pixels smaller on average: ' + grad.toFixed(0) + ' vs ' + a0.toFixed(0));
  const g0 = JSON.stringify(A.applyEffects(box, E({ fill: 'strip', pgrad: true, gangle: 0 })).segs);
  const g90 = JSON.stringify(A.applyEffects(box, E({ fill: 'strip', pgrad: true, gangle: 90 })).segs);
  ok(g0 !== g90, 'gradient angle changes the pixel sizes');
  const rot = area(A.applyEffects(box, E({ fill: 'strip', pangle: 45 })));
  ok(rot > 0.2 * 160000 && rot < 0.45 * 160000, 'turned lattice keeps about the same ink: ' + rot.toFixed(0));
  const sp = A.parseProject(A.serializeProject(Object.assign(A.newProject(false), { effects: E({ fill: 'strip', pshape: 'plus', pgrad: true, psize: 60, pangle: -30 }) }))).project;
  ok(sp.effects.pshape === 'plus' && sp.effects.pgrad === true && sp.effects.psize === 60 && sp.effects.pangle === -30, 'pixel settings survive save/load');
  for (const bad of [{ effects: { pshape: 'hex' } }, { effects: { pgrad: 1 } }, { effects: { pangle: 200 } }]) {
    const o = JSON.parse(A.serializeProject(A.newProject(false))); Object.assign(o, bad);
    try { A.parseProject(JSON.stringify(o)); ok(false, 'accepted ' + JSON.stringify(bad)); } catch (e) { /* refused */ }
  }
}
// tapered stripes: flat matches the plain stripes; a tapered profile carries less ink than flat; double cone is thinnest at both ends
{
  const st = area(A.applyEffects(box, E({ fill: 'stripes' })));
  const tf = area(A.applyEffects(box, E({ fill: 'taper', tprof: 'flat' })));
  near(tf, st, Math.abs(st) * 0.01 + 50, 'flat taper equals stripes');
  const tc = area(A.applyEffects(box, E({ fill: 'taper', tprof: 'conic' })));
  ok(tc < tf * 0.8 && tc > 0, 'conic carries less ink than flat: ' + tc.toFixed(0) + ' vs ' + tf.toFixed(0));
  const td = area(A.applyEffects(box, E({ fill: 'taper', tprof: 'double' })));
  ok(td < tf && td > 0, 'double cone is thinner than flat: ' + td.toFixed(0));
  for (const k of ['capsule', 'oval', 'reverse', 'bulge', 'pinch', 'wave', 'beaded', 'stepped', 'organic']) {
    const a = area(A.applyEffects(box, E({ fill: 'taper', tprof: k })));
    ok(a > 0 && a <= tf + 1, 'profile ' + k + ' gives ink within flat: ' + a.toFixed(0));
  }
  const o = JSON.parse(A.serializeProject(A.newProject(false))); o.effects = { fill: 'taper', tprof: 'zigzag' };
  try { A.parseProject(JSON.stringify(o)); ok(false, 'accepted an unknown stripe profile'); } catch (e) { /* refused */ }
}
// every pixel type in the dropdown draws ink inside the square and is accepted when a project is loaded
{
  const types = ['square', 'circle', 'diamond', 'plus', 'capsule', 'oval', 'conic', 'reverse', 'bulge', 'pinch', 'double', 'wave', 'beaded', 'stepped', 'organic'];
  const sq0 = area(A.applyEffects(box, E({ fill: 'strip', pshape: 'square' })));
  for (const t of types) {
    const a = area(A.applyEffects(box, E({ fill: 'strip', pshape: t })));
    ok(a > 0.05 * 160000 && a < 0.6 * 160000, 'pixel type ' + t + ' draws ink: ' + a.toFixed(0));
    const o = JSON.parse(A.serializeProject(A.newProject(false))); o.effects = { fill: 'strip', pshape: t };
    try { A.parseProject(JSON.stringify(o)); } catch (e) { ok(false, 'pixel type ' + t + ' refused: ' + e.message); }
  }
  ok(sq0 > 0, 'square still draws');
}
// measured behaviour of the newer effects: widths, reach, joins, names and pages
{
  const polys = r => r.segs.map(c => c.filter(q => q[0] !== 'Z').map(q => [q[1], q[2]]));
  const cutX = (r, x) => { // heights where the contours cross a vertical line
    const ys = [];
    for (const p of polys(r)) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a[0] < x) !== (b[0] < x)) ys.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }
    return ys.sort((a, b) => a - b);
  };
  const thick = (r, x) => { const y = cutX(r, x), w = []; for (let i = 0; i + 1 < y.length; i += 2) w.push(y[i + 1] - y[i]); return w.sort((a, b) => a - b)[w.length >> 1] || 0; };
  const xs = r => polys(r).flat().map(q => q[0]);
  // speed lines thin steadily with distance, at the same rate on every letter
  const fade = A.applyEffects(box, E({ shadow: 'fade', angle: 0, length: 200, sfade: 90 }));
  const w = [550, 600, 650, 690].map(x => thick(fade, x));
  ok(w[0] > w[1] + 5 && w[1] > w[2] + 5 && w[2] > w[3] + 5 && w[3] > 0, 'speed lines thin with distance: ' + w.map(v => v.toFixed(0)));
  ok(JSON.stringify(fade.segs) === JSON.stringify(A.applyEffects(box, E({ shadow: 'fade', angle: 0, length: 200, sfade: 90, space: 200, line: 9 })).segs), 'the fill sliders leave the shadow alone');
  // dither: every pixel away from the edge is a whole cell
  const cells = polys(A.applyEffects(box, E({ fill: 'dither', space: 400, dcell: 14 }))).map(p => { let a = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; a += q[0] * n[1] - n[0] * q[1]; }); return Math.abs(a / 2); });
  ok(cells.length > 50 && cells.every(a => Math.abs(a - 196) < 12), 'dither pixels are all 14 × 14: ' + Math.min(...cells).toFixed(0) + '…' + Math.max(...cells).toFixed(0));
  // dashes stay inside the letter, and take shadows and backgrounds
  const dash = A.applyEffects(box, E({ fill: 'dashed' }));
  ok(Math.min(...xs(dash)) > 99 && Math.max(...xs(dash)) < 501, 'dashes stay inside the letter');
  ok(area(A.applyEffects(box, E({ fill: 'dashed', shadow: 'drop' }))) > area(dash) * 1.5, 'dashes take a shadow');
  ok(area(A.applyEffects(box, E({ fill: 'dashed', backdrop: 'dots' }))) > area(dash) * 1.5, 'dashes take a background');
  // contour lines all have the line width, the edge line too
  const topo = A.applyEffects({ adv: 900, l: false, r: false, contours: [sq(0, 0, 800, 800)] }, E({ fill: 'topo', line: 20, space: 80 }));
  const ty = cutX(topo, 401); near(ty[1] - ty[0], 20, 1, 'contour line along the edge'); near(ty[3] - ty[2], 20, 1, 'second contour line'); near(ty[2] - ty[0], 80, 1, 'contour spacing');
  // the advance makes room for everything that reaches past the letter
  for (const o of [{ fill: 'echo', line: 200 }, { fill: 'wavy' }, { fill: 'glitch' }, { fill: 'glitch', shadow: 'drop', angle: 0 }, { fill: 'wavy', shadow: 'halo', length: 30 }, { fill: 'echo', ecount: 8, space: 60 }]) {
    const r = A.applyEffects(box, E(o)), X = xs(r);
    ok(Math.min(...X) >= 100 - r.padL - 3 && Math.max(...X) <= 500 + r.padR + 3, 'padding holds ' + JSON.stringify(o) + ': ' + Math.min(...X).toFixed(0) + '…' + Math.max(...X).toFixed(0) + ' pad ' + r.padL + ',' + r.padR);
  }
  // a moved letter's shadow follows it: with no gap the shadow touches the letter everywhere
  const solidG = A.applyEffects(box, E({ fill: 'glitch', shadow: 'extrude', angle: 0, length: 100 }));
  ok(solidG.segs.length === 1, 'the glitch shadow follows the shifted bands (' + solidG.segs.length + ' pieces)');
  // joined letters still meet at the edge
  const J = { adv: 300, l: true, r: true, contours: [sq(-80, 0, 380, 100)] };
  for (const f of ['outline', 'topo', 'glitch', 'wavy', 'echo', 'dashed']) {
    const r = A.applyEffects(J, E({ fill: f, line: 20, space: 40, gamp: 100 })), a = cutX(r, 0.01), b = cutX(r, 299.99);
    ok(a.length === b.length && a.every((y, i) => Math.abs(y - b[i]) < 2), f + ' meets at the join: ' + a.map(v => v.toFixed(0)) + ' | ' + b.map(v => v.toFixed(0)));
  }
  // a gradient down to nothing stays finite for every pixel type
  for (const t of ['oval', 'bulge', 'pinch', 'conic', 'stepped', 'organic']) {
    const r = A.applyEffects(box, E({ fill: 'strip', pshape: t, pgrad: true, gmin: 0 }));
    ok(r.segs.length > 5 && polys(r).flat().every(q => isFinite(q[0]) && isFinite(q[1])), 'gradient to zero with ' + t);
  }
  // every look exports under its own name
  const p = A.newProject(false); p.vector = { name: 'T', asc: 800, desc: 200, space: 250, glyphs: new Map([['U+0041', box]]) };
  const names = new Map();
  for (const [k, list] of [['fill', A.EFFECT_FILLS], ['shadow', A.EFFECT_SHADOWS.slice(1)], ['backdrop', A.EFFECT_BACKDROPS.slice(1)]]) for (const v of list) {
    p.effects = E({ [k]: v }); const n = A.buildOTF(p).info.family;
    ok(!names.has(n) && !/undefined/.test(n) && n !== p.family, v + ' has its own font name: ' + n + (names.has(n) ? ' (same as ' + names.get(n) + ')' : '')); names.set(n, v);
  }
  // pages grow to hold ink past the line box
  p.effects = E({ fill: 'echo', space: 120, ecount: 4 }); p.preview.text = 'A';
  for (const [n, svg] of [['glyph', A.glyphSvg(p, 'U+0041')], ['specimen', A.specimenSvg(p)]]) {
    const H = +/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(svg)[1], d = / d="([^"]+)"/.exec(svg)[1], ys = [...d.matchAll(/[ML]?\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => +m[2]);
    ok(Math.min(...ys) >= -0.5 && Math.max(...ys) <= H + 0.5, n + ' SVG holds the echoes: ' + Math.min(...ys).toFixed(0) + '…' + Math.max(...ys).toFixed(0) + ' of ' + H);
  }
}
// the newer fills and the fading shadow, each with a sanity bound
{
  const solid = 160000;
  const ar = r => area(r);
  const topo = ar(A.applyEffects(box, E({ fill: 'topo' })));
  ok(topo > 0 && topo < solid * 0.9, 'contours draw lines inside the letter: ' + topo.toFixed(0));
  const dith = ar(A.applyEffects(box, E({ fill: 'dither' })));
  ok(dith > solid * 0.1 && dith < solid * 0.9, 'dither keeps part of the letter: ' + dith.toFixed(0));
  const ech = A.applyEffects(box, E({ fill: 'echo', ecount: 3 }));
  ok(ar(ech) > solid && ech.padR > 0, 'echoes add rings outside and widen the advance: ' + ar(ech).toFixed(0));
  const gl = A.applyEffects(box, E({ fill: 'glitch' }));
  ok(ar(gl) > solid * 0.5 && gl.padL > 0, 'glitch keeps the letter, shifted in bands');
  const wv = ar(A.applyEffects(box, E({ fill: 'wavy' })));
  ok(wv > 0 && wv < solid * 0.7, 'wavy outline is a ring: ' + wv.toFixed(0));
  const ol = ar(A.applyEffects(box, E({ fill: 'outline' })));
  const da = A.applyEffects(box, E({ fill: 'dashed' }));
  ok(ar(da) > 0 && ar(da) < ol * 0.9 && da.segs.length > 4, 'dashes are fewer than the full outline: ' + ar(da).toFixed(0) + ' vs ' + ol.toFixed(0) + ', pieces ' + da.segs.length);
  const fd = ar(A.applyEffects(box, E({ shadow: 'fade', angle: 0, length: 100, sfade: 50, sgap: 0 })));
  const ex = ar(A.applyEffects(box, E({ shadow: 'extrude', angle: 0, length: 100, sgap: 0 })));
  ok(fd > solid && fd < ex, 'fading shadow sits between no shadow and a full extrude: ' + fd.toFixed(0) + ' vs ' + ex.toFixed(0));
  const fd0 = ar(A.applyEffects(box, E({ shadow: 'fade', angle: 0, length: 100, sfade: 0, sgap: 0 })));
  near(fd0, ex, 1500, 'fade 0% equals the extrude');
  for (const f of ['topo', 'dither', 'echo', 'glitch', 'wavy', 'dashed']) {
    const o = JSON.parse(A.serializeProject(A.newProject(false))); o.effects = { fill: f, ecount: 4, dcell: 12, gslice: 50, gamp: 30, wamp: 20, wlen: 120, dlen: 40, dgap: 20, sfade: 50 };
    try { A.parseProject(JSON.stringify(o)); } catch (e) { ok(false, f + ' refused: ' + e.message); }
  }
  const o2 = JSON.parse(A.serializeProject(A.newProject(false))); o2.effects = { shadow: 'fade', sfade: 50 };
  try { A.parseProject(JSON.stringify(o2)); } catch (e) { ok(false, 'fade shadow refused: ' + e.message); }
  const o3 = JSON.parse(A.serializeProject(A.newProject(false))); o3.effects = { fill: 'wobble' };
  try { A.parseProject(JSON.stringify(o3)); ok(false, 'accepted an unknown fill'); } catch (e) { /* refused */ }
}
console.log(fails ? fails + ' FAILURES' : 'ALL VECTOR TESTS PASSED');
process.exit(fails ? 1 : 0);
