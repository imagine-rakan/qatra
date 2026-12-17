/* ===================== Outline mode: an uploaded font's own shapes, with effects ===================== */
/* Glyph shapes are kept in font units (UPM 1000; x from the glyph's left advance edge, y up from the
   baseline). Arabic joining forms are traced with a tatweel stub past each joining edge, so effects
   that follow the contour (outline, inline, shadow gap) stay open across a join; the stub is cut away
   exactly at the advance edge at the end.
   Corner rounding works on the contours themselves. Outline, inline, stripes and shadows work on a
   signed distance field (exact near the contour, nearest-point propagation elsewhere) whose zero
   line is traced back into contours. */

const VEC_TRACE_EM = 500;   // canvas pixels per em when tracing a source font
const VEC_FIELD_U = 4;      // font units per distance-field sample
const VEC_JOIN_OVERLAP = 1; // joined shapes and background lines reach this far past the advance edge
const EFFECT_FILLS = ['solid', 'outline', 'inline', 'stripes', 'double', 'dots', 'diagonal', 'tiles', 'strip', 'taper', 'topo', 'dither', 'echo', 'glitch', 'wavy', 'dashed'];
const EFFECT_PSHAPES = ['square', 'circle', 'diamond', 'plus', 'capsule', 'oval', 'conic', 'reverse', 'bulge', 'pinch', 'double', 'wave', 'beaded', 'stepped', 'organic'];
const EFFECT_TPROFS = ['flat', 'capsule', 'oval', 'conic', 'reverse', 'bulge', 'pinch', 'double', 'wave', 'beaded', 'stepped', 'organic'];
const EFFECT_SHADOWS = ['none', 'drop', 'extrude', 'halo', 'hatch', 'fade'];
const EFFECT_BACKDROPS = ['none', 'lines', 'dots', 'tag'];
const EFFECT_DEFAULTS = { round: 0, fill: 'solid', line: 40, space: 70, shadow: 'none', angle: 45, length: 80, sgap: 0,
  backdrop: 'none', bcount: 5, bspace: 90, bwidth: 14, bstart: 20, bcut: true, bfit: true, dsize: 26, dspace: 64, bpad: 40,
  pshape: 'square', psize: 40, pspace: 70, pangle: 0, pgrad: false, gmin: 20, gangle: 0, tprof: 'flat',
  ecount: 3, dcell: 20, gslice: 60, gamp: 40, wamp: 25, wlen: 160, dlen: 60, dgap: 30, sfade: 50, sspace: 40 };
const EFFECT_LIMITS = {
  round: { min: 0, max: 200, slider: [0, 120], step: 1, unit: 'u', def: 0, label: 'Corner radius' },
  line: { min: 2, max: 300, slider: [4, 150], step: 1, unit: 'u', def: 40, label: 'Line width' },
  space: { min: 4, max: 400, slider: [10, 220], step: 1, unit: 'u', def: 70, label: 'Spacing' },
  length: { min: 0, max: 400, slider: [0, 250], step: 1, unit: 'u', def: 80, label: 'Shadow length' },
  sgap: { min: 0, max: 100, slider: [0, 60], step: 1, unit: 'u', def: 0, label: 'Shadow gap' },
  bcount: { min: 1, max: 40, slider: [1, 12], step: 1, unit: '', def: 5, label: 'Number of lines' },
  bspace: { min: 4, max: 600, slider: [20, 220], step: 1, unit: 'u', def: 90, label: 'Line spacing' },
  bwidth: { min: 1, max: 200, slider: [2, 60], step: 1, unit: 'u', def: 14, label: 'Line thickness' },
  bstart: { min: -800, max: 1500, slider: [-300, 800], step: 1, unit: 'u', def: 20, label: 'Lowest line height' },
  dsize: { min: 4, max: 300, slider: [6, 120], step: 1, unit: 'u', def: 26, label: 'Dot size' },
  dspace: { min: 10, max: 600, slider: [20, 240], step: 1, unit: 'u', def: 64, label: 'Dot spacing' },
  bpad: { min: 0, max: 400, slider: [0, 200], step: 1, unit: 'u', def: 40, label: 'Tag margin' },
  psize: { min: 10, max: 300, slider: [10, 160], step: 1, unit: 'u', def: 40, label: 'Pixel size' },
  pspace: { min: 10, max: 600, slider: [20, 240], step: 1, unit: 'u', def: 70, label: 'Pixel spacing' },
  pangle: { min: -180, max: 180, slider: [-180, 180], step: 1, unit: '°', def: 0, label: 'Pixel angle' },
  gmin: { min: 0, max: 100, slider: [0, 100], step: 1, unit: '%', def: 20, label: 'Smallest pixel' },
  gangle: { min: -180, max: 180, slider: [-180, 180], step: 1, unit: '°', def: 0, label: 'Gradient angle' },
  ecount: { min: 1, max: 12, slider: [1, 8], step: 1, unit: '', def: 3, label: 'Echo count' },
  dcell: { min: 8, max: 200, slider: [8, 60], step: 1, unit: 'u', def: 20, label: 'Dither cell' },
  gslice: { min: 8, max: 400, slider: [20, 160], step: 1, unit: 'u', def: 60, label: 'Glitch band' },
  gamp: { min: 0, max: 300, slider: [0, 120], step: 1, unit: 'u', def: 40, label: 'Glitch shift' },
  wamp: { min: 0, max: 200, slider: [0, 80], step: 1, unit: 'u', def: 25, label: 'Wave height' },
  wlen: { min: 20, max: 1000, slider: [60, 400], step: 1, unit: 'u', def: 160, label: 'Wave length' },
  dlen: { min: 4, max: 600, slider: [20, 200], step: 1, unit: 'u', def: 60, label: 'Dash length' },
  dgap: { min: 2, max: 400, slider: [10, 120], step: 1, unit: 'u', def: 30, label: 'Dash gap' },
  sfade: { min: 0, max: 100, slider: [0, 100], step: 1, unit: '%', def: 50, label: 'Shadow fade' },
  sspace: { min: 10, max: 200, slider: [12, 100], step: 1, unit: 'u', def: 40, label: 'Shadow line spacing' }
};
Object.assign(LIMITS, EFFECT_LIMITS);

