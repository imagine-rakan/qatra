/* ===================== Variable TrueType font (glyf + gvar + fvar + STAT) =====================
   The static exports merge cells with polygon booleans, so their point structure changes with
   the shape settings. A variable font needs one fixed structure per glyph, so here every glyph is
   drawn as overlapping primitives (cells, merged runs, centre fills, diagonal bands, Arabic
   join stubs and concave join fillets) whose point positions are linear in each axis value.
   Overlapping contours are filled with the non-zero rule (OVERLAP_SIMPLE is set).
   Axes: ROND roundness, JOIN join radius, GAPS cell gap, THCK thickness (same units as the UI). */

const VF_AXES = [
  { tag: 'ROND', name: 'Roundness', key: 'roundness', max: 100, hard: 100 },
  { tag: 'JOIN', name: 'Join radius', key: 'join', max: 50, hard: 50 },
  { tag: 'GAPS', name: 'Cell gap', key: 'gap', max: 60, hard: 90 },
  { tag: 'THCK', name: 'Thickness', key: 'thickness', max: 50, hard: 100 }
];
const VF_OVERLAP = 0.02;           // fillets reach this far into the body so edges never just touch
const QK = 1 - Math.tan(Math.PI / 8); // 0.5858: quadratic control offset for a 45° arc piece
const QM = 1 - Math.SQRT1_2;         // 0.2929: midpoint of a quarter arc from its corner

