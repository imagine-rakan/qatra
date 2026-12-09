// Arabic marks (tashkeel): layout anchors, stacking, lam-alef with marks, old projects, GDEF/GPOS.
const fs = require('fs'), vm = require('vm'), path = require('path');
let code = '';
for (const f of ['00-core.js', '10-glyphs.js', '20-geometry.js', '25-styles.js', '30-model.js', '40-font.js', '45-varfont.js', '48-vector.js'])
  code += fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8') + '\n';
code += 'globalThis.A={newProject,layoutText,inkBox,glyphOutline,serializeProject,parseProject,buildOTF,buildVariableTTF,gidOf,REGISTRY,MARK_GAP};';
vm.runInThisContext(code);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('  ok', m); };
const near = (a, b, m) => ok(Math.abs(a - b) < 1e-6, m + ': ' + a + ' vs ' + b);
const p = A.newProject(false);
ok(A.REGISTRY.filter(d => d.mark).length === 12, '12 marks in the registry');
const items = t => A.layoutText(p, t).lines[0].items;
// beh + fatha: centred over the ink, bottom one cell above the top
{
  const [b] = items('بَ'), base = A.inkBox(p, b.id), m = b.marks[0], mk = A.inkBox(p, m.id);
  ok(b.marks.length === 1 && m.id === A.gidOf(0x064E), 'fatha rides on beh');
  near(mk.cx + m.dx, base.cx, 'fatha centred');
  near(mk.bottom + m.dy, base.top + A.MARK_GAP, 'fatha one cell above beh');
}
// kasra below
{
  const [b] = items('بِ'), base = A.inkBox(p, b.id), m = b.marks[0], mk = A.inkBox(p, m.id);
  near(mk.top + m.dy, base.bottom - A.MARK_GAP, 'kasra one cell below beh');
}
// tall base: fatha above alef sits higher than on beh
{
  const [a] = items('اَ'), [b] = items('بَ');
  ok(a.marks[0].dy > b.marks[0].dy, 'fatha climbs over alef');
}
// shadda first, fatha stacked on it, whatever the typed order
for (const t of ['بَّ', 'بَّ']) {
  const [b] = items(t), [s, f] = b.marks, sb = A.inkBox(p, s.id), fb = A.inkBox(p, f.id);
  ok(s.id === A.gidOf(0x0651) && f.id === A.gidOf(0x064E), 'shadda before fatha');
  near(fb.bottom + f.dy, sb.top + s.dy + A.MARK_GAP, 'fatha stacked on shadda');
}
// marks between lam and alef keep the ligature
{
  const it = items('لَا');
  ok(it.length === 1 && it[0].id === A.gidOf(0xFEFB) && it[0].marks.length === 1, 'lam + fatha + alef stays a lam-alef');
}
// joining across marks: beh+fatha+teh gives initial + final forms
{
  const it = items('بَت');
  ok(it.some(i => i.id === A.gidOf(0xFE91)) && it.some(i => i.id === A.gidOf(0xFE96)), 'marks are transparent to joining');
}
// a lone mark is drawn on its own; an undrawn mark is reported
{
  ok(items('َ')[0].id === A.gidOf(0x064E), 'lone mark shown');
  const q = A.newProject(true); q.glyphs.set(A.gidOf(0x0628), p.glyphs.get(A.gidOf(0x0628)));
  q.glyphs.set(A.gidOf(0xFE8F), p.glyphs.get(A.gidOf(0xFE8F)));
  ok(A.layoutText(q, 'بَ').missing.includes('َ'), 'undrawn mark listed as missing');
}
// preview grows for marks above the line
ok(A.layoutText(p, 'آُ').above > 0 || A.layoutText(p, 'لُ').above > 0, 'room above for stacked marks');
// old projects get starter marks; new saves keep erased ones erased
{
  const j = JSON.parse(A.serializeProject(p));
  for (const k of Object.keys(j.glyphs)) if (A.REGISTRY.find(d => d.id === k && d.mark)) delete j.glyphs[k];
  j.version = 1;
  const old = A.parseProject(JSON.stringify(j)).project;
  ok(old.glyphs.get(A.gidOf(0x064E)).some(Boolean), 'v1 project gets starter marks');
  j.version = 2;
  ok(!A.parseProject(JSON.stringify(j)).project.glyphs.get(A.gidOf(0x064E)).some(Boolean), 'v2 project keeps marks erased');
}
// fonts
const otf = A.buildOTF(p);
ok(otf.info.features.includes('mark') && otf.info.features.includes('mkmk'), 'OTF has mark and mkmk');
fs.writeFileSync(path.join(__dirname, 'out/marks.otf'), Buffer.from(otf.bytes));
const vf = A.buildVariableTTF(p);
fs.writeFileSync(path.join(__dirname, 'out/marks-vf.ttf'), Buffer.from(vf.bytes));
// expected offsets for the HarfBuzz check (font units)
const P = 1000 / p.grid.rows, exp = {};
for (const t of ['بَ', 'بِ', 'اَ', 'بَّ', 'تُ', 'لًا']) {
  const it = items(t).filter(i => i.marks);
  exp[t] = it.flatMap(i => i.marks.map(m => [Math.round((m.dx) * P), Math.round(m.dy * P)]));
}
fs.writeFileSync(path.join(__dirname, 'out/marks-expect.json'), JSON.stringify(exp));
console.log(fails ? fails + ' FAILURES' : 'ALL MARK TESTS PASSED');
process.exitCode = fails ? 1 : 0;
