// Builds OTF + WOFF from the starter project in Node and writes them for fontTools checks.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'src', 'js');
const code = ['00-core.js','10-glyphs.js','20-geometry.js','25-styles.js','30-model.js','40-font.js','48-vector.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  + '\n;globalThis.api={newProject,buildOTF,buildWOFF,layoutText,specimenSvg,alphabetSvg,glyphSvg,REGISTRY,serializeProject,parseProject,glyphOutline,shapeLine,bidiReorder};';
const ctx = { console, Blob, Response, CompressionStream, TextEncoder, Date, Math };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api;
(async () => {
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const variants = {
    default: p => p,
    outline: p => { p.shape.outline = true; p.shape.thickness = 14; return p; },
    mono_thick: p => { p.proportional = false; p.shape.thickness = 25; p.shape.diagonal = false; return p; },
    st_sep: p => { p.shape.liquid = false; p.shape.gap = 0; return p; },
    st_sep_outline: p => { p.shape.liquid = false; p.shape.outline = true; p.shape.thickness = 14; return p; },
    st_monoline: p => { p.shape.style = 'monoline'; return p; },
    st_hlines: p => { p.shape.style = 'hlines'; return p; },
    st_dots: p => { p.shape.style = 'dots'; p.proportional = false; return p; },
    st_rings: p => { p.shape.style = 'rings'; return p; },
    st_cross: p => { p.shape.style = 'cross'; p.shape.weight = 100; return p; },
    extreme: p => { p.shape.roundness = 400; p.shape.join = 400; p.shape.gap = 80; p.family = 'قطرة Test ✓'; return p; },
  };
  for (const [k, f] of Object.entries(variants)) {
    const p = f(A.newProject(false));
    const t0 = Date.now();
    const r = A.buildOTF(p);
    const w = await A.buildWOFF(r.bytes);
    fs.writeFileSync(path.join(out, k + '.otf'), r.bytes);
    fs.writeFileSync(path.join(out, k + '.woff'), w);
    console.log(k, JSON.stringify(r.info), 'otf', r.bytes.length, 'woff', w.length, (Date.now()-t0)+'ms');
  }
  const p = A.newProject(false);
  fs.writeFileSync(path.join(out, 'specimen.svg'), A.specimenSvg(p));
  fs.writeFileSync(path.join(out, 'alphabet.svg'), A.alphabetSvg(p));
  const L = A.layoutText(p, p.preview.text);
  console.log('layout lines', L.lines.map(l => (l.rtl ? 'RTL ' : 'LTR ') + l.items.map(i => i.id || '?').join(' ')).join('\n'));
  console.log('missing', JSON.stringify(L.missing));
})();