/* ---- iso-contours: loops of f = 0 on a W×H sample grid (f < 0 inside; outside the grid is outside) ---- */
function isoLoops(f, W, H) {
  const W2 = W + 2, N = W2 * (H + 2) * 2;
  const nxt = new Int32Array(N).fill(-1), px = new Float64Array(N), py = new Float64Array(N), got = new Uint8Array(N);
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H) ? 1 : f[j * W + i];
  const kH = (i, j) => ((j + 1) * W2 + (i + 1)) * 2, kV = (i, j) => ((j + 1) * W2 + (i + 1)) * 2 + 1;
  const ci = [0, 1, 1, 0], cj = [0, 0, 1, 1];
  const v = [0, 0, 0, 0], ks = [0, 0, 0, 0], E = [], Eo = [];
  for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
    v[0] = at(i, j); v[1] = at(i + 1, j); v[2] = at(i + 1, j + 1); v[3] = at(i, j + 1);
    const n0 = v[0] < 0, n1 = v[1] < 0, n2 = v[2] < 0, n3 = v[3] < 0;
    if (n0 === n1 && n1 === n2 && n2 === n3) continue;
    ks[0] = kH(i, j); ks[1] = kV(i + 1, j); ks[2] = kH(i, j + 1); ks[3] = kV(i, j);
    E.length = 0; Eo.length = 0;
    for (let e = 0; e < 4; e++) {
      const a = e, b = (e + 1) & 3, na = v[a] < 0, nb = v[b] < 0;
      if (na === nb) continue;
      const k = ks[e];
      if (!got[k]) {
        const t = v[a] / (v[a] - v[b]);
        px[k] = i + ci[a] + (ci[b] - ci[a]) * t; py[k] = j + cj[a] + (cj[b] - cj[a]) * t; got[k] = 1;
      }
      E.push(k); Eo.push(na); // na: crossing goes from inside to outside when walking clockwise
    }
    if (E.length === 2) { if (Eo[0]) nxt[E[0]] = E[1]; else nxt[E[1]] = E[0]; }
    else {
      const inside = (v[0] + v[1] + v[2] + v[3]) < 0;
      for (let m = 0; m < 4; m++) if (Eo[m]) nxt[E[m]] = E[inside ? (m + 1) & 3 : (m + 3) & 3];
    }
  }
  const loops = [], seen = new Uint8Array(N);
  for (let k0 = 0; k0 < N; k0++) {
    if (nxt[k0] < 0 || seen[k0]) continue;
    const loop = [];
    let k = k0;
    while (k >= 0 && !seen[k]) { seen[k] = 1; loop.push([px[k], py[k]]); k = nxt[k]; }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/* ---- polylines ---- */
function loopArea(L) { let a = 0; for (let i = 0, n = L.length; i < n; i++) { const p = L[i], q = L[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function rdpOpen(pts, tol) {
  const n = pts.length; if (n < 3) return pts.slice();
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st = [[0, n - 1]], t2 = tol * tol;
  while (st.length) {
    const [a, b] = st.pop();
    const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L2 = dx * dx + dy * dy;
    let best = -1, bd = t2;
    for (let i = a + 1; i < b; i++) {
      const qx = pts[i][0] - ax, qy = pts[i][1] - ay;
      let d;
      if (L2 < 1e-18) d = qx * qx + qy * qy;
      else { const c = qx * dy - qy * dx; d = c * c / L2; }
      if (d > bd) { bd = d; best = i; }
    }
    if (best > 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function rdpClosed(pts, tol) {
  const n = pts.length; if (n < 4) return pts.slice();
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const a = rdpOpen(pts.slice(0, far + 1), tol), b = rdpOpen(pts.slice(far).concat([pts[0]]), tol);
  return a.slice(0, -1).concat(b.slice(0, -1));
}
/* outer contours clockwise (y up), holes counter-clockwise; loops from one source share a winding sense */
function orientLoops(loops) {
  let big = null, ba = 0;
  for (const L of loops) { const a = loopArea(L); if (Math.abs(a) > Math.abs(ba)) { ba = a; big = L; } }
  if (big && ba > 0) for (const L of loops) L.reverse();
  return loops;
}

/* ---- corner rounding on a closed polyline: sharp corners become circular arcs (cubic) ---- */
function roundLoopSegs(pts, r) {
  const n = pts.length;
  const lineSegs = () => pts.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]).concat([['Z']]);
  if (n < 3 || !(r > 0)) return lineSegs();
  const sx = new Float64Array(n), sy = new Float64Array(n), sl = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = pts[(i + 1) % n], p = pts[i], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    sl[i] = l; sx[i] = l ? dx / l : 0; sy[i] = l ? dy / l : 0;
  }
  const turn = i => { const a = (i + n - 1) % n; return Math.atan2(sx[a] * sy[i] - sy[a] * sx[i], sx[a] * sx[i] + sy[a] * sy[i]); };
  const SHORT = 3.5, MINT = 0.09, CORNER = 0.42;
  let s = -1;
  for (let i = 0; i < n; i++) if (sl[(i + n - 1) % n] >= SHORT || Math.abs(turn(i)) < MINT) { s = i; break; }
  if (s < 0) return lineSegs();
  const groups = [];
  for (let i = 0; i < n;) {
    const v = (s + i) % n, t = turn(v);
    if (Math.abs(t) < MINT) { i++; continue; }
    let j = i, sum = t;
    while (j + 1 < n && sl[(s + j) % n] < SHORT) {
      const t2 = turn((s + j + 1) % n);
      if (Math.sign(t2) !== Math.sign(t) || Math.abs(t2) < MINT) break;
      j++; sum += t2;
    }
    if (Math.abs(sum) >= CORNER && Math.abs(sum) < Math.PI * 0.97) groups.push({ ia: i, ib: j });
    i = j + 1;
  }
  if (!groups.length) return lineSegs();
  const isEnd = new Uint8Array(n), isStart = new Uint8Array(n);
  for (const g of groups) { isStart[(s + g.ia) % n] = 1; isEnd[(s + g.ib) % n] = 1; }
  const arcs = new Map();
  for (const g of groups) {
    const a = (s + g.ia) % n, b = (s + g.ib) % n, pin = (a + n - 1) % n, nout = (b + 1) % n;
    const dix = sx[pin], diy = sy[pin], dox = sx[b], doy = sy[b];
    const cr = dix * doy - diy * dox, th = Math.abs(Math.atan2(cr, dix * dox + diy * doy));
    if (th < CORNER || Math.abs(cr) < 1e-9) continue;
    // corner point V: intersection of the incoming and outgoing lines
    let V;
    if (a === b) V = pts[a];
    else {
      const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
      const u = ((bx - ax) * doy - (by - ay) * dox) / cr;
      V = [ax + dix * u, ay + diy * u];
    }
    const tan2 = Math.tan(th / 2);
    const availIn = Math.hypot(V[0] - pts[pin][0], V[1] - pts[pin][1]) * (isEnd[pin] ? 0.5 : 0.95);
    const availOut = Math.hypot(V[0] - pts[nout][0], V[1] - pts[nout][1]) * (isStart[nout] ? 0.5 : 0.95);
    const t = Math.min(r * tan2, availIn, availOut);
    if (!(t > 0.05)) continue;
    const rr = t / tan2, hh = 4 / 3 * Math.tan(th / 4) * rr;
    const T1 = [V[0] - dix * t, V[1] - diy * t], T2 = [V[0] + dox * t, V[1] + doy * t];
    arcs.set(g.ia, { ib: g.ib, T1, T2, C1: [T1[0] + dix * hh, T1[1] + diy * hh], C2: [T2[0] - dox * hh, T2[1] - doy * hh] });
  }
  const out = [];
  const put = (cmd, ...xy) => out.push(out.length ? [cmd, ...xy] : ['M', xy[xy.length - 2], xy[xy.length - 1]]);
  for (let i = 0; i < n;) {
    const A = arcs.get(i);
    if (A) {
      put('L', A.T1[0], A.T1[1]);
      out.push(['C', A.C1[0], A.C1[1], A.C2[0], A.C2[1], A.T2[0], A.T2[1]]);
      i = A.ib + 1;
    } else { const q = pts[(s + i) % n]; put('L', q[0], q[1]); i++; }
  }
  out.push(['Z']);
  return out;
}
/* segments (M/L/C/Z) -> closed polyline */
function flattenSegs(segs) {
  const pts = [];
  let cx = 0, cy = 0;
  for (const s of segs) {
    if (s[0] === 'M' || s[0] === 'L') { pts.push([s[1], s[2]]); cx = s[1]; cy = s[2]; }
    else if (s[0] === 'C') {
      const len = Math.hypot(s[5] - cx, s[6] - cy) + Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[5], s[4] - s[6]);
      const N = clamp(Math.ceil(len / 6), 2, 24);
      for (let k = 1; k <= N; k++) { const t = k / N; pts.push([cubicAt(cx, s[1], s[3], s[5], t), cubicAt(cy, s[2], s[4], s[6], t)]); }
      cx = s[5]; cy = s[6];
    }
  }
  if (pts.length > 1) { const a = pts[0], b = pts[pts.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) pts.pop(); }
  return pts;
}
/* clip closed polylines to xmin <= x <= xmax (either bound may be null) */
function clipLoopX(pts, xmin, xmax) {
  let P = pts;
  const cut = (inside, xc) => {
    const out = [];
    for (let i = 0, n = P.length; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], ia = inside(a[0]), ib = inside(b[0]);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (xc - a[0]) / (b[0] - a[0]); out.push([xc, a[1] + (b[1] - a[1]) * t]); }
    }
    P = out;
  };
  if (xmin != null) cut(x => x >= xmin, xmin);
  if (xmax != null && P.length) cut(x => x <= xmax, xmax);
  return P.length >= 3 ? P : null;
}

/* ---- signed distance field of closed polylines (font units) ---- */
/* dash (optional): {len, gap, out} also fills out with the distance to the nearest dash along the edge, the dashes
   spread evenly round each contour */
function distanceField(loops, x0, y0, s, W, H, dash) {
  const N = W * H, inside = new Uint8Array(N);
  // nonzero fill at sample points, row by row
  const edges = [];
  for (const L of loops) for (let i = 0, n = L.length; i < n; i++) {
    const a = L[i], b = L[(i + 1) % n];
    if (a[1] !== b[1]) edges.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1], 1] : [b[0], b[1], a[0], a[1], -1]);
  }
  const xs = [];
  for (let j = 0; j < H; j++) {
    const Y = y0 + j * s;
    xs.length = 0;
    for (const e of edges) if (Y >= e[1] && Y < e[3]) xs.push([e[0] + (e[2] - e[0]) * (Y - e[1]) / (e[3] - e[1]), e[4]]);
    if (!xs.length) continue;
    xs.sort((p, q) => p[0] - q[0]);
    let w = 0;
    for (let k = 0; k < xs.length - 1; k++) {
      w += xs[k][1];
      if (!w) continue;
      const i0 = Math.max(0, Math.ceil((xs[k][0] - x0) / s)), i1 = Math.min(W - 1, Math.ceil((xs[k + 1][0] - x0) / s) - 1);
      for (let i = i0; i <= i1; i++) inside[j * W + i] = 1;
    }
  }
  // exact nearest points within ~2 samples of every edge
  const d = new Float64Array(N).fill(Infinity), nx = new Float64Array(N), ny = new Float64Array(N);
  const R = 2 * s, da = dash ? dash.out : null;
  for (const L of loops) {
   let T = 0, per = 1, half = 0, run = 0;
   if (da) {
     for (let k = 0, n = L.length; k < n; k++) T += Math.hypot(L[(k + 1) % n][0] - L[k][0], L[(k + 1) % n][1] - L[k][1]);
     per = (T || 1) / Math.max(1, Math.round(T / (dash.len + dash.gap)));
     half = per * dash.len / (dash.len + dash.gap) / 2;
   }
   for (let k = 0, n = L.length; k < n; k++) {
    const a = L[k], b = L[(k + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], e2 = ex * ex + ey * ey, el = da ? Math.sqrt(e2) : 0;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - R - x0) / s)), i1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + R - x0) / s));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - R - y0) / s)), j1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + R - y0) / s));
    for (let j = j0; j <= j1; j++) {
      const Y = y0 + j * s;
      for (let i = i0; i <= i1; i++) {
        const X = x0 + i * s;
        let t = e2 > 0 ? ((X - a[0]) * ex + (Y - a[1]) * ey) / e2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = a[0] + ex * t, qy = a[1] + ey * t, ux = X - qx, uy = Y - qy, dd = Math.sqrt(ux * ux + uy * uy);
        const m = j * W + i;
        if (dd < d[m] && dd <= R) {
          d[m] = dd; nx[m] = qx; ny[m] = qy;
          if (da) { const u = (run + t * el) % per; da[m] = Math.min(u, per - u) - half; }
        }
      }
    }
    run += el;
   }
  }
  // propagate nearest points (two raster sweeps)
  const tryN = (m, q, X, Y) => {
    if (d[q] === Infinity) return;
    const ux = X - nx[q], uy = Y - ny[q], dd = Math.sqrt(ux * ux + uy * uy);
    if (dd < d[m]) { d[m] = dd; nx[m] = nx[q]; ny[m] = ny[q]; if (da) da[m] = da[q]; }
  };
  for (let j = 0; j < H; j++) {
    const Y = y0 + j * s;
    for (let i = 0; i < W; i++) {
      const m = j * W + i, X = x0 + i * s;
      if (i > 0) tryN(m, m - 1, X, Y);
      if (j > 0) { tryN(m, m - W, X, Y); if (i > 0) tryN(m, m - W - 1, X, Y); if (i < W - 1) tryN(m, m - W + 1, X, Y); }
    }
    for (let i = W - 2; i >= 0; i--) tryN(j * W + i, j * W + i + 1, x0 + i * s, Y);
  }
  for (let j = H - 1; j >= 0; j--) {
    const Y = y0 + j * s;
    for (let i = W - 1; i >= 0; i--) {
      const m = j * W + i, X = x0 + i * s;
      if (i < W - 1) tryN(m, m + 1, X, Y);
      if (j < H - 1) { tryN(m, m + W, X, Y); if (i < W - 1) tryN(m, m + W + 1, X, Y); if (i > 0) tryN(m, m + W - 1, X, Y); }
    }
    for (let i = 1; i < W; i++) tryN(j * W + i, j * W + i - 1, x0 + i * s, Y);
  }
  const sd = new Float64Array(N);
  for (let m = 0; m < N; m++) { const v = d[m] === Infinity ? 1e6 : d[m]; sd[m] = inside[m] ? -v : v; }
  return sd;
}
/* min of f over the samples k·(dx,dy), k = 0..n behind each sample (a swept shape) */
function sweepMin(f, W, H, dx, dy, n) {
  const out = new Float64Array(f.length).fill(1e6);
  const dq = new Int32Array(W + H + 4), dk = new Int32Array(W + H + 4);
  const starts = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const pi = i - dx, pj = j - dy;
    if (pi < 0 || pj < 0 || pi >= W || pj >= H) starts.push([i, j]);
  }
  for (const [si, sj] of starts) {
    let head = 0, tail = 0, k = 0;
    for (let i = si, j = sj; i >= 0 && j >= 0 && i < W && j < H; i += dx, j += dy, k++) {
      const m = j * W + i, v = f[m];
      while (tail > head && f[dq[tail - 1]] >= v) tail--;
      dq[tail] = m; dk[tail] = k; tail++;
      while (dk[head] < k - n) head++;
      out[m] = f[dq[head]];
    }
  }
  return out;
}

