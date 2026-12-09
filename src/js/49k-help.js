/* ===================== Tooltips, export notes and the export report =====================
   Every control with a data-tip (or a title, which becomes a data-tip on first hover so the
   browser's own tooltip does not double it) shows a styled tooltip on hover and keyboard focus.
   data-tip is translated like title (see I18N_ATTRS). */

const TIPS = {
  lang: 'Switch the interface between Arabic and English',
  'fx-pick': 'Pick a TTF, OTF, WOFF or WOFF2 file; its letters become smooth outlines with effects',
  'keys-btn': 'Keyboard shortcuts',
  'tg-left': 'Show or hide the settings panel (more room for drawing)',
  'tg-pv': 'Show or hide the preview panel (more room for drawing)',
  undo: 'Undo the last change',
  redo: 'Redo what you undid',
  theme: 'Switch between the light and dark theme',
  'tab:look': 'Pixel styles, and effects for traced outlines',
  'tab:grid': 'Grid size and baseline of every letter',
  'tab:font': 'Redraw an existing font in the grid, or reopen a Qatra font',
  'tab:symbols': 'Add your own symbols and icons to the font',
  'tab:file': 'Export fonts and SVG images',
  'tab:project': 'Start a new project, save it, or open a project or font',
  'fx-exit': 'Leave the traced outlines and draw pixels again (undo brings them back)',
  'src-pick': 'Choose a TTF, OTF, WOFF or WOFF2 font from your device',
  'src-apply': 'Redraw the alphabet from the chosen font with these options',
  'src-qatra-open': 'Open the drawing and settings stored inside this font',
  'sym-add': 'Add a symbol for the character above, then draw it in the editor',
  'sym-random': 'Make a symbol with a random pattern',
  'ex-glyph': 'Download the letter open in the editor as an SVG image',
  'ex-alpha': 'Download every drawn letter on one SVG sheet',
  'ex-spec': 'Download the preview text as an SVG image',
  'ex-otf': 'Font to install on Windows and macOS and use in design apps',
  'ex-woff': 'Compressed font for websites (@font-face)',
  'ex-vttf': 'Font with sliders (axes) for the settings of the current style',
  'ex-vwoff': 'Variable font, compressed for websites',
  'pj-new': 'Start again from the default settings (undo brings the project back)',
  'pj-save': 'Save the whole project as a file you can open later',
  'pj-open': 'Open a saved JSON project or a font exported from Qatra',
  'pj-starter': 'Replace every letter with the starter drawings',
  'pj-blank': 'Empty every letter to draw from nothing',
  'z-in': 'Zoom in (or Ctrl + mouse wheel)',
  'z-out': 'Zoom out (or Ctrl + mouse wheel)',
  'z-fit': 'Fit the grid to the drawing area',
  prev: 'Previous letter',
  next: 'Next letter',
  't-mirror': 'Flip the letter left to right',
  't-left': 'Move the letter (or the picked pixels) one cell left',
  't-right': 'Move the letter (or the picked pixels) one cell right',
  't-up': 'Move the letter (or the picked pixels) one cell up',
  't-down': 'Move the letter (or the picked pixels) one cell down',
  't-clear': 'Erase the whole letter',
  'tool:draw': 'Draw: click or drag to fill cells (right-drag erases)',
  'tool:erase': 'Erase: click or drag to empty cells',
  'look:pixel': 'Letters drawn in the pixel grid, with the pixel styles',
  'look:vector': 'A ready font’s smooth letters with effects: corners, outline, stripes, shadows, lines',
  'style:pixel': 'Square pixels that melt together with liquid joins',
  'style:monoline': 'Round-ended strokes through the pixel centres',
  'style:hlines': 'Each row of pixels becomes a horizontal stripe',
  'style:vlines': 'Each column of pixels becomes a vertical stripe',
  'style:dots': 'A round dot in every cell',
  'style:halftone': 'Dots that grow where pixels cluster',
  'style:rings': 'A hollow ring in every cell',
  'style:diamonds': 'A diamond in every cell',
  'style:plus': 'A plus sign in every cell',
  'style:cross': 'A cross in every cell',
  'style:squares': 'A square in every cell, with gaps between them',
  'style:frames': 'A hollow square in every cell',
  'style:stars': 'A five-pointed star in every cell',
  'style:sparkles': 'A four-pointed sparkle in every cell',
  'style:hexagons': 'A hexagon in every cell, like a honeycomb',
  'style:triangles': 'A triangle in every cell',
  'style:slashes': 'A diagonal bar in every cell',
  'style:targets': 'A ring with a dot inside in every cell',
  'style:leaves': 'A leaf shape from corner to corner in every cell'
};
/* the tooltip text of an element, set once as data-tip */
function tipKey(el) {
  const lm = el.querySelector && el.querySelector('input[name=lookmode]');
  if (lm && el.tagName === 'LABEL') return 'look:' + lm.value;
  if (el.id && TIPS[el.id]) return el.id;
  if (el.dataset.tab && el.getAttribute('role') === 'tab') return 'tab:' + el.dataset.tab;
  if (el.dataset.style) return 'style:' + el.dataset.style;
  const r = el.querySelector && el.querySelector('input[name=tool]');
  if (r && el.tagName === 'LABEL') return 'tool:' + r.value;
  return null;
}
function applyTips(root) {
  for (const el of root.querySelectorAll('button, label')) {
    const k = tipKey(el);
    if (k && TIPS[k] && !el.hasAttribute('data-tip')) { el.setAttribute('data-tip', TIPS[k]); el.removeAttribute('title'); }
  }
}
const TIP = { el: null, target: null, timer: 0 };
function tipText(el) {
  if (el.hasAttribute('title')) {
    // the English original of a translated title, so switching language still works
    const rec = I18N.attr.get(el), v = el.getAttribute('title');
    const en = rec && rec.title && v === rec.title.out ? rec.title.en : v;
    el.removeAttribute('title');
    if (en) el.setAttribute('data-tip', en);
  }
  return el.getAttribute('data-tip') || '';
}