/* Axes and glyph evaluation for the project's style. */
function vfSpec(p) {
  const s = p.shape, st = styleOf(s);
  const ax = (tag, name, key, min, max, hard) => {
    const v = Math.max(0, Number(s[key]) || 0), def = Math.min(v, hard);
    return { tag, name, key, min: Math.min(min, def), def, max: Math.max(max, def), clamped: v > hard };
  };
  const lightBold = axes => [
    { name: 'Light', at: axes.map(a => (a.min + a.def) / 2) },
    { name: 'Bold', at: axes.map(a => a.max) }
  ];
  if (isSeparatePixels(s)) {
    const axes = [ax('ROND', 'Roundness', 'roundness', 0, 100, 100), ax('GAPS', 'Cell gap', 'gap', 0, 60, 90)];
    // the hole exists only while the stroke is above 0, so this axis starts at 1%
    // thickness stops before the hole would close at the smallest pixel (largest gap)
    if (s.outline && s.thickness >= 1) axes.push(ax('THCK', 'Thickness', 'thickness', 1, Math.floor(50 * (1 - axes[1].max / 100)), 100));
    return { axes, kind: 'segs', shape: s, tMax: 0, outlineIgnored: false, inst: lightBold(axes) };
  }
  if (st === 'pixel') {
    const axes = VF_AXES.map(a => ax(a.tag, a.name, a.key, 0, a.max, a.hard));
    return {
      axes, kind: 'plan', shape: s, tMax: axes[3].max / 100, outlineIgnored: !!s.outline,
      toV: v => ({ rho: v[0] / 100, j: v[1] / 100, g: Math.min(v[2] / 100, 0.99), t: v[3] / 100 }),
      inst: [
        { name: 'Square', at: axes.map((a, i) => i < 2 ? 0 : a.def) },
        { name: 'Liquid', at: axes.map((a, i) => i < 2 ? a.max : a.def) },
        { name: 'Heavy', at: axes.map((a, i) => i === 3 ? a.max : a.def) }
      ]
    };
  }
  if (LINE_STYLES.has(st)) {
    const axes = [ax('STRK', 'Stroke weight', 'weight', 5, 100, 100), ax('JOIN', 'Join radius', 'join', 0, 50, 50)];
    return {
      axes, kind: 'plan', shape: effectiveShape(s), tMax: 0, outlineIgnored: false,
      toV: v => ({ rho: 1, j: v[1] / 100, g: Math.min(1 - v[0] / 100, 0.99), t: 0 }), inst: lightBold(axes)
    };
  }
  const ctl = STYLE_BY_ID.get(st).controls, axes = [];
  if (ctl.includes('dot')) axes.push(ax('ELSZ', 'Element size', 'dot', 10, 100, 100));
  if (ctl.includes('weight')) axes.push(ax('STRK', 'Stroke weight', 'weight', 5, 100, 100));
  return { axes, kind: 'segs', shape: s, tMax: 0, outlineIgnored: false, inst: lightBold(axes) };
}
/* Discrete-style outline -> TrueType points (each cubic as two quadratics, fixed structure). */
function segsToTT(o, grid) {
  const P = UPM / grid.rows, yb = 0.5 - grid.baseline, L = o.metrics.L;
  const X = x => Math.round((x - L) * P), Y = y => Math.round((y - yb) * P);
  const contours = [];
  for (const segs of o.contours) {
    const pts = [];
    let cx = 0, cy = 0, last = '';
    for (const sg of segs) {
      if (sg[0] === 'M' || sg[0] === 'L') { pts.push({ x: X(sg[1]), y: Y(sg[2]), on: 1 }); cx = sg[1]; cy = sg[2]; }
      else if (sg[0] === 'C') {
        const [, x1, y1, x2, y2, x3, y3] = sg;
        // split at t = 0.5, approximate each half by one quadratic
        const ax = (cx + x1) / 2, ay = (cy + y1) / 2, bx = (x1 + x2) / 2, by = (y1 + y2) / 2, ex = (x2 + x3) / 2, ey = (y2 + y3) / 2;
        const fx = (ax + bx) / 2, fy = (ay + by) / 2, gx = (bx + ex) / 2, gy = (by + ey) / 2, mx = (fx + gx) / 2, my = (fy + gy) / 2;
        const q1x = (3 * (ax + fx) - (cx + mx)) / 4, q1y = (3 * (ay + fy) - (cy + my)) / 4;
        const q2x = (3 * (gx + ex) - (mx + x3)) / 4, q2y = (3 * (gy + ey) - (my + y3)) / 4;
        pts.push({ x: X(q1x), y: Y(q1y), on: 0 }, { x: X(mx), y: Y(my), on: 1 }, { x: X(q2x), y: Y(q2y), on: 0 }, { x: X(x3), y: Y(y3), on: 1 });
        cx = x3; cy = y3;
      }
      if (sg[0] !== 'Z') last = sg[0];
    }
    if (last === 'C') pts.pop(); // these contours always end their last curve on the start point
    contours.push(pts);
  }
  return { contours, adv: Math.round(o.metrics.adv * P) };
}
/* Returns vals -> {contours, adv} for one glyph; the structure never depends on vals. */
function vfGlyphEvaluator(p, spec, entry) {
  const bits = p.glyphs.get(entry.id) || emptyBits(), join = entry.def.join || {};
  if (spec.kind === 'plan') {
    const gp = vfGlyphPlan(bits, p.grid, spec.shape, p.proportional, join);
    return vals => vfEval(gp, p.grid, spec.toV(vals));
  }
  return vals => {
    const sh = Object.assign({}, spec.shape);
    spec.axes.forEach((a, i) => { sh[a.key] = vals[i]; });
    return segsToTT(discreteOutlineRaw(bits, p.grid, sh, p.proportional, join), p.grid);
  };
}

