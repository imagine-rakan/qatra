/* ===================== Geometry engine =====================
   Coordinates are in cell units, y pointing up. Cell (c, r) is centred at (c, -r).
   Pipeline: lattice primitives (cells, bridges, diagonal bands, join stubs)
   -> optional dilation (thickness) -> polygon boolean (winding based)
   -> optional erosion for outline-only mode -> corner rounding with cubic Béziers.
   Booleans run on exact straight-edged polygons, so no curve flattening is needed. */

const G_SIDE_EPS = 2e-6;   // sample distance either side of an edge piece
const G_MIN_FEATURE = 1e-4; // smaller gaps/thicknesses are treated as zero

function rectPoly(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }

/* Shift every edge of a closed polygon to its right by d and re-intersect neighbours.
   For CCW (interior-left) polygons positive d grows the shape, negative d shrinks it. */
function offsetPoly(pts, d) {
  const n = pts.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-12) continue;
    const ux = dx / L, uy = dy / L;
    lines.push({ px: a[0] + uy * d, py: a[1] - ux * d, ux, uy });
  }
  const m = lines.length, out = [];
  for (let i = 0; i < m; i++) {
    const l1 = lines[(i - 1 + m) % m], l2 = lines[i];
    const den = l1.ux * l2.uy - l1.uy * l2.ux;
    if (Math.abs(den) < 1e-9) { out.push([l2.px, l2.py]); continue; }
    const t = ((l2.px - l1.px) * l2.uy - (l2.py - l1.py) * l2.ux) / den;
    out.push([l1.px + t * l1.ux, l1.py + t * l1.uy]);
  }
  return out;
}

/* Vertex registry: merges points closer than ~2e-7 so pieces link reliably. */
class VReg {
  constructor() { this.map = new Map(); this.x = []; this.y = []; }
  id(x, y) {
    const q = 1e-7, kx = Math.round(x / q), ky = Math.round(y / q);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const list = this.map.get((kx + dx) + ',' + (ky + dy));
      if (!list) continue;
      for (const id of list) if (Math.abs(this.x[id] - x) < 2.5e-7 && Math.abs(this.y[id] - y) < 2.5e-7) return id;
    }
    const id = this.x.length;
    this.x.push(x); this.y.push(y);
    const k = kx + ',' + ky;
    const l = this.map.get(k);
    if (l) l.push(id); else this.map.set(k, [id]);
    return id;
  }
}

function splitPair(e, f) {
  const rx = e.bx - e.ax, ry = e.by - e.ay, sx = f.bx - f.ax, sy = f.by - f.ay;
  const qx = f.ax - e.ax, qy = f.ay - e.ay;
  const lr = e.len, ls = f.len;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) > 1e-10 * lr * ls) {
    const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    const et = 1e-9 / lr, eu = 1e-9 / ls;
    if (t > -et && t < 1 + et && u > -eu && u < 1 + eu) {
      if (t > et && t < 1 - et) e.ts.push(t);
      if (u > eu && u < 1 - eu) f.ts.push(u);
    }
  } else {
    const dist = Math.abs(qx * ry - qy * rx) / lr;
    if (dist < 1e-9) {
      const rr = lr * lr, ss = ls * ls;
      const t0 = (qx * rx + qy * ry) / rr, t1 = ((f.bx - e.ax) * rx + (f.by - e.ay) * ry) / rr;
      const et = 1e-9 / lr, eu = 1e-9 / ls;
      if (t0 > et && t0 < 1 - et) e.ts.push(t0);
      if (t1 > et && t1 < 1 - et) e.ts.push(t1);
      const u0 = ((e.ax - f.ax) * sx + (e.ay - f.ay) * sy) / ss, u1 = ((e.bx - f.ax) * sx + (e.by - f.ay) * sy) / ss;
      if (u0 > eu && u0 < 1 - eu) f.ts.push(u0);
      if (u1 > eu && u1 < 1 - eu) f.ts.push(u1);
    }
  }
}

