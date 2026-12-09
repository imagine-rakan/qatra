// Loads the non-DOM part of the app into a Node VM context for testing.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(files) {
  const dir = path.join(__dirname, '..', 'src', 'js');
  const names = files || fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('9')).sort();
  let code = names.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  code += '\n;globalThis.__x = {' + ['polyBoolean','roundContour','glyphOutlineRaw','glyphMetricsRaw','bitsFromCells','contourArea','segsToD','segsBBox','offsetPoly','rectPoly'].filter(n => code.includes('function ' + n)).join(',') + '};';
  const ctx = { console, TextEncoder, TextDecoder, Math, Uint8Array, globalThis: null };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'app.js' });
  return ctx;
};