/* ---------- keyboard shortcuts: one table drives the keys, the tooltip badges and the list ----------
   Letters are matched by e.code, so they work the same on an Arabic keyboard layout. */
const SHORTCUTS = [
  // Ctrl+N belongs to the browser (new window) in most of them, so Alt+N does the same
  { group: 'Project', keys: ['Ctrl', 'N'], what: 'New project', tip: 'pj-new', code: ['KeyN'], ctrl: true, run: () => $('pj-new').click() },
  { group: 'Project', keys: ['Alt', 'N'], what: 'New project (when the browser keeps Ctrl+N)', code: ['KeyN'], alt: true, run: () => $('pj-new').click() },
  { group: 'Project', keys: ['Ctrl', 'S'], what: 'Save the project (JSON file)', tip: 'pj-save', code: ['KeyS'], ctrl: true, run: () => $('pj-save').click() },
  { group: 'Project', keys: ['Ctrl', 'G'], what: 'Export the font as OTF', tip: 'ex-otf', code: ['KeyG'], ctrl: true, run: () => $('ex-otf').click() },
  { group: 'Tools', keys: ['B'], what: 'Draw tool', tip: 'tool:draw', code: ['KeyB'], run: () => pickTool('draw') },
  { group: 'Tools', keys: ['E'], what: 'Erase tool', tip: 'tool:erase', code: ['KeyE'], run: () => pickTool('erase') },
  { group: 'Tools', keys: ['V'], what: 'Move tool', tip: 'tool:move', code: ['KeyV', 'KeyM'], run: () => pickTool('move') },
  { group: 'Tools', keys: ['H'], what: 'Mirror the letter', tip: 't-mirror', code: ['KeyH'], run: () => $('t-mirror').click() },
  { group: 'Tools', keys: ['Shift', '←'], what: 'Shift the letter left', tip: 't-left', code: ['ArrowLeft'], shift: true, run: () => $('t-left').click() },
  { group: 'Tools', keys: ['Shift', '→'], what: 'Shift the letter right', tip: 't-right', code: ['ArrowRight'], shift: true, run: () => $('t-right').click() },
  { group: 'Tools', keys: ['Shift', '↑'], what: 'Shift the letter up', tip: 't-up', code: ['ArrowUp'], shift: true, run: () => $('t-up').click() },
  { group: 'Tools', keys: ['Shift', '↓'], what: 'Shift the letter down', tip: 't-down', code: ['ArrowDown'], shift: true, run: () => $('t-down').click() },
  { group: 'Tools', keys: ['Shift', 'Delete'], what: 'Clear the letter', tip: 't-clear', code: ['Delete', 'Backspace'], shift: true, run: () => $('t-clear').click() },
  { group: 'Tools', keys: ['Ctrl', 'Z'], what: 'Undo', tip: 'undo' },
  { group: 'Tools', keys: ['Ctrl', 'Shift', 'Z'], what: 'Redo', tip: 'redo' },
  { group: 'Letters', keys: ['['], what: 'Previous letter', tip: 'prev', code: ['BracketLeft', 'PageUp'], run: () => $('prev').click() },
  { group: 'Letters', keys: [']'], what: 'Next letter', tip: 'next', code: ['BracketRight', 'PageDown'], run: () => $('next').click() },
  { group: 'View', keys: ['+'], what: 'Zoom in', tip: 'z-in', code: ['Equal', 'NumpadAdd'], anyShift: true, run: () => stepZoom(1) },
  { group: 'View', keys: ['−'], what: 'Zoom out', tip: 'z-out', code: ['Minus', 'NumpadSubtract'], anyShift: true, run: () => stepZoom(-1) },
  { group: 'View', keys: ['0'], what: 'Fit the grid', tip: 'z-fit', code: ['Digit0', 'Numpad0'], run: () => setZoom(1) },
  { group: 'View', keys: ['1'], what: 'Settings panel', tip: 'tg-left', code: ['Digit1', 'Numpad1'], run: () => $('tg-left').click() },
  { group: 'View', keys: ['2'], what: 'Preview panel', tip: 'tg-pv', code: ['Digit2', 'Numpad2'], run: () => $('tg-pv').click() },
  { group: 'View', keys: ['F'], what: 'Focus: hide or show both panels', code: ['KeyF'], run: () => { const all = panels.left || panels.pv; setPanels(!all, !all); } },
  { group: 'View', keys: ['?'], what: 'This list of shortcuts', tip: 'keys-btn', code: ['Slash'], shift: true, run: () => showShortcuts() },
];
const SHORTCUT_TIP = {};
for (const s of SHORTCUTS) if (s.tip) SHORTCUT_TIP[s.tip] = s.keys;
const kbdChips = keys => h('span', { class: 'kbd-row', dir: 'ltr' }, ...keys.map(k => h('kbd', { text: k })));
function pickTool(v) {
  const r = document.querySelector('input[name=tool][value=' + v + ']');
  if (!r || r.disabled || r.checked) return;
  r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true }));
}
// e.code where the keyboard gives it; otherwise the character (some devices and remote tools send no code)
const CODE_KEYS = { Equal: ['=', '+'], NumpadAdd: ['+'], Minus: ['-', '_', '−'], NumpadSubtract: ['-'], BracketLeft: ['['], BracketRight: [']'], Slash: ['/', '?'] };
function codeMatch(c, e) {
  if (e.code) return e.code === c;
  if (/^Key[A-Z]$/.test(c)) return e.key.toLowerCase() === c.slice(3).toLowerCase();
  if (/^(Digit|Numpad)\d$/.test(c)) return e.key === c.slice(-1);
  return (CODE_KEYS[c] || [c]).includes(e.key);
}
function onShortcut(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (e.defaultPrevented || e.repeat && !(e.code || e.key).startsWith('Arrow')) return;
  const t = e.target;
  // Ctrl and Alt shortcuts work everywhere, the single keys not while typing
  if (!mod && !e.altKey && t && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' ||
    (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(t.type)))) return;
  if (document.querySelector('dialog[open]') && !(e.code === 'Slash' && e.shiftKey)) return;
  const s = SHORTCUTS.find(x => x.run && x.code.some(c => codeMatch(c, e)) && !!x.ctrl === mod && !!x.alt === e.altKey &&
    (x.anyShift || !!x.shift === e.shiftKey));
  if (!s) return;
  e.preventDefault(); hideTip(); s.run();
}
function showShortcuts() {
  const dlg = $('report');
  if (dlg.open) { dlg.close(); return; }
  const body = [h('h2', { id: 'report-title', text: 'Keyboard shortcuts' })];
  for (const g of ['Project', 'Tools', 'Letters', 'View']) {
    body.push(h('h3', { class: 'rep-h', text: g }));
    body.push(h('dl', { class: 'keys-list' }, ...SHORTCUTS.filter(s => s.group === g).flatMap(s => [h('dt', {}, kbdChips(s.keys)), h('dd', { text: s.what })])));
  }
  body.push(h('p', { class: 'hint', text: 'Single-key shortcuts do not work while you type in a text box; Ctrl shortcuts do.' }));
  const close = h('button', { type: 'button', class: 'primary', text: 'OK', onclick: () => dlg.close() });
  body.push(h('div', { class: 'btns rep-btns' }, close));
  $('report-body').replaceChildren(...body);
  dlg.showModal(); close.focus();
}
function showTip(el, now) {
  clearTimeout(TIP.timer);
  const go = () => {
    const text = tipText(el);
    if (!text || !el.isConnected) return hideTip();
    const t = TIP.el;
    const keys = SHORTCUT_TIP[tipKey(el)];
    t.replaceChildren(text, ...(keys ? [kbdChips(keys)] : []));
    TIP.target = el;
    el.setAttribute('aria-describedby', 'tip');
    t.classList.add('show');
    const r = el.getBoundingClientRect(), w = t.offsetWidth, hgt = t.offsetHeight, m = 8;
    let x = r.left + r.width / 2 - w / 2, y = r.top - hgt - m;
    if (y < 4) y = r.bottom + m;
    x = Math.max(6, Math.min(x, innerWidth - w - 6));
    t.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  };
  if (now) go(); else TIP.timer = setTimeout(go, 380);
}
function hideTip() {
  clearTimeout(TIP.timer);
  if (TIP.target) TIP.target.removeAttribute('aria-describedby');
  TIP.target = null;
  if (TIP.el) TIP.el.classList.remove('show');
}
const TIP_SEL = '[data-tip], [title]';
function initTips() {
  TIP.el = h('div', { id: 'tip', class: 'tip', role: 'tooltip' });
  document.body.append(TIP.el);
  applyTips(document.body);
  new MutationObserver(list => { for (const r of list) for (const n of r.addedNodes) if (n.nodeType === 1) applyTips(n.parentElement || n); })
    .observe(document.body, { subtree: true, childList: true });
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest && e.target.closest(TIP_SEL);
    if (el === TIP.target) return;
    if (!el || el.closest('#tip')) { hideTip(); return; }
    hideTip(); showTip(el, false);
  });
  document.addEventListener('pointerdown', hideTip, true);
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  document.addEventListener('focusin', e => {
    const el = e.target.closest && e.target.closest(TIP_SEL);
    if (el && e.target.matches(':focus-visible')) showTip(el, true); else hideTip();
  });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('keydown', onShortcut);
  $('keys-btn').addEventListener('click', showShortcuts);
}