/* General polygon boolean driven by per-group winding numbers.
   polys: [{pts:[[x,y]...], g:int, tag:string}]; inside(w:Int32Array) -> bool.
   Returns closed contours with interior on the left: [{x:[],y:[],tag:[]}] */
function polyBoolean(polys, ngroups, inside) {
  const E = [];
  for (const p of polys) {
    const pts = p.pts, n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (!isNum(a[0]) || !isNum(a[1]) || !isNum(b[0]) || !isNum(b[1])) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-9) continue;
      E.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], len, g: p.g, tag: p.tag, ts: [0, 1],
        x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
    }
  }
  if (!E.length) return [];
  // sweep for intersections
  const order = E.map((e, i) => i).sort((i, j) => E[i].x0 - E[j].x0);
  for (let a = 0; a < order.length; a++) {
    const e = E[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const f = E[order[b]];
      if (f.x0 > e.x1 + 1e-9) break;
      if (f.y0 > e.y1 + 1e-9 || f.y1 < e.y0 - 1e-9) continue;
      splitPair(e, f);
    }
  }
  // y buckets of original edges for winding queries
  let minY = Infinity, maxY = -Infinity;
  for (const e of E) { if (e.y0 < minY) minY = e.y0; if (e.y1 > maxY) maxY = e.y1; }
  const BH = 0.25, nb = Math.max(1, Math.ceil((maxY - minY) / BH) + 1);
  const buckets = Array.from({ length: nb }, () => []);
  for (const e of E) {
    if (e.y1 - e.y0 < 1e-15) continue; // horizontal edges never cross a horizontal ray
    const b0 = Math.floor((e.y0 - minY) / BH), b1 = Math.floor((e.y1 - minY) / BH);
    for (let b = Math.max(0, b0); b <= Math.min(nb - 1, b1); b++) buckets[b].push(e);
  }
  const w = new Int32Array(ngroups);
  function winding(px, py) {
    w.fill(0);
    const bi = Math.floor((py - minY) / BH);
    if (bi < 0 || bi >= nb) return w;
    for (const e of buckets[bi]) {
      if ((e.ay <= py) === (e.by <= py)) continue;
      const x = e.ax + (py - e.ay) * (e.bx - e.ax) / (e.by - e.ay);
      if (x > px) w[e.g] += e.by > e.ay ? 1 : -1;
    }
    return w;
  }
  // pieces
  const V = new VReg();
  const seen = new Set();
  const kept = [];
  for (const e of E) {
    const ts = e.ts.sort((a, b) => a - b);
    const rx = e.bx - e.ax, ry = e.by - e.ay;
    let prevId = V.id(e.ax, e.ay), prevT = 0;
    for (let k = 1; k < ts.length; k++) {
      const t = ts[k];
      if (t - prevT < 1e-12 && k < ts.length - 1) continue;
      const id = k === ts.length - 1 ? V.id(e.bx, e.by) : V.id(e.ax + rx * t, e.ay + ry * t);
      if (id !== prevId) {
        const key = prevId < id ? prevId + '_' + id : id + '_' + prevId;
        if (!seen.has(key)) {
          seen.add(key);
          const x0 = V.x[prevId], y0 = V.y[prevId], x1 = V.x[id], y1 = V.y[id];
          const L = Math.hypot(x1 - x0, y1 - y0);
          if (L > 1e-9) {
            const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
            const nx = -(y1 - y0) / L * G_SIDE_EPS, ny = (x1 - x0) / L * G_SIDE_EPS;
            const inL = inside(winding(mx + nx, my + ny));
            const inR = inside(winding(mx - nx, my - ny));
            if (inL && !inR) kept.push({ a: prevId, b: id, tag: e.tag });
            else if (inR && !inL) kept.push({ a: id, b: prevId, tag: e.tag });
          }
        }
      }
      prevId = id; prevT = t;
    }
  }
  // link pieces into loops, preferring the sharpest left turn at shared vertices
  const out = new Map();
  kept.forEach((p, i) => { const l = out.get(p.a); if (l) l.push(i); else out.set(p.a, [i]); });
  const used = new Uint8Array(kept.length);
  const contours = [];
  for (let s = 0; s < kept.length; s++) {
    if (used[s]) continue;
    const loop = [];
    let cur = s, ok = false, guard = 0;
    while (guard++ < kept.length + 2) {
      used[cur] = 1;
      const p = kept[cur];
      loop.push(p);
      if (p.b === kept[s].a) { ok = true; break; }
      const cand = (out.get(p.b) || []).filter(i => !used[i]);
      if (!cand.length) break;
      let best = cand[0];
      if (cand.length > 1) {
        const dx = V.x[p.b] - V.x[p.a], dy = V.y[p.b] - V.y[p.a];
        let bestA = -Infinity;
        for (const i of cand) {
          const q = kept[i];
          const ex = V.x[q.b] - V.x[q.a], ey = V.y[q.b] - V.y[q.a];
          let ang = Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey);
          if (ang > Math.PI - 1e-9) ang = -Math.PI;
          if (ang > bestA) { bestA = ang; best = i; }
        }
      }
      cur = best;
    }
    if (!ok || loop.length < 3) continue;
    const C = { x: loop.map(p => V.x[p.a]), y: loop.map(p => V.y[p.a]), tag: loop.map(p => p.tag) };
    const S = simplifyContour(C);
    if (S) contours.push(S);
  }
  return contours;
}