/* Fixed structure of one glyph: depends on the bitmap, grid and merge settings, never on axis values. */
function vfGlyphPlan(bits, grid, shape, proportional, join) {
  const { cols, rows } = grid;
  const occ = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && bits[r * MAXC + c] === 1;
  const mH = !!shape.merge && (shape.mergeDir === 'h' || shape.mergeDir === 'both');
  const mV = !!shape.merge && (shape.mergeDir === 'v' || shape.mergeDir === 'both');
  let cmin = Infinity, cmax = -Infinity;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (occ(c, r)) { if (c < cmin) cmin = c; if (c > cmax) cmax = c; }
  const plan = { empty: cmin === Infinity, cmin, cmax, cols, proportional, join: { l: !!join.l, r: !!join.r }, items: [], dw: isNum(shape.diagW) ? shape.diagW : 0.4 / Math.SQRT2 };
  if (plan.empty) return plan;
  const it = plan.items;
  const jr = grid.baseline - 1;
  let stubL = -1, stubR = -1;
  if ((join.l || join.r) && jr >= 0 && jr < rows) {
    let lo = -1, hi = -1;
    for (let c = 0; c < cols; c++) if (occ(c, jr)) { if (lo < 0) lo = c; hi = c; }
    if (lo >= 0) { if (join.l) stubL = lo; if (join.r) stubR = hi; }
  }
  // horizontal connection on side sx (merge or Arabic stub); vertical on side sy (+1 = up = row r-1)
  const hc = (c, r, sx) => (mH && occ(c + sx, r)) || (sx < 0 && r === jr && c === stubL) || (sx > 0 && r === jr && c === stubR);
  const vc = (c, r, sy) => mV && occ(c, r - sy);
  if (mH) for (let r = 0; r < rows; r++) for (let c = 0; c < cols;) {
    if (!occ(c, r)) { c++; continue; }
    let e = c; while (occ(e + 1, r)) e++;
    if (e > c) it.push({ k: 'hrun', r, c0: c, c1: e });
    c = e + 1;
  }
  if (mV) for (let c = 0; c < cols; c++) for (let r = 0; r < rows;) {
    if (!occ(c, r)) { r++; continue; }
    let e = r; while (occ(c, e + 1)) e++;
    if (e > r) it.push({ k: 'vrun', c, r0: r, r1: e });
    r = e + 1;
  }
  if (stubL >= 0) it.push({ k: 'stubL', r: jr, c: stubL });
  if (stubR >= 0) it.push({ k: 'stubR', r: jr, c: stubR });
  if (mH && mV) for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++)
    if (occ(c, r) && occ(c + 1, r) && occ(c, r + 1) && occ(c + 1, r + 1)) it.push({ k: 'centre', c, r });
  // corners in clockwise order: TL, TR, BR, BL as [sx, sy]
  const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!occ(c, r)) continue;
    if ((hc(c, r, -1) && hc(c, r, 1)) || (vc(c, r, 1) && vc(c, r, -1))) continue; // fully covered by runs
    it.push({ k: 'cell', c, r, round: CORNERS.map(([sx, sy]) => !(hc(c, r, sx) || vc(c, r, sy))) });
  }
  if (shape.diagonal) {
    const linked = (n1, n2) => (n1 || n2) && mH && mV;
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      if (occ(c, r) && occ(c + 1, r + 1) && !linked(occ(c + 1, r), occ(c, r + 1))) it.push({ k: 'band', ax: c, ay: -r, bx: c + 1, by: -(r + 1) });
      if (occ(c + 1, r) && occ(c, r + 1) && !linked(occ(c, r), occ(c + 1, r + 1))) it.push({ k: 'band', ax: c + 1, ay: -r, bx: c, by: -(r + 1) });
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!occ(c, r)) continue;
    for (const [sx, sy] of CORNERS)
      if (hc(c, r, sx) && vc(c, r, sy) && !occ(c + sx, r - sy)) it.push({ k: 'fillet', c, r, sx, sy });
  }
  return plan;
}

