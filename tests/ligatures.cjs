// Ligatures: read from a font's GSUB, kept in the project, used by the shaper and exported.
const fs = require('fs'), vm = require('vm'), path = require('path');
let code = '';
for (const f of ['00-core.js', '10-glyphs.js', '20-geometry.js', '25-styles.js', '30-model.js', '40-font.js', '45-varfont.js', '48-vector.js', '49-restore.js'])
  code += fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8') + '\n';
code += 'globalThis.A={newProject,serializeProject,parseProject,buildOTF,buildVariableTTF,sfntTables,fontLigatures,addLigatures,shapeLine,glyphDef,joinOf,ligId,allGlyphIds,qatraFontInfo,projectFromFont,gidOf};';
vm.runInThisContext(code);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('  ok', m); };
const cps = s => [...s].map(c => c.codePointAt(0));
const bar = () => { const b = new Uint8Array(20 * 24); for (let c = 0; c < 8; c++) b[10 * 20 + c] = 1; return b; };
(async () => {
  const p = A.newProject(false);
  const want = [
    { seq: [0x644, 0x645], jp: false, jn: true },  // lam-meem, start of a word
    { seq: [0x644, 0x62D], jp: false, jn: false }, // lam-hah alone
    { seq: [0x66, 0x69], jp: false, jn: false },   // fi
    { seq: [0x628, 0x645, 0x62D], jp: true, jn: false } // three letters at the end of a word
  ];
  ok(A.addLigatures(p, want) === 4, 'four ligatures added');
  ok(A.addLigatures(p, want) === 0, 'duplicates ignored');
  for (const l of p.ligatures) p.glyphs.set(l.id, bar());
  const lm = A.ligId([0x644, 0x645], false, true);
  ok(A.joinOf(lm).l === true && !A.joinOf(lm).r, 'joining read from the id');
  ok(A.glyphDef(p, lm).label === 'لم' && A.allGlyphIds(p).includes(lm), 'glyph def and id list');

  // shaping: only in the matching joining context
  const ids = s => A.shapeLine(p, cps(s)).map(it => it.id);
  ok(ids('لمس').includes(lm), 'لم at the start of لمس uses the ligature');
  ok(!ids('علم').includes(lm), 'final لم in علم does not');
  ok(ids('لح').includes(A.ligId([0x644, 0x62D], false, false)), 'isolated لح');
  ok(ids('office').includes(A.ligId([0x66, 0x69], false, false)), 'fi in office');
  ok(ids('صبمح').includes(A.ligId([0x628, 0x645, 0x62D], true, false)), 'three-letter final ligature');
  ok(A.shapeLine(p, cps('لَم')).every(it => it.id !== lm), 'a mark between the letters keeps them apart');

  // project round trip
  const json = A.serializeProject(p), q = A.parseProject(json).project;
  ok(q.ligatures.length === 4 && A.serializeProject(q) === json, 'project round trip');
  let bad = false;
  try { const o = JSON.parse(json); o.ligatures[0].seq = [0x644, 0x64E]; A.parseProject(JSON.stringify(o)); } catch (e) { bad = true; }
  ok(bad, 'a ligature with a mark is refused');

  // export, then read the ligatures back from the font's GSUB
  for (const [kind, bytes] of [['OTF', A.buildOTF(p).bytes], ['variable TTF', A.buildVariableTTF(p).bytes]]) {
    const t = await A.sfntTables(bytes);
    const got = A.fontLigatures(t);
    const key = l => l.seq.join(',') + (l.jp ? 'r' : '') + (l.jn ? 'l' : '');
    for (const w of want) ok(got.some(g => key(g) === key(w)), kind + ' GSUB has ' + String.fromCodePoint(...w.seq) + ' ' + key(w));
    ok(!got.some(g => g.seq.length === 2 && g.seq[0] === 0x644 && g.seq[1] === 0x627), kind + ': built-in lam-alef left out');
    const r = A.projectFromFont(A.qatraFontInfo(t));
    ok(r.ligatures.length === 4, kind + ' reopens with its ligatures');
  }
  // an empty ligature is not exported
  const e = A.newProject(false);
  A.addLigatures(e, [{ seq: [0x66, 0x6C], jp: false, jn: false }]);
  ok(A.fontLigatures(await A.sfntTables(A.buildOTF(e).bytes)).every(g => g.seq[1] !== 0x6C), 'undrawn ligature not exported');
  console.log(fails ? fails + ' FAILED' : 'all ligature tests passed');
  process.exitCode = fails ? 1 : 0;
})();
