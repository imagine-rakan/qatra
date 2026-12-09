// Renders an inspection sheet of all Arabic forms + a specimen to tests/out/*.svg
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'src', 'js');
const code = ['00-core.js','10-glyphs.js','20-geometry.js','30-model.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
 + ';globalThis.api={newProject,specimenSvg,REGISTRY,glyphOutline,segsToD,lineBox};';
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code, ctx);
const A = ctx.api, p = A.newProject(false);
p.preview.size = 96;
p.preview.text = process.argv[2] || 'ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي\nبببب تتتت جججج سسسس صصصص طططط عععع\nفففف قققق كككك لللل مممم نننن هههه يييي\nلا لأ لإ لآ ة ى ئ ؤ ء أ إ آ ـــ ، ؛ ؟\nمحمد يكتب بالعربية الجميلة\n٠١٢٣٤٥٦٧٨٩';
fs.writeFileSync(path.join(__dirname, 'out', 'arabic-sheet.svg'), A.specimenSvg(p));