function contourArea(C) {
  let a = 0; const n = C.x.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += C.x[i] * C.y[j] - C.x[j] * C.y[i]; }
  return a / 2;
}

function simplifyContour(C) {
  let x = C.x.slice(), y = C.y.slice(), tag = C.tag.slice();
  let changed = true;
  while (changed && x.length >= 3) {
    changed = false;
    const n = x.length;
    for (let i = 0; i < n; i++) {
      const p = (i - 1 + n) % n, q = (i + 1) % n;
      const ax = x[i] - x[p], ay = y[i] - y[p], bx = x[q] - x[i], by = y[q] - y[i];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      const tiny = la < 1e-9;
      const collinear = !tiny && lb > 1e-9 && Math.abs(ax * by - ay * bx) < 1e-9 * la * lb && (ax * bx + ay * by) > 0 && tag[p] === tag[i];
      if (tiny || collinear) {
        x.splice(i, 1); y.splice(i, 1); tag.splice(i, 1);
        changed = true; break;
      }
    }
  }
  if (x.length < 3) return null;
  const S = { x, y, tag };
  if (Math.abs(contourArea(S)) < 1e-9) return null;
  return S;
}

/* Round every vertex of a contour. radiusFn(convex, tagIn, tagOut) gives the wanted radius;
   tangent lengths are scaled so neighbouring corners never overlap on an edge. */
