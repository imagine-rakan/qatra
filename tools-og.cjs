// Maintainer tool: renders og-image.svg (1200x630) from the app's own geometry; convert with headless Chrome.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, 'src', 'js');
const code = ['00-core.js','10-glyphs.js','20-geometry.js','30-model.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  + ';globalThis.api={newProject,layoutText,glyphOutline,segsToD,lineBox};';
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api, p = A.newProject(false);
Object.assign(p.shape, { roundness: 60, join: 55, gap: 12 });
function block(text, k, x0, y0, rtl) {
  const L = A.layoutText(p, text), box = A.lineBox(p); let out = '';
  for (const it of L.lines[0].items) { const o = A.glyphOutline(p, it.id); out += A.segsToD(o.contours, it.L - (x0 / k + it.x - (rtl ? L.width : 0)), box.top + y0 / k, k, 2); }
  return { d: out, w: L.width * k };
}
const lat = block('Qatra', 24, 90, 20), ar = block('قطرة', 24, 1110, 230, true);
const logo = fs.readFileSync(path.join(__dirname, 'src', 'logo-path.txt'), 'utf8').trim();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#121316"/>
<path fill="#ecebe6" d="${lat.d}"/>
<path fill="#3cc4cf" d="${ar.d}"/>
<g transform="translate(110 330) scale(1.9)"><path fill="#3cc4cf" d="${logo}"/></g>
<text x="90" y="595" fill="#a3a3ab" font-family="Consolas, monospace" font-size="30">liquid pixel type designer · Latin + Arabic · SVG / OTF / WOFF</text>
</svg>`;
fs.writeFileSync(path.join(__dirname, 'og-image.svg'), svg);
console.log('og-image.svg written');