/* ---------- the export report: what went into the file and what did not ---------- */
function glyphChar(def) {
  if (def.lig) return def.label;
  if (def.symbol) return charOf(def.cp);
  if (def.mark) return '◌' + charOf(def.cp);
  return charOf(def.cp);
}
const listChars = (defs, n) => defs.slice(0, n).map(glyphChar).join(' ') + (defs.length > n ? ' …' : '');
/* glyphs left out of a font because nothing is drawn in them, by kind */
function undrawnReport(p) {
  const out = [];
  const empty = allGlyphIds(p).filter(id => id !== gidOf(0x20) && !isDesigned(p, id)).map(id => glyphDef(p, id)).filter(Boolean);
  const kinds = [
    ['Latin letters', d => d.group === 'Uppercase' || d.group === 'Lowercase'],
    ['Digits and punctuation', d => d.group === 'Digits' || d.group === 'Punctuation'],
    ['Arabic letters and forms', d => d.group === 'Arabic' || d.group === 'Lam-alef' || d.group === 'Arabic digits & marks'],
    ['Tashkeel', d => !!d.mark],
    ['Symbols', d => !!d.symbol],
    ['Ligatures', d => !!d.lig]
  ];
  const seen = new Set();
  for (const [name, f] of kinds) {
    const defs = empty.filter(d => !seen.has(d.id) && f(d));
    defs.forEach(d => seen.add(d.id));
    if (defs.length) out.push({ text: name + ' not drawn: ' + defs.length, chars: listChars(defs, 10) });
  }
  const rest = empty.filter(d => !seen.has(d.id));
  if (rest.length) out.push({ text: 'Other glyphs not drawn: ' + rest.length, chars: listChars(rest, 10) });
  return out;
}
/* drawn ligatures the font cannot use, because a letter inside them is not drawn in that form */
function ligaturesLeftOut(p) {
  const drawn = (p.ligatures || []).filter(l => isDesigned(p, l.id));
  const ok = cp => { const ar = ARABIC_BASE.get(cp); return ar ? null : isDesigned(p, directGlyphId(cp, p)); };
  return drawn.filter(l => ligParts(l.seq, l.jp, l.jn).some(q => {
    const ar = ARABIC_BASE.get(q.cp);
    if (!ar) return !ok(q.cp);
    const form = ar.type === 'C' ? 'isol' : q.jp && q.jn ? 'medi' : q.jn ? 'init' : q.jp ? 'fina' : 'isol';
    return !isDesigned(p, ar.forms[form] || ar.forms.isol);
  })).map(l => glyphDef(p, l.id));
}
const kb = n => (n < 1024 ? n + ' B' : Math.max(1, Math.round(n / 1024)) + ' KB');
/* summary of a font export: [done], [skipped] */
function fontReport(p, info, file, size, variable) {
  const done = [{ text: 'File: ' + file + ' (' + kb(size) + ')' }];
  const ids = allGlyphIds(p).filter(id => isDesigned(p, id)).map(id => glyphDef(p, id)).filter(Boolean);
  const n = f => ids.filter(f).length;
  done.push({ text: 'Glyphs: ' + info.glyphs + ' · characters: ' + info.mapped });
  const ar = n(d => d.group === 'Arabic' || d.group === 'Lam-alef'), la = n(d => d.group === 'Uppercase' || d.group === 'Lowercase');
  if (la) done.push({ text: 'Latin letters: ' + la });
  if (ar) done.push({ text: 'Arabic letters and forms: ' + ar });
  const mk = n(d => !!d.mark), sy = n(d => !!d.symbol), lgOut = ligaturesLeftOut(p), lg = n(d => !!d.lig) - lgOut.length;
  if (mk) done.push({ text: 'Tashkeel marks: ' + mk });
  if (sy) done.push({ text: 'Symbols: ' + sy });
  if (lg > 0) done.push({ text: 'Ligatures: ' + lg });
  if (variable) done.push({ text: 'Axes: ' + info.axes.map(a => a.tag + ' ' + a.min + '–' + a.max).join(', ') });
  done.push({ text: 'The project is inside the font, so it reopens in Qatra' });
  const skipped = undrawnReport(p);
  if (lgOut.length) skipped.push({ text: 'Ligatures with a letter form not drawn: ' + lgOut.length, chars: listChars(lgOut, 8) });
  if (variable) {
    const c = info.axes.filter(a => a.clamped);
    if (c.length) skipped.push({ text: 'Values above the axis limit were clamped: ' + c.map(a => a.tag + ' ' + a.def).join(', ') });
    if (info.outlineIgnored) skipped.push({ text: 'Outline-only mode is exported filled' });
  }
  skipped.push({ text: 'Not stored in fonts: preview tracking and colours, kerning and hinting' });
  return { done, skipped };
}
/* the popup: a short title, what was exported, what was not */
function showReport(title, rep) {
  const dlg = $('report');
  const list = (items, cls) => h('ul', { class: 'rep-list ' + cls }, ...items.map(it => h('li', {},
    h('span', { text: it.text }), it.chars ? h('span', { class: 'rep-chars', dir: 'auto', text: it.chars }) : '')));
  const body = [h('h2', { id: 'report-title', text: title })];
  body.push(h('h3', { class: 'rep-h ok', text: 'Exported' }), list(rep.done, 'ok'));
  if (rep.skipped.length) body.push(h('h3', { class: 'rep-h no', text: 'Not exported' }), list(rep.skipped, 'no'));
  const close = h('button', { type: 'button', class: 'primary', text: 'OK', onclick: () => dlg.close() });
  body.push(h('div', { class: 'btns rep-btns' }, close));
  $('report-body').replaceChildren(...body);
  if (!dlg.open) dlg.showModal();
  close.focus();
}