function roundContour(C, radiusFn) {
  const n = C.x.length, X = C.x, Y = C.y;
  const ux = new Float64Array(n), uy = new Float64Array(n), len = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = X[j] - X[i], dy = Y[j] - Y[i], L = Math.hypot(dx, dy);
    len[i] = L; ux[i] = L ? dx / L : 0; uy[i] = L ? dy / L : 0;
  }
  const T = new Float64Array(n), TH = new Float64Array(n), CV = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = (i - 1 + n) % n;
    const cr = ux[p] * uy[i] - uy[p] * ux[i], dt = ux[p] * ux[i] + uy[p] * uy[i];
    const th = Math.atan2(Math.abs(cr), dt);
    TH[i] = th; CV[i] = cr > 0 ? 1 : 0;
    if (th < 1e-6 || th > Math.PI - 1e-3) { T[i] = 0; continue; }
    const r = Math.max(0, radiusFn(cr > 0, C.tag[p], C.tag[i]));
    T[i] = isNum(r) ? r * Math.tan(th / 2) : 0;
  }
  const f = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, s = T[i] + T[j];
    f[i] = s > len[i] ? len[i] / s : 1;
  }
  for (let i = 0; i < n; i++) T[i] *= Math.min(f[(i - 1 + n) % n], f[i]);
  const segs = [];
  const q0x = X[0] + ux[0] * T[0], q0y = Y[0] + uy[0] * T[0];
  segs.push(['M', q0x, q0y]);
  let cx = q0x, cy = q0y;
  for (let k = 1; k <= n; k++) {
    const i = k % n, p = (i - 1 + n) % n;
    const ax = ux[p], ay = uy[p], bx = ux[i], by = uy[i];
    const t = T[i];
    const Px = X[i] - ax * t, Py = Y[i] - ay * t;
    if (Math.hypot(Px - cx, Py - cy) > 1e-9) segs.push(['L', Px, Py]);
    if (t > 1e-9) {
      const th = TH[i], r = t / Math.tan(th / 2);
      const Qx = X[i] + bx * t, Qy = Y[i] + by * t;
      if (th <= Math.PI / 2 + 1e-6) {
        const kk = 4 / 3 * Math.tan(th / 4) * r;
        segs.push(['C', Px + ax * kk, Py + ay * kk, Qx - bx * kk, Qy - by * kk, Qx, Qy]);
      } else {
        const nx = CV[i] ? -ay : ay, ny = CV[i] ? ax : -ax;
        const ccx = Px + nx * r, ccy = Py + ny * r;
        let mx = X[i] - ccx, my = Y[i] - ccy; const ml = Math.hypot(mx, my) || 1;
        mx = ccx + mx / ml * r; my = ccy + my / ml * r;
        let wx = ax + bx, wy = ay + by; const wl = Math.hypot(wx, wy) || 1; wx /= wl; wy /= wl;
        const kk = 4 / 3 * Math.tan(th / 8) * r;
        segs.push(['C', Px + ax * kk, Py + ay * kk, mx - wx * kk, my - wy * kk, mx, my]);
        segs.push(['C', mx + wx * kk, my + wy * kk, Qx - bx * kk, Qy - by * kk, Qx, Qy]);
      }
      cx = Qx; cy = Qy;
    } else { cx = Px; cy = Py; }
  }
  segs.push(['Z']);
  for (const s of segs) for (let k = 1; k < s.length; k++) if (!isNum(s[k])) return null;
  return segs;
}

/* ---- per-glyph construction ---- */
function shapeParams(shape, grid) {
  const g = shape.gap / 100 < G_MIN_FEATURE ? 0 : Math.min(shape.gap / 100, 0.99);
  const s = 1 - g;
  let t = shape.thickness / 100; if (t < G_MIN_FEATURE) t = 0;
  const mergeH = shape.merge && (shape.mergeDir === 'h' || shape.mergeDir === 'both');
  const mergeV = shape.merge && (shape.mergeDir === 'v' || shape.mergeDir === 'both');
  const anyMerge = mergeH || mergeV || shape.diagonal;
  return {
    g, s, t, d: t / 2,
    rp: Math.max(0, shape.roundness / 100) * s / 2,
    rj: anyMerge ? Math.max(0, shape.join / 100) : 0,
    mergeH, mergeV, diag: !!shape.diagonal, dw: isNum(shape.diagW) ? shape.diagW : 0.4 / Math.SQRT2,
    outline: !!shape.outline && t > 0,
    cols: grid.cols, rows: grid.rows, joinRow: grid.baseline - 1
  };
}