/* ---- effects ---- */
function effectsKey(e) { return [e.round, e.fill, e.line, e.space, e.shadow, e.angle, e.length, e.sgap, e.backdrop, e.bcount, e.bspace, e.bwidth, e.bstart, e.bcut ? 1 : 0, e.bfit === false ? 0 : 1, e.dsize, e.dspace, e.bpad, e.pshape, e.psize, e.pspace, e.pangle, e.pgrad ? 1 : 0, e.gmin, e.gangle, e.tprof, e.ecount, e.dcell, e.gslice, e.gamp, e.wamp, e.wlen, e.dlen, e.dgap, e.sfade, e.sspace].join('|'); }
/* lowest and highest ink over the whole alphabet (font units), for lines that cover every letter */
const VEC_EXTENT = new WeakMap();
function vectorExtent(v) {
  let x = VEC_EXTENT.get(v);
  if (x) return x;
  let lo = Infinity, hi = -Infinity;
  // letters only: digits, brackets and symbols often reach further than the text itself
  const LETTERS = new Set(['Uppercase', 'Lowercase', 'Arabic', 'Lam-alef']);
  for (const pass of [true, false]) {
    for (const [id, g] of v.glyphs) {
      const d = REG_BY_ID.get(id);
      if (pass && !(d && LETTERS.has(d.group))) continue;
      for (const c of g.contours) for (let i = 1; i < c.length; i += 2) { if (c[i] < lo) lo = c[i]; if (c[i] > hi) hi = c[i]; }
    }
    if (lo !== Infinity) break;
  }
  x = lo === Infinity ? { bottom: -v.desc, top: v.asc } : { bottom: lo, top: hi };
  VEC_EXTENT.set(v, x);
  return x;
}
/* line centres: either count/spacing/height from the settings, or spread over the ink extent */
function backdropLines(e, ext) {
  const w = e.bwidth, per = Math.max(e.bspace, w + 1);
  if (e.bfit !== false && ext) {
    const span = ext.top - ext.bottom;
    const n = Math.max(1, Math.floor((span - w) / per) + 1);
    return { start: ext.bottom + (span - (n - 1) * per) / 2, n, per };
  }
  return { start: e.bstart, n: Math.max(1, Math.round(e.bcount)), per: e.bspace };
}
function hasFieldEffect(e) { return e.fill !== 'solid' || (e.shadow !== 'none' && e.length > 0) || e.backdrop !== 'none'; }
/* the band behind the letters for dots and the tag: the line box, plus the tag margin */
function backdropBand(e, ext) {
  const top = ext ? ext.top : 750, bottom = ext ? ext.bottom : -250, pad = e.backdrop === 'tag' ? e.bpad : 0;
  return { y0: bottom - pad, y1: top + pad };
}
/* pixel types: the signed distance to one pixel of size r (half of its size), in its own turned frame */
function sdfPoly(pts, du, dv) {
  // convex polygon: the largest signed distance to its edges (inside is negative)
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const P = area >= 0 ? pts : pts.slice().reverse();
  let d = -Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey) || 1;
    d = Math.max(d, (du - a[0]) * ey / L - (dv - a[1]) * ex / L);
  }
  return d;
}
function sdfRect(cx, cy, hx, hy, du, dv) { return Math.max(Math.abs(du - cx) - hx, Math.abs(dv - cy) - hy); }
function pixelShapeSdf(shape, du, dv, r) {
  const a = Math.abs(du), b = Math.abs(dv), len = Math.hypot(du, dv), th = Math.atan2(dv, du);
  if (r < 0.5) return len + 1; // shrunk to nothing by the gradient
  switch (shape) {
    case 'circle': return len - r;
    case 'diamond': return (a + b - r) / Math.SQRT2;
    case 'plus': return Math.min(Math.max(a - r, b - r / 3), Math.max(b - r, a - r / 3));
    case 'capsule': { const h = r * 0.5, px = du - clamp(du, -h, h); return Math.hypot(px, dv) - r * 0.5; }
    case 'oval': return (Math.hypot(du / r, dv / (0.6 * r)) - 1) * 0.6 * r;
    case 'conic': return sdfPoly([[r, 0], [-r, r], [-r, -r]], du, dv);
    case 'reverse': return sdfPoly([[-r, 0], [r, r], [r, -r]], du, dv);
    case 'bulge': return Math.max(a - r, b - r * (0.7 + 0.3 * Math.max(0, 1 - (du / r) * (du / r))));
    case 'pinch': return Math.max(a - r, b - r * (0.35 + 0.65 * Math.min(1, a / r)));
    case 'double': return sdfPoly([[r, 0], [0, 0.6 * r], [-r, 0], [0, -0.6 * r]], du, dv);
    case 'wave': return len - r * (0.8 + 0.2 * Math.cos(3 * th));
    case 'beaded': return Math.min(Math.hypot(du - 0.5 * r, dv) - 0.4 * r, Math.hypot(du + 0.5 * r, dv) - 0.4 * r, Math.hypot(du, dv - 0.5 * r) - 0.4 * r, Math.hypot(du, dv + 0.5 * r) - 0.4 * r);
    case 'stepped': return Math.min(sdfRect(0, -0.67 * r, r, 0.33 * r, du, dv), sdfRect(0.17 * r, 0, 0.5 * r, 0.33 * r, du, dv), sdfRect(0.67 * r, 0.67 * r, 0.33 * r, 0.33 * r, du, dv));
    case 'organic': return len - r * (0.75 + 0.15 * Math.sin(2 * th + 0.5) + 0.1 * Math.cos(3 * th));
    default: return Math.max(a, b) - r;
  }
}
/* G: {cx, cy, c, s, per, ext} from applyEffects; a pixel's size follows its place along pangle when the gradient is on */
function pixelSdf(e, X, Y, G) {
  const x = X - G.cx, y = Y - G.cy;
  const u = x * G.c + y * G.s, w = -x * G.s + y * G.c;
  const uc = Math.round(u / G.per) * G.per, wc = Math.round(w / G.per) * G.per;
  let r = e.psize / 2;
  if (e.pgrad) {
    // the pixel's centre, measured along the gradient direction
    const xc = uc * G.c - wc * G.s, yc = uc * G.s + wc * G.c;
    const t = clamp((xc * G.gc + yc * G.gs + G.ext) / (2 * G.ext), 0, 1), k = e.gmin / 100;
    r *= k + (1 - k) * t;
  }
  return pixelShapeSdf(e.pshape, u - uc, w - wc, r);
}
/* tapered stripes: the stripe's half-width at t (0 = left edge of the letter, 1 = right edge), as a share of the line width */
function taperProfile(k, t) {
  const q = 2 * t - 1;
  switch (k) {
    case 'capsule': return Math.sqrt(Math.max(0, 1 - q * q));
    case 'oval': return 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - q * q));
    case 'conic': return 1 - t;
    case 'reverse': return t;
    case 'bulge': return Math.sin(Math.PI * t);
    case 'pinch': return 0.25 + 0.75 * Math.abs(q);
    case 'double': return 1 - Math.abs(q);
    case 'wave': return 0.55 + 0.45 * Math.cos(4 * Math.PI * t);
    case 'beaded': return 0.3 + 0.7 * Math.abs(Math.sin(4 * Math.PI * t));
    case 'stepped': return (Math.min(3, Math.floor(t * 4)) + 1) / 4;
    case 'organic': return 0.3 + 0.7 * Math.abs(Math.sin(3 * Math.PI * t + 0.6));
    default: return 1;
  }
}
function shadowVec(e) {
  if (e.shadow === 'none' || !(e.length > 0)) return [0, 0];
  const a = e.angle * Math.PI / 180; // 0 = right, 90 = down (screen)
  return [Math.round(Math.cos(a) * 1e6) / 1e6 * e.length, -Math.round(Math.sin(a) * 1e6) / 1e6 * e.length];
}
/* ---- dithering, glitch, wave and fading-shadow helpers ---- */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(k => (k + 0.5) / 16);
/* the thickness of echo ring k (1 = nearest): they thin outwards */
function echoWidth(e, k) { return e.line * (1 - 0.6 * (k - 1) / e.ecount); }
/* how far the two warping fills move the edge */
function warpReach(e) { return e.fill === 'wavy' ? e.wamp : e.fill === 'glitch' ? e.gamp : 0; }
/* the letter's distance field read from a moved position: glitch shifts horizontal bands sideways, wavy bends
   both ways. The move dies out towards a joining edge, so neighbouring letters still meet there. */
