/* ===================== Styles: ways of drawing the same pixel grid =====================
   Every style reads the same cell bitmaps, so editing, Arabic joining, metrics, preview and all
   exports work for each of them.
   - pixel:     liquid pixels (cells, bridges, booleans, rounded corners): the original engine.
   - monoline reuses that engine with derived settings: cells shrink to the stroke weight and
     merged runs become capsules with fully round ends, so the strokes stay one clean outline.
   - discrete styles draw exact elements that never leave their cells, so they never overlap
     and need no booleans: one stripe per horizontal or vertical run (round ends, flat where an
     Arabic letter joins), or one circle, ring, diamond, plus or cross per cell.
   Discrete elements are drawn clockwise in y-up units (outer) and counter-clockwise (holes). */

const STYLES = [
  { id: 'pixel', name: 'Liquid pixel', controls: ['roundness', 'join', 'gap', 'thickness', 'merge', 'diagonal', 'outline'] },
  { id: 'monoline', name: 'Monoline', controls: ['weight', 'join', 'merge', 'diagonal'] },
  { id: 'hlines', name: 'H lines', title: 'Horizontal lines', controls: ['weight'] },
  { id: 'vlines', name: 'V lines', title: 'Vertical lines', controls: ['weight'] },
  { id: 'dots', name: 'Dots', controls: ['dot'] },
  { id: 'halftone', name: 'Halftone', controls: ['dot'] },
  { id: 'rings', name: 'Rings', controls: ['dot', 'weight'] },
  { id: 'diamonds', name: 'Diamonds', controls: ['dot'] },
  { id: 'plus', name: 'Plus', controls: ['dot', 'weight'] },
  { id: 'cross', name: 'Cross', controls: ['dot', 'weight'] },
  { id: 'squares', name: 'Squares', controls: ['dot'] },
  { id: 'frames', name: 'Frames', title: 'Hollow squares', controls: ['dot', 'weight'] },
  { id: 'stars', name: 'Stars', controls: ['dot', 'weight'] },
  { id: 'sparkles', name: 'Sparkles', controls: ['dot', 'weight'] },
  { id: 'hexagons', name: 'Hexagons', controls: ['dot'] },
  { id: 'triangles', name: 'Triangles', controls: ['dot'] },
  { id: 'slashes', name: 'Slashes', controls: ['dot', 'weight'] },
  { id: 'targets', name: 'Targets', controls: ['dot', 'weight'] },
  { id: 'leaves', name: 'Leaves', controls: ['dot', 'weight'] }
];
const STYLE_BY_ID = new Map(STYLES.map(s => [s.id, s]));
const LINE_STYLES = new Set(['monoline']);
const DISCRETE_STYLES = new Set(['hlines', 'vlines', 'dots', 'halftone', 'rings', 'diamonds', 'plus', 'cross',
  'squares', 'frames', 'stars', 'sparkles', 'hexagons', 'triangles', 'slashes', 'targets', 'leaves']);
const KAPPA = 0.5522847498;

function styleOf(shape) { return shape && STYLE_BY_ID.has(shape.style) ? shape.style : 'pixel'; }

/* The settings the geometry engine actually uses for a style. */
/* Liquid pixel with liquid joins switched off: every pixel is its own rounded square. */
function isSeparatePixels(s) { return styleOf(s) === 'pixel' && s.liquid === false; }
function effectiveShape(s) {
  const st = styleOf(s);
  if (st === 'pixel') return s.liquid === false ? Object.assign({}, s, { thickness: 0, outline: false }) : s;
  if (LINE_STYLES.has(st)) {
    const w = clamp(Number(s.weight) || 0, 1, 100);
    return {
      style: 'pixel', roundness: 100, join: st === 'monoline' ? s.join : 0, gap: 100 - w, thickness: 0,
      merge: !!s.merge, mergeDir: s.mergeDir, diagonal: !!s.diagonal, outline: false, diagW: 0.5
    };
  }
  return Object.assign({}, s, { thickness: 0, outline: false });
}

