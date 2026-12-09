// Builds variable TTF/WOFF files and records direct evaluations at random axis locations,
// so check_varfont.py can compare fontTools' interpolation with the exact geometry.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'src', 'js');
const code = ['00-core.js','10-glyphs.js','20-geometry.js','25-styles.js','30-model.js','40-font.js','45-varfont.js','48-vector.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  + '\n;globalThis.api={newProject,buildVariableTTF,buildWOFF,vfSpec,vfGlyphEvaluator,fontPlan,emptyBits,bitsFromCells,STYLES};';
const ctx = { console, Blob, Response, CompressionStream, TextEncoder, Date, Math };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
(async () => {
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const variants = {
    vf_default: p => p,
    vf_mono_thick: p => { p.proportional = false; p.shape.thickness = 25; return p; },
    vf_nomerge: p => { p.shape.merge = false; p.shape.roundness = 100; return p; },
    vf_hmerge_nodiag: p => { p.shape.mergeDir = 'h'; p.shape.diagonal = false; p.shape.gap = 0; return p; },
    vf_over: p => { p.shape.roundness = 400; p.shape.join = 400; p.shape.gap = 80; p.shape.thickness = 120; p.shape.outline = true; return p; },
    vf_square: p => { p.shape.roundness = 0; p.shape.join = 0; p.shape.gap = 0; p.shape.thickness = 0; return p; },
  };
  for (const st of ['monoline', 'hlines', 'vlines', 'dots', 'halftone', 'rings', 'diamonds', 'plus', 'cross',
    'squares', 'frames', 'stars', 'sparkles', 'hexagons', 'triangles', 'slashes', 'targets', 'leaves'])
    variants['vf_' + st] = p => { p.shape.style = st; return p; };
  variants.vf_sep = p => { p.shape.liquid = false; return p; };
  variants.vf_sep_outline = p => { p.shape.liquid = false; p.shape.outline = true; p.shape.thickness = 12; p.shape.roundness = 50; return p; };
  variants.vf_rings_mono = p => { p.shape.style = 'rings'; p.proportional = false; p.shape.dot = 100; p.shape.weight = 100; return p; };
  const expected = {};
  for (const [k, f] of Object.entries(variants)) {
    const p = f(A.newProject(false));
    const t0 = Date.now();
    const r = A.buildVariableTTF(p);
    const w = await A.buildWOFF(r.bytes);
    fs.writeFileSync(path.join(out, k + '.ttf'), r.bytes);
    fs.writeFileSync(path.join(out, k + '-vf.woff'), w);
    console.log(k, 'ttf', r.bytes.length, 'woff', w.length, 'tuples', r.info.tuples, JSON.stringify(r.info.axes), 'outline ignored', r.info.outlineIgnored, (Date.now() - t0) + 'ms');
    // expected outlines at random locations for a sample of glyphs
    const plan = A.fontPlan(p), spec = A.vfSpec(p), axes = spec.axes;
    const samples = [];
    for (let s = 0; s < 6; s++) {
      const loc = {}; const vals = axes.map(a => { const v = a.min + rnd() * (a.max - a.min); loc[a.tag] = v; return v; });
      const glyphs = {};
      for (const e of plan.entries.filter((_, i) => i % 7 === 0)) {
        const ev = A.vfGlyphEvaluator(p, spec, e)(vals);
        glyphs[e.name] = { adv: e.def.mark ? 0 : ev.adv, pts: ev.contours.flat().map(q => [q.x, q.y]) };
      }
      samples.push({ loc, glyphs });
    }
    expected[k] = samples;
  }
  fs.writeFileSync(path.join(out, 'vf-expected.json'), JSON.stringify(expected));
})();