function warpField(sd, e, x0, y0, s, W, H, xl, xr) {
  const out = new Float64Array(sd.length), glitch = e.fill === 'glitch', A = warpReach(e);
  // easing over this distance keeps the move from folding back on itself
  const ease = Math.max(1, glitch ? 2 * A : Math.max(2 * A, e.wlen / 4));
  for (let j = 0, m = 0; j < H; j++) {
    const Y = y0 + j * s;
    let shift = 0;
    if (glitch) { const q = Math.sin(Math.floor(Y / e.gslice) * 12.9898 + 78.233) * 43758.5453; shift = ((q - Math.floor(q)) * 2 - 1) * A; }
    else shift = -A * Math.sin(2 * Math.PI * Y / e.wlen);
    for (let i = 0; i < W; i++, m++) {
      const X = x0 + i * s;
      let k = 1;
      if (xl != null) k = Math.min(k, clamp((X - xl) / ease, 0, 1));
      if (xr != null) k = Math.min(k, clamp((xr - X) / ease, 0, 1));
      const u = clamp(i - shift * k / s, 0, W - 1), v = glitch ? j : clamp(j + A * k * Math.sin(2 * Math.PI * X / e.wlen) / s, 0, H - 1);
      const iu = Math.min(W - 2, Math.floor(u)), jv = Math.min(H - 2, Math.floor(v)), a = u - iu, b = v - jv, n = jv * W + iu;
      out[m] = (sd[n] * (1 - a) + sd[n + 1] * a) * (1 - b) + (sd[n + W] * (1 - a) + sd[n + W + 1] * a) * b;
    }
  }
  return out;
}
/* ordered (Bayer) dither: whole square pixels, denser deeper inside the letter. Each pixel is decided once, from the
   depth at its centre; the result is the distance to the nearest pixel that is on. */
