// Generates the static logo path from the app's own geometry engine (run once; output pasted into the template).
const ctx = require('./load.cjs')(['00-core.js','20-geometry.js']);
const X = ctx.__x;
const art = ['...#...','..###..','.#####.','#######','###.###','##.####','.#####.','..###..'];
const cells = []; art.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && cells.push([c, r])));
const o = X.glyphOutlineRaw(X.bitsFromCells(cells), { cols: 7, rows: 8, baseline: 8 },
  { roundness: 70, join: 55, gap: 14, thickness: 0, merge: true, mergeDir: 'both', diagonal: true, outline: false }, false, {});
console.log(X.segsToD(o.contours, -0.5, 0.5, 10, 2));