/* ---- discrete elements ---- */
function segCircle(cx, cy, r, ccw) {
  const k = KAPPA * r;
  const s = [['M', cx, cy + r],
    ['C', cx + k, cy + r, cx + r, cy + k, cx + r, cy],
    ['C', cx + r, cy - k, cx + k, cy - r, cx, cy - r],
    ['C', cx - k, cy - r, cx - r, cy - k, cx - r, cy],
    ['C', cx - r, cy + k, cx - k, cy + r, cx, cy + r], ['Z']];
  if (!ccw) return s;
  return [['M', cx, cy + r],
    ['C', cx - k, cy + r, cx - r, cy + k, cx - r, cy],
    ['C', cx - r, cy - k, cx - k, cy - r, cx, cy - r],
    ['C', cx + k, cy - r, cx + r, cy - k, cx + r, cy],
    ['C', cx + r, cy + k, cx + k, cy + r, cx, cy + r], ['Z']];
}
/* Horizontal stripe from x0 to x1 (outer edges), half height r, clockwise; flat ends meet a join. */
function segPillH(x0, x1, cy, r, flatL, flatR) {
  r = Math.min(r, (x1 - x0) / 2);
  const k = KAPPA * r, s = [['M', x0 + (flatL ? 0 : r), cy + r], ['L', x1 - (flatR ? 0 : r), cy + r]];
  if (flatR) s.push(['L', x1, cy - r]);
  else s.push(['C', x1 - r + k, cy + r, x1, cy + k, x1, cy], ['C', x1, cy - k, x1 - r + k, cy - r, x1 - r, cy - r]);
  s.push(['L', x0 + (flatL ? 0 : r), cy - r]);
  if (!flatL) s.push(['C', x0 + r - k, cy - r, x0, cy - k, x0, cy], ['C', x0, cy + k, x0 + r - k, cy + r, x0 + r, cy + r]);
  s.push(['Z']);
  return s;
}
/* Vertical stripe from y0 (bottom) to y1 (top), half width r, clockwise. */
function segPillV(cx, y0, y1, r) {
  r = Math.min(r, (y1 - y0) / 2);
  const k = KAPPA * r;
  return [['M', cx + r, y1 - r], ['L', cx + r, y0 + r],
    ['C', cx + r, y0 + r - k, cx + k, y0, cx, y0], ['C', cx - k, y0, cx - r, y0 + r - k, cx - r, y0 + r],
    ['L', cx - r, y1 - r],
    ['C', cx - r, y1 - r + k, cx - k, y1, cx, y1], ['C', cx + k, y1, cx + r, y1 - r + k, cx + r, y1 - r], ['Z']];
}
/* pts listed counter-clockwise (y-up); emitted clockwise */
function segPolyCW(cx, cy, pts) {
  const q = pts.slice().reverse();
  const s = [['M', cx + q[0][0], cy + q[0][1]]];
  for (let i = 1; i < q.length; i++) s.push(['L', cx + q[i][0], cy + q[i][1]]);
  s.push(['Z']);
  return s;
}
/* pts listed counter-clockwise (y-up), kept that way: a hole */
function segPolyCCW(cx, cy, pts) {
  const s = [['M', cx + pts[0][0], cy + pts[0][1]]];
  for (let i = 1; i < pts.length; i++) s.push(['L', cx + pts[i][0], cy + pts[i][1]]);
  s.push(['Z']);
  return s;
}
/* a regular star or polygon: k points, radii alternating ro and ri (ri = ro for a polygon), counter-clockwise */
function starPts(k, ro, ri, a0) {
  const pts = [], n = ri === ro ? k : 2 * k;
  for (let i = 0; i < n; i++) {
    const t = a0 + i * 2 * Math.PI / n, r = ri === ro || i % 2 === 0 ? ro : ri;
    pts.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  return pts;
}
function styleElement(st, cx, cy, size, wt, n) {
  const a = size / 2;
  switch (st) {
    case 'dots': return [segCircle(cx, cy, a)];
    case 'halftone': return [segCircle(cx, cy, a * (0.5 + 0.5 * Math.min(n, 4) / 4))];
    case 'rings': return [segCircle(cx, cy, a), segCircle(cx, cy, a * (1 - wt), true)]; // weight = % of the ring radius
    case 'diamonds': return [segPolyCW(cx, cy, [[0, -a], [a, 0], [0, a], [-a, 0]])];
    case 'plus': {
      const b = wt * a; // weight = % of the element size
      return [segPolyCW(cx, cy, [[a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b], [-b, -a], [b, -a], [b, -b]])];
    }
    case 'cross': {
      const d = 0.9 * wt * a, e = a - d; // weight = % of the element size
      return [segPolyCW(cx, cy, [[a, e], [a, a], [e, a], [0, d], [-e, a], [-a, a], [-a, e], [-d, 0], [-a, -e], [-a, -a], [-e, -a], [0, -d], [e, -a], [a, -a], [a, -e], [d, 0]])];
    }
    case 'squares': return [segPolyCW(cx, cy, [[-a, -a], [a, -a], [a, a], [-a, a]])];
    case 'frames': { // weight = frame thickness as % of the half size; the hole never closes completely
      const b = a * (1 - Math.min(Math.max(wt, 0.05), 0.95));
      return [segPolyCW(cx, cy, [[-a, -a], [a, -a], [a, a], [-a, a]]), segPolyCCW(cx, cy, [[-b, b], [b, b], [b, -b], [-b, -b]].reverse())];
    }
    case 'stars': return [segPolyCW(cx, cy, starPts(5, a, a * (0.28 + 0.4 * wt), Math.PI / 2))];
    case 'sparkles': return [segPolyCW(cx, cy, starPts(4, a, a * (0.12 + 0.4 * wt), Math.PI / 2))];
    case 'hexagons': return [segPolyCW(cx, cy, starPts(6, a, a, Math.PI / 6))];
    case 'triangles': return [segPolyCW(cx, cy, [[0, a], [-a, -a * 0.85], [a, -a * 0.85]])];
    case 'slashes': { // a diagonal bar from the bottom-left to the top-right corner; weight = its width
      const t = a * (0.25 + 1.1 * wt);
      return [segPolyCW(cx, cy, [[-a, -a], [-a + t, -a], [a, a - t], [a, a], [a - t, a], [-a, -a + t]])];
    }
    case 'targets': { // ring plus centre dot; weight = ring width
      const w = Math.max(0.08, Math.min(wt, 0.9)) * a * 0.5;
      return [segCircle(cx, cy, a), segCircle(cx, cy, a - w, true), segCircle(cx, cy, Math.max(0.05 * a, a - 2.2 * w) * 0.55)];
    }
    case 'leaves': { // a leaf from corner to corner; weight = how full it is
      const c = -0.6 + 1.2 * Math.min(Math.max(wt, 0), 1);
      return [[['M', cx - a, cy - a], ['C', cx - a, cy + c * a, cx - c * a, cy + a, cx + a, cy + a],
        ['C', cx + a, cy - c * a, cx + c * a, cy - a, cx - a, cy - a], ['Z']]];
    }
  }
  return [];
}
/* Occupied cells plus, for Arabic joining forms, filler cells on the join row from the glyph's
   outer column to its first inked cell, so the element rhythm continues into the next letter. */
function discreteCells(bits, grid, join, M) {
  const { cols, rows } = grid;
  const on = new Set();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (bits[r * MAXC + c] === 1) on.add(r * MAXC + c);
  if (!on.size) return [];
  let cmin = cols, cmax = -1;
  for (const k of on) { const c = k % MAXC; if (c < cmin) cmin = c; if (c > cmax) cmax = c; }
  const jr = grid.baseline - 1;
  if ((join.l || join.r) && jr >= 0 && jr < rows) {
    let lo = -1, hi = -1;
    for (let c = 0; c < cols; c++) if (on.has(jr * MAXC + c)) { if (lo < 0) lo = c; hi = c; }
    if (lo >= 0) {
      // fill to the advance edge (cmin..cmax when proportional, the whole grid when monospaced)
      if (join.l) for (let c = Math.round(M.L + 0.5); c < lo; c++) on.add(jr * MAXC + c);
      if (join.r) for (let c = hi + 1; c <= Math.round(M.R - 0.5); c++) on.add(jr * MAXC + c);
    }
  }
  const out = [];
  for (const k of [...on].sort((x, y) => x - y)) {
    const c = k % MAXC, r = (k - c) / MAXC;
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && c + dc >= 0 && c + dc < cols && on.has((r + dr) * MAXC + c + dc)) n++;
    out.push({ c, r, n });
  }
  return out;
}
/* Rounded square of half-size H and corner radius r, clockwise; ccw mirrors it (a hole). */
function segRoundSquare(cx, cy, H, r, ccw) {
  r = Math.min(Math.max(r, 0), H);
  const k = KAPPA * r, m = ccw ? -1 : 1, X = x => cx + m * x;
  return [['M', X(-H + r), cy + H], ['L', X(H - r), cy + H],
    ['C', X(H - r + k), cy + H, X(H), cy + H - r + k, X(H), cy + H - r], ['L', X(H), cy - H + r],
    ['C', X(H), cy - H + r - k, X(H - r + k), cy - H, X(H - r), cy - H], ['L', X(-H + r), cy - H],
    ['C', X(-H + r - k), cy - H, X(-H), cy - H + r - k, X(-H), cy - H + r], ['L', X(-H), cy + H - r],
    ['C', X(-H), cy + H - r + k, X(-H + r - k), cy + H, X(-H + r), cy + H], ['Z']];
}
function discreteOutlineRaw(bits, grid, shape, proportional, join) {
  const sh = effectiveShape(shape);
  const M = glyphMetricsRaw(bits, grid, sh, proportional, join);
  const result = { contours: [], metrics: M, bbox: null, bad: 0 };
  if (M.empty) return result;
  const st = styleOf(shape);
  const size = clamp((Number(shape.dot) || 0) / 100, 0, 1), wt = clamp((Number(shape.weight) || 0) / 100, 0, 1);
  const cells = discreteCells(bits, grid, join, M);
  if (st === 'pixel') { // separate pixels: size 1 - gap, roundness as in liquid mode; outline strokes inward
    const s = 1 - clamp((Number(shape.gap) || 0) / 100, 0, 0.99), H = s / 2;
    const r = clamp((Number(shape.roundness) || 0) / 100, 0, 1) * H;
    const t = shape.outline ? Math.max(0, (Number(shape.thickness) || 0) / 100) : 0;
    for (const q of cells) {
      result.contours.push(segRoundSquare(q.c, -q.r, H, r));
      // the hole keeps the pixel's proportions: same roundness relative to its size
      if (t > 0) { const Hi = Math.max(0, H - t); result.contours.push(segRoundSquare(q.c, -q.r, Hi, H > 0 ? r * Hi / H : 0, true)); }
    }
  } else if (st === 'hlines' || st === 'vlines') {
    const on = new Set(cells.map(q => q.r * MAXC + q.c)), jr = grid.baseline - 1;
    const r2 = Math.min(wt, 1) / 2;
    if (st === 'hlines') for (let r = 0; r < grid.rows; r++) for (let c = 0; c < MAXC;) {
      if (!on.has(r * MAXC + c)) { c++; continue; }
      let e = c; while (e + 1 < MAXC && on.has(r * MAXC + e + 1)) e++;
      const x0 = c - 0.5, x1 = e + 0.5;
      const flatL = r === jr && !!join.l && Math.abs(x0 - M.L) < 1e-9, flatR = r === jr && !!join.r && Math.abs(x1 - M.R) < 1e-9;
      result.contours.push(segPillH(x0, x1, -r, r2, flatL, flatR));
      c = e + 1;
    } else for (let c = 0; c < MAXC; c++) for (let r = 0; r < grid.rows;) {
      if (!on.has(r * MAXC + c)) { r++; continue; }
      let e = r; while (e + 1 < grid.rows && on.has((e + 1) * MAXC + c)) e++;
      result.contours.push(segPillV(c, -e - 0.5, -r + 0.5, r2));
      r = e + 1;
    }
  } else for (const q of cells) for (const C of styleElement(st, q.c, -q.r, size, wt, q.n)) result.contours.push(C);
  result.bbox = segsBBox(result.contours);
  return result;
}