function ditherField(sd, e, x0, y0, s, W, H) {
  const c = e.dcell, i0 = Math.floor(x0 / c) - 1, j0 = Math.floor(y0 / c) - 1;
  const nx = Math.ceil(W * s / c) + 4, ny = Math.ceil(H * s / c) + 4, on = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = ((i0 + i + 0.5) * c - x0) / s, v = ((j0 + j + 0.5) * c - y0) / s, iu = Math.floor(u), jv = Math.floor(v);
    if (iu < 0 || jv < 0 || iu >= W - 1 || jv >= H - 1) continue;
    const a = u - iu, b = v - jv, n = jv * W + iu;
    const d = (sd[n] * (1 - a) + sd[n + 1] * a) * (1 - b) + (sd[n + W] * (1 - a) + sd[n + W + 1] * a) * b;
    if (-d / e.space > BAYER4[((j0 + j) & 3) * 4 + ((i0 + i) & 3)]) on[j * nx + i] = 1;
  }
  const out = new Float64Array(W * H);
  for (let j = 0, m = 0; j < H; j++) {
    const Y = y0 + j * s, cj = Math.floor(Y / c) - j0;
    for (let i = 0; i < W; i++, m++) {
      const X = x0 + i * s, ci = Math.floor(X / c) - i0;
      let d = c;
      for (let q = Math.max(0, cj - 1); q <= Math.min(ny - 1, cj + 1); q++) for (let p = Math.max(0, ci - 1); p <= Math.min(nx - 1, ci + 1); p++)
        if (on[q * nx + p]) d = Math.min(d, Math.max(Math.abs(X - (i0 + p + 0.5) * c), Math.abs(Y - (j0 + q + 0.5) * c)) - c / 2);
      out[m] = d;
    }
  }
  return out;
}
/* speed lines: how far (0…1 of n samples) each sample is from the ink it was swept from, going back along the direction */
function sweepAge(f, W, H, dx, dy, n) {
  const out = new Float64Array(f.length).fill(1);
  for (let sj = 0; sj < H; sj++) for (let si = 0; si < W; si++) {
    const pi = si - dx, pj = sj - dy;
    if (pi >= 0 && pj >= 0 && pi < W && pj < H) continue;
    let d = Infinity, prev = Infinity;
    for (let i = si, j = sj; i >= 0 && j >= 0 && i < W && j < H; i += dx, j += dy) {
      const m = j * W + i, v = f[m];
      if (v < 0) d = 0; else if (prev < 0) d = v / (v - prev); else d += 1;
      prev = v;
      out[m] = Math.min(1, d / n);
    }
  }
  return out;
}
/* vg: {adv, l, r, contours:[[x,y,...]]} in font units -> {loops (units), adv, padL, padR} after effects */
function applyEffects(vg, e, ext) {
  const loops0 = vg.contours.map(c => { const L = []; for (let i = 0; i < c.length; i += 2) L.push([c[i], c[i + 1]]); return L; });
  const segs0 = loops0.map(L => e.round > 0 ? roundLoopSegs(L, e.round) : null);
  const halo = e.shadow === 'halo' && e.length > 0 ? e.length : 0;
  const [sx, sy] = halo ? [0, 0] : shadowVec(e);
  const ink = vg.contours.length > 0;
  // what reaches past the letter: the shadow, the halo, the echo rings, the wave and the glitch shift
  const warp = warpReach(e);
  const pad = Math.max(halo + warp, e.fill === 'echo' ? e.ecount * e.space + echoWidth(e, e.ecount) / 2 : 0);
  const padL = vg.l || !ink ? 0 : Math.max(pad, warp - sx), padR = vg.r || !ink ? 0 : Math.max(pad, warp + sx);
  const xmin = vg.l ? -VEC_JOIN_OVERLAP : null, xmax = vg.r ? vg.adv + VEC_JOIN_OVERLAP : null;
  if (!hasFieldEffect(e)) {
    // exact contours, cut at the joining edges
    const out = [];
    loops0.forEach((L, i) => {
      const segs = segs0[i] || L.map((q, k) => [k ? 'L' : 'M', q[0], q[1]]).concat([['Z']]);
      let bx0 = Infinity, bx1 = -Infinity;
      for (const q of L) { if (q[0] < bx0) bx0 = q[0]; if (q[0] > bx1) bx1 = q[0]; }
      if ((xmin != null && bx1 <= xmin) || (xmax != null && bx0 >= xmax)) return;
      if ((xmin == null || bx0 >= xmin) && (xmax == null || bx1 <= xmax)) { out.push(segs); return; }
      const c = clipLoopX(flattenSegs(segs), xmin, xmax);
      if (c) out.push(c.map((q, k) => [k ? 'L' : 'M', q[0], q[1]]).concat([['Z']]));
    });
    return { segs: out, adv: vg.adv, padL, padR };
  }
  const loops = loops0.map((L, i) => segs0[i] ? flattenSegs(segs0[i]) : L).filter(L => L.length >= 3);
  const lines = e.backdrop === 'lines', back = e.backdrop !== 'none';
  if (!loops.length && !back) return { segs: [], adv: vg.adv, padL, padR };
  // small pixels need a finer field to keep their shape
  const s = (e.fill === 'strip' && e.psize < 30) || (e.fill === 'dither' && e.dcell < 20) ? VEC_FIELD_U / 2 : VEC_FIELD_U;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const L of loops) for (const q of L) { if (q[0] < bx0) bx0 = q[0]; if (q[0] > bx1) bx1 = q[0]; if (q[1] < by0) by0 = q[1]; if (q[1] > by1) by1 = q[1]; }
  // lines behind the letters run across the whole advance box
  const BL = backdropLines(e, ext);
  // the pixel lattice, its gradient and the stripe profile are laid over the letter as it is cut at its joining edges
  const fx0 = loops.length ? Math.max(bx0, xmin == null ? -Infinity : xmin) : 0, fx1 = loops.length ? Math.min(bx1, xmax == null ? Infinity : xmax) : 0;
  const gw = Math.max(1, fx1 - fx0), gh = loops.length ? by1 - by0 : 1;
  const pa = e.pangle * Math.PI / 180, ga = e.gangle * Math.PI / 180, gc = Math.cos(ga), gs = Math.sin(ga);
  const PG = { cx: (fx0 + fx1) / 2, cy: loops.length ? (by0 + by1) / 2 : 0, c: Math.cos(pa), s: Math.sin(pa), gc, gs, x0: fx0, w: gw, per: Math.max(e.pspace, e.psize + 2), ext: Math.max(1, Math.abs(gc) * gw / 2 + Math.abs(gs) * gh / 2) };
  const lx0 = -padL - VEC_JOIN_OVERLAP, lx1 = vg.adv + padR + VEC_JOIN_OVERLAP, ly0 = BL.start - e.bwidth / 2, ly1 = BL.start + (BL.n - 1) * BL.per + e.bwidth / 2;
  const BB = backdropBand(e, ext);
  if (lines) { bx0 = Math.min(bx0, lx0); bx1 = Math.max(bx1, lx1); by0 = Math.min(by0, ly0); by1 = Math.max(by1, ly1); }
  else if (back) { bx0 = Math.min(bx0, lx0); bx1 = Math.max(bx1, lx1); by0 = Math.min(by0, BB.y0); by1 = Math.max(by1, BB.y1); }
  const m = 3 * VEC_FIELD_U + Math.max(pad, warp);
  bx0 = Math.min(bx0, bx0 + sx) - m; bx1 = Math.max(bx1, bx1 + sx) + m; by0 = Math.min(by0, by0 + sy) - m; by1 = Math.max(by1, by1 + sy) + m;
  const x0 = Math.floor(bx0 / s) * s, y0 = Math.floor(by0 / s) * s;
  const W = Math.ceil((bx1 - x0) / s) + 1, H = Math.ceil((by1 - y0) / s) + 1;
  const N = W * H, dash = e.fill === 'dashed' ? new Float64Array(N).fill(1e6) : null;
  let sd = loops.length ? distanceField(loops, x0, y0, s, W, H, dash && { len: e.dlen, gap: e.dgap, out: dash }) : new Float64Array(N).fill(1e6);
  // warped before anything else reads it, so the shadow follows the moved letter
  if (warp > 0 && loops.length) sd = warpField(sd, e, x0, y0, s, W, H, vg.l ? 0 : null, vg.r ? vg.adv : null);
  const dith = e.fill === 'dither' ? ditherField(sd, e, x0, y0, s, W, H) : null;
  const F = new Float64Array(N);
  // the letter
  const w2 = e.line / 2;
  for (let j = 0, mm = 0; j < H; j++) {
    const Y = y0 + j * s;
    for (let i = 0; i < W; i++, mm++) {
      const X = x0 + i * s;
      const v = sd[mm];
      let f = v;
      if (e.fill === 'outline' || e.fill === 'wavy') f = Math.max(v, -e.line - v);
      else if (e.fill === 'dashed') f = Math.max(v, -e.line - v, dash[mm]);
      else if (e.fill === 'topo') {
        // contour lines inside the letter, following its edge; the first one lies along the edge itself
        const per = Math.max(e.space, e.line + 4), d = -v - w2;
        f = Math.max(v, Math.abs(d - Math.max(0, Math.round(d / per)) * per) - w2);
      } else if (e.fill === 'echo') {
        // the solid letter, with rings every spacing outside it, thinning outwards
        let g = v;
        for (let k = 1; k <= e.ecount; k++) g = Math.min(g, Math.abs(v - k * e.space) - echoWidth(e, k) / 2);
        f = g;
      } else if (e.fill === 'dither') f = Math.max(v, dith[mm]);
      else if (e.fill === 'inline') f = Math.max(v, w2 - Math.abs(v + e.space));
      else if (e.fill === 'stripes') { const per = Math.max(e.space, e.line + 4), u = ((Y % per) + per) % per; f = Math.max(v, w2 - Math.abs(u - per / 2)); }
      else if (e.fill === 'double') {
        // an outer outline and a second one inside it, the spacing apart
        const d = e.line + e.space + w2;
        f = Math.min(Math.max(v, -e.line - v), Math.max(v, Math.abs(v + d) - w2));
      } else if (e.fill === 'dots') {
        // polka dots inside the letter, every other row shifted by half a step
        const per = Math.max(e.space, e.line + 4), k = Math.floor(Y / per), sx2 = (k & 1) ? per / 2 : 0;
        const u = (((X + sx2) % per) + per) % per - per / 2, q = Y - (k + 0.5) * per;
        f = Math.max(v, Math.hypot(u, q) - w2);
      } else if (e.fill === 'strip') f = Math.max(v, pixelSdf(e, X, Y, PG));
      else if (e.fill === 'taper') {
        // horizontal ink bands whose thickness follows the profile across the letter: the gaps between them widen where the profile is thin
        const per = Math.max(e.space, e.line + 4), u = ((Y % per) + per) % per;
        const gap = per / 2 - (per / 2 - w2) * taperProfile(e.tprof, clamp((X - PG.x0) / PG.w, 0, 1));
        f = Math.max(v, gap - Math.abs(u - per / 2));
      }
      else if (e.fill === 'diagonal' || e.fill === 'tiles') {
        const per = Math.max(e.space, e.line + 4), m1 = per / 2;
        const u = ((((X + Y) * Math.SQRT1_2) % per) + per) % per;
        f = Math.max(v, w2 - Math.abs(u - m1));
        if (e.fill === 'tiles') { const t = ((((X - Y) * Math.SQRT1_2) % per) + per) % per; f = Math.max(f, w2 - Math.abs(t - m1)); }
      }
      if (xmin != null) f = Math.max(f, xmin - X);
      if (xmax != null) f = Math.max(f, X - xmax);
      F[mm] = f;
    }
  }
  // the shadow: swept (extrude) or shifted (drop) letter, kept clear of the letter by the gap
  if (e.shadow !== 'none' && e.length > 0) {
    // the shadow falls from the letter as cut at its joining edges; neighbours' shadows overlap it
    let src = sd;
    if (xmin != null || xmax != null) {
      src = new Float64Array(N);
      for (let j = 0, mm = 0; j < H; j++) for (let i = 0; i < W; i++, mm++) {
        const X = x0 + i * s; let v = sd[mm];
        if (xmin != null) v = Math.max(v, xmin - X);
        if (xmax != null) v = Math.max(v, X - xmax);
        src[mm] = v;
      }
    }
    let sh;
    if (e.shadow === 'halo') {
      // a band all round the letter, the shadow length wide, the gap away from it
      sh = new Float64Array(N);
      for (let mm = 0; mm < N; mm++) sh[mm] = src[mm] - e.length;
    } else if (e.shadow === 'fade') {
      // a swept shadow cut into speed lines along its direction; each line thins with its distance from the letter
      const ux = Math.sign(Math.round(sx * 1e6)), uy = Math.sign(Math.round(sy * 1e6));
      const n = Math.max(1, Math.round(e.length / (s * Math.hypot(ux, uy))));
      sh = sweepMin(src, W, H, ux, uy, n);
      const age = sweepAge(src, W, H, ux, uy, n), lenS = Math.hypot(sx, sy), ax = sx / lenS, ay = sy / lenS, per = e.sspace, rate = e.sfade / 100;
      for (let j = 0, mm = 0; j < H; j++) for (let i = 0; i < W; i++, mm++) {
        const b = (y0 + j * s) * ax - (x0 + i * s) * ay, u = ((b % per) + per) % per;
        // a little over half the step at the letter, so unfaded lines touch and leave no slits
        sh[mm] = Math.max(sh[mm], Math.abs(u - per / 2) - (per / 2 + s) * (1 - rate * age[mm]));
      }
    } else if (e.shadow === 'extrude') {
      const ux = Math.sign(Math.round(sx * 1e6)), uy = Math.sign(Math.round(sy * 1e6));
      const step = s * Math.hypot(ux, uy);
      sh = sweepMin(src, W, H, ux, uy, Math.max(1, Math.round(e.length / step)));
    } else {
      sh = new Float64Array(N);
      const fx = sx / s, fy = sy / s;
      for (let j = 0, mm = 0; j < H; j++) for (let i = 0; i < W; i++, mm++) {
        const u = i - fx, v = j - fy, iu = Math.floor(u), jv = Math.floor(v), a = u - iu, b = v - jv;
        const g = (ii, jj) => (ii < 0 || jj < 0 || ii >= W || jj >= H) ? 1e6 : src[jj * W + ii];
        sh[mm] = (g(iu, jv) * (1 - a) + g(iu + 1, jv) * a) * (1 - b) + (g(iu, jv + 1) * (1 - a) + g(iu + 1, jv + 1) * a) * b;
      }
    }
    if (e.shadow === 'hatch') {
      // the drop shadow drawn as fine diagonal lines, against the letter's slant
      const per = 26, hw = 6;
      for (let j = 0, mm = 0; j < H; j++) for (let i = 0; i < W; i++, mm++) {
        const X = x0 + i * s, Y = y0 + j * s, u = ((((X - Y) * Math.SQRT1_2) % per) + per) % per;
        sh[mm] = Math.max(sh[mm], Math.abs(u - per / 2) - hw);
      }
    }
    for (let mm = 0; mm < N; mm++) F[mm] = Math.min(F[mm], Math.max(sh[mm], e.sgap - sd[mm]));
  }
  if (back && !lines) {
    // dots: an even grid fitted to the advance width; tag: one solid band the letters sit in
    const dots = e.backdrop === 'dots';
    const per = Math.max(e.dspace, e.dsize + 2), nx = Math.max(1, Math.round(vg.adv / per)), px = vg.adv / nx, r = e.dsize / 2;
    const ny = Math.max(1, Math.round((BB.y1 - BB.y0) / per)), py = (BB.y1 - BB.y0) / ny;
    for (let j = 0, mm = 0; j < H; j++) {
      const Y = y0 + j * s;
      for (let i = 0; i < W; i++, mm++) {
        const X = x0 + i * s;
        let b;
        if (dots) {
          const ci = clamp(Math.floor(X / px), 0, nx - 1), cj = clamp(Math.floor((Y - BB.y0) / py), 0, ny - 1);
          b = Math.hypot(X - (ci + 0.5) * px, Y - (BB.y0 + (cj + 0.5) * py)) - r;
        } else b = Math.max(BB.y0 - Y, Y - BB.y1, lx0 - X, X - lx1);
        // the tag is always cut: letters drawn on a solid tag would vanish into it
        const f = F[mm];
        F[mm] = e.bcut || !dots ? Math.max(Math.min(f, b), -Math.max(f, b)) : Math.min(f, b);
      }
    }
  }
  if (lines) {
    const w = e.bwidth / 2, per = BL.per, n = BL.n;
    for (let j = 0, mm = 0; j < H; j++) {
      const Y = y0 + j * s;
      // distance to the nearest line centre
      const k = clamp(Math.round((Y - BL.start) / per), 0, n - 1);
      const dl = Math.abs(Y - (BL.start + k * per)) - w;
      for (let i = 0; i < W; i++, mm++) {
        const X = x0 + i * s, b = Math.max(dl, lx0 - X, X - lx1), f = F[mm];
        // cut: lines show as gaps where they cross the letters
        F[mm] = e.bcut ? Math.max(Math.min(f, b), -Math.max(f, b)) : Math.min(f, b);
      }
    }
  }
  const raw = isoLoops(F, W, H);
  const segs = [];
  for (const L of raw) {
    const R = rdpClosed(L, 0.22);
    if (R.length < 3) continue;
    const U = R.map(q => [x0 + q[0] * s, y0 + q[1] * s]);
    if (Math.abs(loopArea(U)) < 2) continue;
    segs.push(U);
  }
  orientLoops(segs);
  return { segs: segs.map(U => U.map((q, k) => [k ? 'L' : 'M', q[0], q[1]]).concat([['Z']])), adv: vg.adv, padL, padR };
}