function buildPrimitives(bits, P, join, M) {
  const { cols, rows, s, g } = P, hs = s / 2;
  const occ = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && bits[r * MAXC + c] === 1;
  const prims = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!occ(c, r)) continue;
    prims.push(rectPoly(c - hs, -r - hs, c + hs, -r + hs));
    if (g > 0) {
      if (P.mergeH && occ(c + 1, r)) prims.push(rectPoly(c + hs, -r - hs, c + 1 - hs, -r + hs));
      if (P.mergeV && occ(c, r + 1)) prims.push(rectPoly(c - hs, -(r + 1) + hs, c + hs, -r - hs));
      if (P.mergeH && P.mergeV && occ(c + 1, r) && occ(c, r + 1) && occ(c + 1, r + 1))
        prims.push(rectPoly(c + hs, -(r + 1) + hs, c + 1 - hs, -r - hs));
    }
  }
  if (P.diag) {
    const h = P.dw * s;
    const band = (ax, ay, bx, by) => {
      let dx = bx - ax, dy = by - ay; const L = Math.hypot(dx, dy); dx /= L; dy /= L;
      const nx = -dy * h, ny = dx * h;
      prims.push([[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]]);
    };
    const linked = (n1, n2) => (n1 || n2) && (g === 0 || (P.mergeH && P.mergeV));
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      if (occ(c, r) && occ(c + 1, r + 1) && !linked(occ(c + 1, r), occ(c, r + 1))) band(c, -r, c + 1, -(r + 1));
      if (occ(c + 1, r) && occ(c, r + 1) && !linked(occ(c, r), occ(c + 1, r + 1))) band(c + 1, -r, c, -(r + 1));
    }
  }
  // Arabic joining stubs reach (and pass) the advance boundary; the clip slab trims them flat.
  const jr = P.joinRow;
  if ((join.l || join.r) && jr >= 0 && jr < rows) {
    let lo = -1, hi = -1;
    for (let c = 0; c < cols; c++) if (occ(c, jr)) { if (lo < 0) lo = c; hi = c; }
    if (lo >= 0) {
      const ext = 1 + P.t;
      if (join.l) prims.push(rectPoly(M.L + P.d - ext, -jr - hs, lo - hs, -jr + hs));
      if (join.r) prims.push(rectPoly(hi + hs, -jr - hs, M.R - P.d + ext, -jr + hs));
    }
  }
  return prims;
}

/* Advance metrics in cell units. L/R are the left/right advance boundaries in cell x. */
function glyphMetricsRaw(bits, grid, shape, proportional, join) {
  shape = effectiveShape(shape);
  const t = Math.max(0, shape.thickness / 100 < G_MIN_FEATURE ? 0 : shape.thickness / 100);
  const { cols, rows } = grid;
  let cmin = Infinity, cmax = -Infinity;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (bits[r * MAXC + c]) { if (c < cmin) cmin = c; if (c > cmax) cmax = c; }
  if (cmin === Infinity) {
    const adv = proportional ? Math.max(2, Math.round(cols * 0.4)) + t : cols + t;
    return { L: -0.5 - t / 2, R: -0.5 - t / 2 + adv, adv, empty: true, cmin: 0, cmax: -1 };
  }
  let L, R;
  if (!proportional) { L = -0.5 - t / 2; R = cols - 0.5 + t / 2; }
  else {
    L = join.l ? cmin - 0.5 - t / 2 : cmin - 1 - t / 2;
    R = join.r ? cmax + 0.5 + t / 2 : cmax + 1 + t / 2;
  }
  return { L, R, adv: R - L, empty: false, cmin, cmax };
}