/* Evaluate a plan at axis values v = {rho, j, g, t} (cell units). Returns font-unit points. */
function vfEval(plan, grid, v) {
  const d = v.t / 2, H = (1 - v.g) / 2 + d, rad = v.rho * (1 - v.g) / 2 + d;
  let L, R;
  if (plan.empty) {
    const adv = plan.proportional ? Math.max(2, Math.round(plan.cols * 0.4)) + v.t : plan.cols + v.t;
    L = -0.5 - d; R = L + adv;
  } else if (!plan.proportional) { L = -0.5 - d; R = plan.cols - 0.5 + d; }
  else {
    L = plan.join.l ? plan.cmin - 0.5 - d : plan.cmin - 1 - d;
    R = plan.join.r ? plan.cmax + 0.5 + d : plan.cmax + 1 + d;
  }
  const P = UPM / grid.rows, yb = 0.5 - grid.baseline;
  const contours = [];
  let cur;
  const pt = (x, y, on) => cur.push({ x: Math.round((x - L) * P), y: Math.round((y - yb) * P), on });
  const begin = () => { cur = []; contours.push(cur); };
  const rect = (x0, y0, x1, y1) => { begin(); pt(x0, y0, 1); pt(x0, y1, 1); pt(x1, y1, 1); pt(x1, y0, 1); };
  for (const q of plan.items) {
    if (q.k === 'hrun') rect(q.c0, -q.r - H, q.c1, -q.r + H);
    else if (q.k === 'vrun') rect(q.c - H, -q.r1, q.c + H, -q.r0);
    else if (q.k === 'stubL') rect(L, -q.r - H, q.c, -q.r + H);
    else if (q.k === 'stubR') rect(q.c, -q.r - H, R, -q.r + H);
    else if (q.k === 'centre') rect(q.c, -(q.r + 1), q.c + 1, -q.r);
    else if (q.k === 'cell') {
      begin();
      const cx = q.c, cy = -q.r;
      // clockwise: TL, TR, BR, BL; a = incoming direction, b = outgoing direction
      const C = [[cx - H, cy + H, 0, 1, 1, 0], [cx + H, cy + H, 1, 0, 0, -1], [cx + H, cy - H, 0, -1, -1, 0], [cx - H, cy - H, -1, 0, 0, 1]];
      C.forEach(([qx, qy, ax, ay, bx, by], i) => {
        if (!q.round[i]) { pt(qx, qy, 1); return; }
        pt(qx - ax * rad, qy - ay * rad, 1);
        pt(qx - ax * rad * QK, qy - ay * rad * QK, 0);
        pt(qx + (bx - ax) * rad * QM, qy + (by - ay) * rad * QM, 1);
        pt(qx + bx * rad * QK, qy + by * rad * QK, 0);
        pt(qx + bx * rad, qy + by * rad, 1);
      });
    } else if (q.k === 'band') {
      const hw = plan.dw * (1 - v.g) + d;
      let dx = q.bx - q.ax, dy = q.by - q.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
      const nx = -dy * hw, ny = dx * hw;
      begin(); // A+n, B+n, B-n, A-n is clockwise
      pt(q.ax + nx, q.ay + ny, 1); pt(q.bx + nx, q.by + ny, 1); pt(q.bx - nx, q.by - ny, 1); pt(q.ax - nx, q.ay - ny, 1);
    } else if (q.k === 'fillet') {
      const { sx, sy } = q, vx = q.c + sx * H, vy = -q.r + sy * H, j = v.j, o = VF_OVERLAP;
      const pts = [
        [vx - sx * o, vy - sy * o, 1], [vx + sx * j, vy - sy * o, 1], [vx + sx * j, vy, 1],
        [vx + sx * j * QK, vy, 0], [vx + sx * j * QM, vy + sy * j * QM, 1], [vx, vy + sy * j * QK, 0],
        [vx, vy + sy * j, 1], [vx - sx * o, vy + sy * j, 1]
      ];
      if (sx * sy > 0) pts.reverse(); // this order is counter-clockwise when sx·sy > 0
      begin(); for (const p of pts) pt(p[0], p[1], p[2]);
    }
  }
  return { contours, adv: Math.round((R - L) * P) };
}