/* ---- glyph outlines in cell units for the rest of the app ---- */
const VEC_CACHE = new WeakMap();
function vectorDesigned(p, id) { const g = p.vector && p.vector.glyphs.get(id); return !!(g && g.contours.length); }
function vectorKey(p) { return effectsKey(p.effects) + '|' + p.grid.rows + '|' + p.grid.baseline; }
const SPACE_VG = new WeakMap();
function vectorGlyph(p, id) {
  const vg = p.vector.glyphs.get(id);
  if (vg) return vg;
  const def = glyphDef(p, id);
  if (!def || def.cp !== 0x20) return null;
  let sp = SPACE_VG.get(p.vector);
  if (!sp) { sp = Object.freeze({ adv: p.vector.space || 250, l: false, r: false, contours: [] }); SPACE_VG.set(p.vector, sp); }
  return sp;
}
function vectorGlyphOutline(p, id) {
  const vg = vectorGlyph(p, id);
  const P = UPM / p.grid.rows, yb = 0.5 - p.grid.baseline;
  if (!vg) {
    return { contours: [], metrics: { L: 0, R: 0, adv: 0, empty: true }, bbox: null, bad: 0 };
  }
  const key = vectorKey(p);
  let m = VEC_CACHE.get(vg);
  if (!m) { m = new Map(); VEC_CACHE.set(vg, m); }
  let o = m.get(key);
  if (!o) {
    // marks take the fill and shadow but never the lines behind letters (their base already has them)
    const def = REG_BY_ID.get(id), fx = def && def.mark && p.effects.backdrop !== 'none' ? Object.assign({}, p.effects, { backdrop: 'none' }) : p.effects;
    const r = applyEffects(vg, fx, vectorExtent(p.vector));
    const contours = r.segs.map(segs => segs.map(sg => {
      if (sg[0] === 'Z') return sg;
      const q = [sg[0]];
      for (let k = 1; k < sg.length; k += 2) q.push(sg[k] / P, sg[k + 1] / P + yb);
      return q;
    }));
    const L = -r.padL / P, R = (r.adv + r.padR) / P;
    o = { contours, metrics: { L, R, adv: R - L, empty: !vg.contours.length }, bbox: segsBBox(contours), bad: 0 };
    if (m.size > 6) m.clear();
    m.set(key, o);
  }
  return o;
}
function hasCachedVector(p, id) {
  const vg = vectorGlyph(p, id); if (!vg) return true;
  const m = VEC_CACHE.get(vg); return !!(m && m.has(vectorKey(p)));
}
function vectorLineBox(p) {
  const P = UPM / p.grid.rows, yb = 0.5 - p.grid.baseline;
  return { top: p.vector.asc / P + yb, height: (p.vector.asc + p.vector.desc) / P };
}

