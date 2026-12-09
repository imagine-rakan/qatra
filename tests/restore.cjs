// Fonts back into projects: the QTRA table round trip, and the grid read from older fonts.
const fs = require('fs'), vm = require('vm'), path = require('path');
let code = '';
for (const f of ['00-core.js', '10-glyphs.js', '20-geometry.js', '25-styles.js', '30-model.js', '40-font.js', '45-varfont.js', '48-vector.js', '49-restore.js'])
  code += fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8') + '\n';
code += 'globalThis.A={newProject,serializeProject,parseProject,buildOTF,buildWOFF,buildVariableTTF,assembleSfnt,sfntTables,qatraFontInfo,qatraGrid,projectFromFont,fontPlan,gidOf,REGISTRY,QATRA_TAG};';
vm.runInThisContext(code);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('  ok', m); };
// rebuild a font without the project table, like the exports made before it existed
const withoutTable = async bytes => {
  const t = await A.sfntTables(bytes), o = {};
  for (const [k, v] of t) if (k !== A.QATRA_TAG) o[k] = v;
  return A.assembleSfnt(o, new DataView(bytes.buffer, bytes.byteOffset).getUint32(0));
};
(async () => {
  const p = A.newProject(false);
  p.family = 'Round Trip'; p.grid = { cols: 9, rows: 16, baseline: 12 }; p.shape.style = 'dots'; p.shape.dot = 66;
  p.glyphs.set(A.gidOf(0x064E), new Uint8Array(p.glyphs.get(A.gidOf(0x064E)).length)); // fatha erased
  const json = A.serializeProject(p);
  for (const [kind, make] of [['OTF', async () => A.buildOTF(p).bytes], ['WOFF', async () => A.buildWOFF(A.buildOTF(p).bytes)], ['variable TTF', async () => A.buildVariableTTF(p).bytes]]) {
    const bytes = await make();
    const info = A.qatraFontInfo(await A.sfntTables(bytes));
    ok(info && info.project === json, kind + ' carries the project unchanged');
    const q = A.projectFromFont(info);
    ok(A.serializeProject(q) === json, kind + ' reopens as the same project');
    ok(info.cmap.has(0x41) && info.cmap.has(0x628) && info.cmap.has(0xFE91), kind + ' cmap read (A, beh, beh initial)');
  }
  // older fonts: grid from post + hhea, for several grids and outline thicknesses
  for (const [rows, baseline, th, style] of [[12, 9, 0, 'pixel'], [16, 12, 25, 'pixel'], [20, 15, 0, 'rings'], [24, 18, 40, 'pixel'], [7, 6, 0, 'pixel'], [13, 10, 10, 'pixel']]) {
    const q = A.newProject(false);
    q.grid = { cols: 7, rows, baseline }; q.shape.style = style; q.shape.thickness = th;
    for (const [kind, bytes] of [['OTF', A.buildOTF(q).bytes], ['VF', A.buildVariableTTF(q).bytes]]) {
      const old = await withoutTable(bytes);
      const info = A.qatraFontInfo(await A.sfntTables(old));
      ok(info && !info.project, kind + ' ' + rows + '/' + baseline + ' t' + th + ': still known as a Qatra font');
      const g = A.qatraGrid(info);
      const tExp = style === 'pixel' ? th / 100 : 0;
      ok(g && g.rows === rows && g.baseline === baseline && (kind === 'VF' || Math.abs(g.t - tExp) < 0.05),
        kind + ' grid read back: ' + (g ? g.rows + '/' + g.baseline + ' t' + g.t.toFixed(2) : 'none'));
    }
  }
  // outline-mode exports are not pixel grids
  // a font that is not Qatra's
  const other = A.assembleSfnt({ name: new Uint8Array([0, 0, 0, 0, 0, 6]) }, 0x00010000);
  ok(A.qatraFontInfo(await A.sfntTables(other)) === null, 'other fonts are not taken for Qatra fonts');
  ok(await A.sfntTables(new Uint8Array([1, 2, 3])) === null, 'junk is not a font');
  const big = A.buildOTF(p).bytes.slice(); big[12 + 8] = 0x7f; // damaged table offset
  let threw = false; try { await A.sfntTables(big); } catch (e) { threw = true; } ok(threw, 'damaged table directory rejected');
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exitCode = fails ? 1 : 0;
})();