function glyphOutlineRaw(bits, grid, shape, proportional, join) {
  if (DISCRETE_STYLES.has(styleOf(shape)) || isSeparatePixels(shape)) return discreteOutlineRaw(bits, grid, shape, proportional, join);
  shape = effectiveShape(shape);
  const P = shapeParams(shape, grid);
  const M = glyphMetricsRaw(bits, grid, shape, proportional, join);
  const result = { contours: [], metrics: M, bbox: null, bad: 0 };
  if (M.empty) return result;
  const prims = buildPrimitives(bits, P, join, M);
  if (!prims.length) return result;
  const hasClip = !!(join.l || join.r);
  const polys = [];
  for (const p of prims) polys.push({ pts: P.d > 0 ? offsetPoly(p, P.d) : p, g: 0, tag: 'body' });
  if (hasClip) {
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const p of polys) for (const q of p.pts) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }
    const cl = join.l ? M.L : x0 - 1, cr = join.r ? M.R : x1 + 1;
    polys.push({ pts: rectPoly(cl, y0 - 1, cr, y1 + 1), g: 1, tag: 'clip' });
  }
  let contours;
  if (P.outline) {
    const base = polyBoolean(prims.map(p => ({ pts: p, g: 0, tag: 'body' })), 1, w => w[0] > 0);
    for (const C of base) {
      const pts = C.x.map((x, i) => [x, C.y[i]]);
      polys.push({ pts: offsetPoly(pts, -P.d), g: 2, tag: 'inner' });
    }
    contours = polyBoolean(polys, 3, w => w[0] > 0 && w[2] <= 0 && (!hasClip || w[1] > 0));
  } else {
    contours = polyBoolean(polys, 2, w => w[0] > 0 && (!hasClip || w[1] > 0));
  }
  const { rp, rj, d } = P;
  const radius = (convex, a, b) => {
    if (a === 'clip' || b === 'clip') return 0;
    if (a === 'body' && b === 'body') return convex ? rp + d : Math.max(rj - d, 0);
    if (a === 'inner' && b === 'inner') return convex ? rj + d : Math.max(rp - d, 0);
    return 0;
  };
  for (const C of contours) {
    const segs = roundContour(C, radius);
    if (segs) result.contours.push(segs); else result.bad++;
  }
  result.bbox = segsBBox(result.contours);
  return result;
}

/* exact bounds of lines and cubic curves */
function segsBBox(contours) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const segs of contours) {
    let px = 0, py = 0;
    for (const s of segs) {
      if (s[0] === 'M' || s[0] === 'L') { add(s[1], s[2]); px = s[1]; py = s[2]; }
      else if (s[0] === 'C') {
        add(s[5], s[6]);
        cubicExtrema(px, s[1], s[3], s[5]).forEach(t => add(cubicAt(px, s[1], s[3], s[5], t), cubicAt(py, s[2], s[4], s[6], t)));
        cubicExtrema(py, s[2], s[4], s[6]).forEach(t => add(cubicAt(px, s[1], s[3], s[5], t), cubicAt(py, s[2], s[4], s[6], t)));
        px = s[5]; py = s[6];
      }
    }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}
function cubicAt(a, b, c, d, t) { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }
function cubicExtrema(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a, out = [];
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) out.push(-C / B); }
  else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) { const sq = Math.sqrt(disc); out.push((-B + sq) / (2 * A), (-B - sq) / (2 * A)); }
  }
  return out.filter(t => t > 0 && t < 1);
}

/* SVG path data; maps cell coords (x, y-up) to (x - ox) * k, (oy - y) * k */
function segsToD(contours, ox, oy, k, prec) {
  const p = prec == null ? 3 : prec;
  const f = v => { const s = (+v.toFixed(p)).toString(); return s === '-0' ? '0' : s; };
  let d = '';
  for (const segs of contours) for (const s of segs) {
    if (s[0] === 'Z') d += 'Z';
    else if (s[0] === 'C') d += 'C' + f((s[1] - ox) * k) + ' ' + f((oy - s[2]) * k) + ' ' + f((s[3] - ox) * k) + ' ' + f((oy - s[4]) * k) + ' ' + f((s[5] - ox) * k) + ' ' + f((oy - s[6]) * k);
    else d += s[0] + f((s[1] - ox) * k) + ' ' + f((oy - s[2]) * k);
  }
  return d;
}