/* ---- tracing an uploaded font (browser only) ---- */
function vectorJob(def, has) {
  if (!def) return null;
  if (def.lig) {
    const core = String.fromCodePoint(...def.seq), j = def.join || {};
    if (!def.seq.some(cp => ARABIC_BASE.has(cp))) return { text: core, core, l: false, r: false };
    if (has(TATWEEL)) return { text: (j.r ? TATWEEL : '') + core + (j.l ? TATWEEL : ''), core, l: !!j.l, r: !!j.r, cut: true };
    return { text: (j.r ? ZWJ : '') + core, core, l: false, r: false };
  }
  const ch = String.fromCodePoint(def.cp);
  if (def.cp === 0x20) return null;
  if (def.mark) return { text: ' ' + ch, core: ch, l: false, r: false, mark: true };
  let core = null;
  if (def.ligAlef) core = 'ل' + String.fromCodePoint(def.ligAlef);
  else if (def.base && def.form) core = String.fromCodePoint(def.base);
  if (!core) return { text: ch, core: ch, l: false, r: false };
  const j = def.join || {};
  if (has(TATWEEL)) return { text: (j.r ? TATWEEL : '') + core + (j.l ? TATWEEL : ''), core, l: !!j.l, r: !!j.r, cut: true };
  if (def.form === 'isol' || def.form === 'fina' || def.ligAlef) return { text: (j.r ? ZWJ : '') + core, core, l: false, r: false };
  return { text: ch, core: ch, l: false, r: false }; // presentation form, if the font maps it
}
function traceSourceFont(src, p, opt) {
  const stack = '"' + src.family + '", "QatraBlank"', EM = VEC_TRACE_EM, U = UPM / EM;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.font = EM + 'px ' + stack;
  const has = c => ctx.measureText(c).width > 0;
  const inked = t => { const m = ctx.measureText(t); return (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0) > 0 && (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0) > 0; };
  const ids = [], jobs = new Map(), missing = [];
  for (const id of allGlyphIds(p)) {
    const d = glyphDef(p, id);
    if (!d || !opt.groups[sourceGroupOf(d)]) continue;
    const j = vectorJob(d, has);
    if (!j) continue;
    if (!(j.mark ? inked(j.text) : has([...j.core][0]))) { missing.push(d.label); continue; }
    ids.push(id); jobs.set(id, j);
  }
  const tatW = has(TATWEEL) ? ctx.measureText(TATWEEL).width : 0;
  let maxW = 10, maxA = 10, maxD = 10;
  for (const id of ids) {
    const m = ctx.measureText(jobs.get(id).text);
    maxW = Math.max(maxW, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0), m.width);
    maxA = Math.max(maxA, m.actualBoundingBoxAscent || 0); maxD = Math.max(maxD, m.actualBoundingBoxDescent || 0);
  }
  const mg = 8;
  cv.width = Math.min(16000, Math.ceil(maxW * 1.5 + 4 * mg)); cv.height = Math.min(16000, Math.ceil(maxA + maxD + 2 * mg));
  ctx.font = EM + 'px ' + stack; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#000';
  const by = mg + maxA;
  const mH = ctx.measureText('H');
  const asc = (mH.fontBoundingBoxAscent || maxA) * U, desc = (mH.fontBoundingBoxDescent || maxD) * U;
  const glyphs = new Map(), empty = [];
  for (const id of ids) {
    const job = jobs.get(id), m = ctx.measureText(job.text);
    const adv = job.mark ? 0 : m.width - tatW * ((job.l ? 1 : 0) + (job.r ? 1 : 0));
    const X = mg + Math.ceil(m.actualBoundingBoxLeft || 0) + 2;
    const xl = X + (job.l ? tatW : 0);
    const rx = Math.max(0, Math.floor(X - (m.actualBoundingBoxLeft || 0)) - 3), ry = Math.max(0, Math.floor(by - (m.actualBoundingBoxAscent || 0)) - 3);
    const rw = Math.min(cv.width - rx, Math.ceil((m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)) + 7);
    const rh = Math.min(cv.height - ry, Math.ceil((m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0)) + 7);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillText(job.text, X, by);
    const contours = [];
    if (rw > 0 && rh > 0) {
      const img = ctx.getImageData(rx, ry, rw, rh).data, f = new Float64Array(rw * rh);
      for (let k = 0; k < f.length; k++) f[k] = 127.5 - img[k * 4 + 3];
      const loops = isoLoops(f, rw, rh).map(L => rdpClosed(L, 0.3)).filter(L => L.length >= 3 && Math.abs(loopArea(L)) > 1.5);
      const U2 = loops.map(L => L.map(q => [(rx + q[0] + 0.5 - xl) * U, (by - (ry + q[1] + 0.5)) * U]));
      orientLoops(U2);
      for (const L of U2) { const c = []; for (const q of L) c.push(Math.round(q[0]), Math.round(q[1])); if (c.length >= 6) contours.push(c); }
    }
    if (!contours.length) empty.push(glyphDef(p, id).label);
    glyphs.set(id, Object.freeze({ adv: Math.round(adv * U), l: !!job.l, r: !!job.r, contours }));
  }
  const space = has(' ') ? Math.round(ctx.measureText(' ').width * U) : 250;
  return { vector: Object.freeze({ name: src.file, asc: Math.round(asc), desc: Math.round(desc), space, glyphs }), missing, empty, total: ids.length + missing.length };
}
