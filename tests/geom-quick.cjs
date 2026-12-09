const ctx = require('./load.cjs')(['00-core.js','20-geometry.js']);
const X = ctx.__x;
const grid = { cols: 7, rows: 12, baseline: 9 };
const shape = { roundness: 35, join: 40, gap: 10, thickness: 0, merge: true, mergeDir: 'both', diagonal: true, outline: false };
function run(name, cells, sh, join) {
  const b = X.bitsFromCells(cells);
  const o = X.glyphOutlineRaw(b, grid, Object.assign({}, shape, sh || {}), true, join || {});
  const areas = o.contours.map(segs => { // polygon area of on-curve+ctrl approx
    let a = 0, pts = segs.filter(s => s[0] !== 'Z').map(s => s[0]==='C' ? [s[5], s[6]] : [s[1], s[2]]);
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i+1)%pts.length]; a += p[0]*q[1]-q[0]*p[1]; }
    return +(a/2).toFixed(3);
  });
  console.log(name.padEnd(22), 'contours', o.contours.length, 'areas', JSON.stringify(areas), 'bad', o.bad, 'adv', o.metrics.adv.toFixed(2));
}
run('single', [[1,1]]);
run('pair H', [[1,1],[2,1]]);
run('L', [[1,1],[2,1],[1,2]]);
run('ring 3x3', [[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2]]);
run('2x2 block', [[0,0],[1,0],[0,1],[1,1]]);
run('diag', [[0,0],[1,1]]);
run('diag off', [[0,0],[1,1]], { diagonal: false });
run('X', [[0,0],[2,0],[1,1],[0,2],[2,2]]);
run('gap0 merge off', [[0,0],[1,0],[1,1]], { gap: 0, merge: false, diagonal: false });
run('outline single', [[1,1]], { outline: true, thickness: 12 });
run('outline ring', [[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2]], { outline: true, thickness: 12 });
run('thick ring', [[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2]], { thickness: 30 });
run('join both', [[0,8],[1,8],[2,8],[1,7]], {}, { l: 1, r: 1 });
run('join outline', [[0,8],[1,8],[2,8],[1,7]], { outline: true, thickness: 15 }, { l: 1, r: 1 });
run('H only', [[0,0],[1,0],[0,1],[1,1]], { mergeDir: 'h', diagonal: false });
run('big gap', [[0,0],[1,0],[1,1]], { gap: 95 });
run('huge round', [[0,0],[1,0]], { roundness: 400, join: 400 });
const t0 = Date.now(); const all = []; for (let r = 0; r < 24; r++) for (let c = 0; c < 20; c++) if ((r*7+c*3)%4) all.push([c,r]);
const g2 = { cols: 20, rows: 24, baseline: 18 };
const o = X.glyphOutlineRaw(X.bitsFromCells(all), g2, shape, true, {});
console.log('dense 20x24', o.contours.length, 'contours', Date.now() - t0, 'ms');