/* ---- table writers ---- */
function glyfSimple(contours) {
  const all = []; for (const c of contours) for (const p of c) all.push(p);
  if (!all.length) return { bytes: new Uint8Array(0), bbox: null };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of all) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const w = new BW().i16(contours.length).i16(x0).i16(y0).i16(x1).i16(y1);
  let n = -1; for (const c of contours) { n += c.length; w.u16(n); }
  w.u16(0); // no instructions
  const fl = [], xs = new BW(), ys = new BW();
  let px = 0, py = 0;
  all.forEach((p, i) => {
    let f = p.on ? 1 : 0;
    const dx = p.x - px, dy = p.y - py; px = p.x; py = p.y;
    if (dx === 0) f |= 0x10; else if (Math.abs(dx) < 256) { f |= 0x02 | (dx > 0 ? 0x10 : 0); xs.u8(Math.abs(dx)); } else xs.i16(dx);
    if (dy === 0) f |= 0x20; else if (Math.abs(dy) < 256) { f |= 0x04 | (dy > 0 ? 0x20 : 0); ys.u8(Math.abs(dy)); } else ys.i16(dy);
    if (i === 0) f |= 0x40; // OVERLAP_SIMPLE
    fl.push(f);
  });
  w.bytes(fl).bytes(xs.out()).bytes(ys.out());
  while (w.length % 4) w.u8(0);
  return { bytes: w.out(), bbox: [x0, y0, x1, y1] };
}
function packDeltas(a, w) {
  let i = 0;
  while (i < a.length) {
    if (a[i] === 0) {
      let n = 0; while (i + n < a.length && a[i + n] === 0 && n < 64) n++;
      w.u8(0x80 | (n - 1)); i += n;
    } else if (a[i] >= -128 && a[i] <= 127) {
      let n = 0;
      while (i + n < a.length && n < 64 && a[i + n] >= -128 && a[i + n] <= 127 && !(a[i + n] === 0 && a[i + n + 1] === 0)) n++;
      w.u8(n - 1); for (let k = 0; k < n; k++) w.u8(a[i + k] & 255); i += n;
    } else {
      let n = 0; while (i + n < a.length && n < 64 && (a[i + n] < -128 || a[i + n] > 127)) n++;
      w.u8(0x40 | (n - 1)); for (let k = 0; k < n; k++) w.i16(a[i + k]); i += n;
    }
  }
}
function f2dot14(v) { return Math.round(v * 16384); }
function fixed(v) { return Math.round(v * 65536) | 0; }

