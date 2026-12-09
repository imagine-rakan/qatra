// Builds fonts (with an emoji + PUA symbol) and expected preview widths for tests/fontcheck.html
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'src', 'js');
const code = ['00-core.js','10-glyphs.js','20-geometry.js','30-model.js','40-font.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  + ';globalThis.api={newProject,buildOTF,buildWOFF,layoutText,reindexSymbols,bitsFromCells};';
const ctx = { console, Blob, Response, CompressionStream, Date, Math }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api;
(async () => {
  const out = {};
  for (const [name, mod] of Object.entries({ solid: p => p, outline: p => { p.shape.outline = true; p.shape.thickness = 15; }, mono: p => { p.proportional = false; p.shape.thickness = 30; } })) {
    const p = A.newProject(false); mod(p);
    p.symbols.push({ id: 'U+1F600', cp: 0x1F600, name: 'smile' }, { id: 'U+E000', cp: 0xE000, name: 'star' }); A.reindexSymbols(p);
    p.glyphs.set('U+1F600', A.bitsFromCells([[1,3],[5,3],[1,6],[2,7],[3,7],[4,7],[5,6]]));
    p.glyphs.set('U+E000', A.bitsFromCells([[3,2],[2,4],[4,4],[3,6]]));
    const r = A.buildOTF(p); const w = await A.buildWOFF(r.bytes);
    fs.writeFileSync(path.join(__dirname, 'out', name + '.otf'), r.bytes); fs.writeFileSync(path.join(__dirname, 'out', name + '.woff'), w);
    const texts = ['Qatra liquid pixels', 'سلام من قطرة بكسل', 'يكتب بالعربية', 'ABC xyz 0123 ٤٥٦', '\u{1F600}'];
    p.preview.tracking = 0;
    out[name] = texts.map(t => ({ t, em: A.layoutText(p, t).width / p.grid.rows }));
  }
  fs.writeFileSync(path.join(__dirname, 'out', 'expected.json'), JSON.stringify(out));
  console.log('ok');
})();