/* Build a variable TTF from the project. Returns {bytes, info}. */
function buildVariableTTF(p) {
  if (p.vector) throw new Error('variable fonts are available for pixel styles only; export OTF or WOFF for outline effects');
  const plan = fontPlan(p);
  const { family, ps, cmap, feats } = plan;
  const grid = p.grid, rows = grid.rows, P = UPM / rows;
  const spec = vfSpec(p);
  const axes = spec.axes;
  const NA = axes.length;
  const valueAt = n => axes.map((a, i) => n[i] >= 0 ? a.def + n[i] * (a.max - a.def) : a.def + n[i] * (a.def - a.min));
  // tuples: each axis side, plus pairwise interactions (kept only where the geometry needs them,
  // e.g. corner radius = roundness × (1 - gap))
  const zero = () => new Array(NA).fill(0);
  const sides = axes.map(a => [-1, 1].filter(s => s < 0 ? a.def > a.min : a.def < a.max));
  const tuples = [];
  axes.forEach((a, i) => sides[i].forEach(s => { const pk = zero(); pk[i] = s; tuples.push({ peak: pk, terms: [[pk, 1], [zero(), -1]] }); }));
  for (let i = 0; i < NA; i++) for (let k = i + 1; k < NA; k++) for (const si of sides[i]) for (const sk of sides[k]) {
    const pk = zero(); pk[i] = si; pk[k] = sk;
    const a = zero(); a[i] = si; const b = zero(); b[k] = sk;
    tuples.push({ peak: pk, terms: [[pk, 1], [a, -1], [b, -1], [zero(), 1]], interaction: true });
  }
  const locs = new Map();
  const locKey = n => n.join(',');
  locs.set(locKey(zero()), valueAt(zero()));
  for (const tp of tuples) for (const [n] of tp.terms) if (!locs.has(locKey(n))) locs.set(locKey(n), valueAt(n));

  // glyphs
  const glyphs = [];
  const nd = notdefBox(p, P);
  glyphs.push({ name: '.notdef', adv: nd.adv, contours: nd.polys.map(q => q.slice().reverse().map(([x, y]) => ({ x, y, on: 1 }))), evals: null });
  for (const e of plan.entries) {
    const f = vfGlyphEvaluator(p, spec, e);
    const evals = new Map();
    for (const [k, v] of locs) { const ev = f(v); if (e.def.mark) ev.adv = 0; evals.set(k, ev); }
    const def = evals.get(locKey(zero()));
    // the structure must be identical at every location
    const sig = ev => ev.contours.map(c => c.map(q => q.on).join('')).join('|');
    const s0 = sig(def);
    for (const ev of evals.values()) if (sig(ev) !== s0) throw new Error('glyph ' + e.def.label + ' changes structure across the axes');
    glyphs.push({ name: e.name, adv: def.adv, contours: def.contours, evals });
  }

  // glyf + loca + hmtx + gvar
  const glyf = new BW(), loca = new BW(), hm = new BW(), gvarData = [];
  let maxPts = 0, maxCont = 0, advMax = 0, advSum = 0, advN = 0, minLsb = Infinity, minRsb = Infinity, maxExt = 0;
  let bb = null;
  const grow = b => { if (!b) return; bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])] : b.slice(); };
  let totalTuples = 0;
  for (const g of glyphs) {
    loca.u32(glyf.length);
    const enc = glyfSimple(g.contours);
    glyf.bytes(enc.bytes);
    const lsb = enc.bbox ? enc.bbox[0] : 0;
    hm.u16(g.adv).i16(lsb);
    if (enc.bbox) { minLsb = Math.min(minLsb, lsb); minRsb = Math.min(minRsb, g.adv - enc.bbox[2]); maxExt = Math.max(maxExt, enc.bbox[2]); }
    advMax = Math.max(advMax, g.adv); if (g.adv > 0) { advSum += g.adv; advN++; }
    let np = 0; for (const c of g.contours) np += c.length;
    maxPts = Math.max(maxPts, np); maxCont = Math.max(maxCont, g.contours.length);
    if (!g.evals) { gvarData.push(new Uint8Array(0)); continue; }
    for (const ev of g.evals.values()) { // bounds over every master, for head/OS2 clipping metrics
      const e2 = glyfSimple(ev.contours); grow(e2.bbox);
      advMax = Math.max(advMax, ev.adv);
    }
    const flat = ev => { const xs = [], ys = []; for (const c of ev.contours) for (const q of c) { xs.push(q.x); ys.push(q.y); } xs.push(0, ev.adv, 0, 0); ys.push(0, 0, 0, 0); return [xs, ys]; };
    const flats = new Map(); for (const [k, ev] of g.evals) flats.set(k, flat(ev));
    const n = np + 4;
    const heads = [], bodies = [];
    for (const tp of tuples) {
      const dx = new Array(n).fill(0), dy = new Array(n).fill(0);
      for (const [loc, w] of tp.terms) { const [xs, ys] = flats.get(locKey(loc)); for (let i = 0; i < n; i++) { dx[i] += w * xs[i]; dy[i] += w * ys[i]; } }
      if (dx.every(v => v === 0) && dy.every(v => v === 0)) continue;
      if (tp.interaction && dx.every(v => Math.abs(v) <= 2) && dy.every(v => Math.abs(v) <= 2)) continue; // rounding noise only
      const b = new BW(); packDeltas(dx, b); packDeltas(dy, b);
      const body = b.out();
      const h = new BW().u16(body.length).u16(0x8000); tp.peak.forEach(v => h.i16(f2dot14(v)));
      heads.push(h.out()); bodies.push(body);
    }
    totalTuples += heads.length;
    if (!heads.length) { gvarData.push(new Uint8Array(0)); continue; }
    const hdrLen = 4 + heads.reduce((s, h) => s + h.length, 0);
    const w = new BW().u16(0x8000 | heads.length).u16(hdrLen);
    heads.forEach(h => w.bytes(h));
    w.u8(0); // shared point numbers: all points
    bodies.forEach(b => w.bytes(b));
    while (w.length % 2) w.u8(0);
    gvarData.push(w.out());
  }
  loca.u32(glyf.length);
  if (minLsb === Infinity) { minLsb = 0; minRsb = 0; }
  // gvar
  const gcount = glyphs.length, hdr = 20 + 4 * (gcount + 1);
  const gvar = new BW().u16(1).u16(0).u16(NA).u16(0).u32(hdr).u16(gcount).u16(1).u32(hdr);
  let off = 0; for (const d of gvarData) { gvar.u32(off); off += d.length; } gvar.u32(off);
  gvarData.forEach(d => gvar.bytes(d));
  // vertical metrics cover the thickest instance so nothing clips
  const tMax = spec.tMax;
  const asc = Math.round((grid.baseline + tMax / 2) * P), desc = -Math.round((rows - grid.baseline + tMax / 2) * P);
  const fbb = bb || [0, 0, 0, 0];
  const mt = markTables(p, plan, P, 0.5 - grid.baseline);
  const winAsc = Math.max(asc, fbb[3], mt.top), winDesc = Math.max(-desc, -fbb[1], -mt.bottom);
  const topOf = cp => { const gi = plan.gidById.get(gidOf(cp)); const e = gi != null && glyfSimple(glyphs[gi].contours); return e && e.bbox ? e.bbox[3] : null; };
  const capH = topOf(0x48) ?? Math.round((grid.baseline - 2) * P);
  const xH = topOf(0x78) ?? Math.round(capH * 0.7);
  const head = buildHead(fbb, 1);
  const hhea = new BW().u32(0x00010000).i16(asc).i16(desc).i16(0).u16(advMax).i16(minLsb).i16(minRsb).i16(maxExt)
    .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(gcount).out();
  const maxp = new BW().u32(0x00010000).u16(gcount).u16(maxPts).u16(maxCont).u16(0).u16(0).u16(2)
    .u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).out();
  const os2 = buildOS2({ cmap, P, avgAdv: Math.round(advN ? advSum / advN : 0), asc, desc, winAsc, winDesc, xH, capH, nLigs: plan.nLigs });
  // post v2 keeps glyph names (useful in font tools)
  const post = new BW().u32(0x00020000).u32(0).i16(-Math.round(P * 0.75)).i16(Math.round(P * 0.5))
    .u32(p.proportional ? 0 : 1).u32(0).u32(0).u32(0).u32(0).u16(gcount);
  post.u16(0); for (let i = 1; i < gcount; i++) post.u16(258 + i - 1);
  for (let i = 1; i < gcount; i++) { const nm = latin1(glyphs[i].name).slice(0, 63); post.u8(nm.length).bytes(nm); }
  // names: axes 256.., instances after
  const recs = [
    [0, 'Glyph outlines designed by the font author with Qatra.'],
    [1, family], [2, 'Regular'], [3, '1.000;UKWN;' + ps.replace(/-Regular$/, '') + '-VF;' + plan.uid], [4, family + ' Regular'],
    [5, 'Version 1.000'], [6, ps], [25, ps.replace(/-Regular$/, '')]
  ];
  axes.forEach((a, i) => recs.push([256 + i, a.name]));
  const inst = [{ name: 'Regular', id: 2, at: axes.map(a => a.def) }].concat(spec.inst);
  let nid = 256 + NA;
  for (const s of inst) if (!s.id) { s.id = nid++; recs.push([s.id, s.name]); }
  const name = buildName(recs);
  const fvar = new BW().u16(1).u16(0).u16(16).u16(2).u16(NA).u16(20).u16(inst.length).u16(4 + 4 * NA);
  axes.forEach((a, i) => fvar.tag(a.tag).u32(fixed(a.min)).u32(fixed(a.def)).u32(fixed(a.max)).u16(0).u16(256 + i));
  inst.forEach(s => { fvar.u16(s.id).u16(0); s.at.forEach(v => fvar.u32(fixed(v))); });
  const stat = new BW().u16(1).u16(1).u16(8).u16(NA).u32(20).u16(0).u32(0).u16(2);
  axes.forEach((a, i) => stat.tag(a.tag).u16(256 + i).u16(i));
  const gsub = buildGSUB(feats);
  const tables = {
    'OS/2': os2, cmap: buildCmap(cmap), fvar: fvar.out(), glyf: glyf.out(), gvar: gvar.out(), head, hhea,
    hmtx: hm.out(), loca: loca.out(), maxp, name, post: post.out(), STAT: stat.out()
  };
  if (gsub) tables.GSUB = gsub;
  tables.GDEF = mt.gdef;
  if (mt.gpos) tables.GPOS = mt.gpos;
  tables[QATRA_TAG] = projectTable(p);
  const bytes = assembleSfnt(tables, 0x00010000);
  return {
    bytes, info: {
      family, ps: ps.replace(/-Regular$/, '') + '-VF', glyphs: gcount, mapped: cmap.size, tuples: totalTuples,
      axes: axes.map(a => ({ tag: a.tag, min: a.min, def: a.def, max: a.max, clamped: a.clamped })),
      outlineIgnored: spec.outlineIgnored, style: styleOf(p.shape)
    }
  };
}
