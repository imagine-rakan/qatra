/* ===================== Interface language =====================
   The interface is written in English. In Arabic, every text node and the title, aria-label and
   placeholder attributes are translated as they reach the page (a MutationObserver), so messages
   built at run time are covered too: whole strings from I18N_AR, patterns from I18N_RULES, and
   longer messages piece by piece (parts joined by " · " and sentence by sentence). The English
   original is kept per node, so switching back restores it. User content is never touched. */

const LANG_KEY = 'qatra.lang';
const I18N = { lang: 'en', text: new WeakMap(), attr: new WeakMap(), missing: new Set(), obs: null };
const I18N_ATTRS = ['title', 'aria-label', 'placeholder', 'data-tip'];
/* not translated: what the user typed or named, glyph characters, code */
const I18N_SKIP = '#text, #family, .ed-char, .sym-list .nm, .tile .lb, #editor text, script, style, textarea, code, #tip, .rep-chars';

function trCore(k) {
  const d = I18N_AR[k];
  if (d != null) return d;
  for (const [re, f] of I18N_RULES) { const m = re.exec(k); if (m) return f(m, x => trCore(x) ?? x); }
  if (k.includes(' · ')) return k.split(' · ').map(x => trCore(x) ?? x).join(' · ');
  const sent = k.split(/(?<=[.!?…])\s+(?=[A-Z0-9“(])/);
  if (sent.length > 1) return sent.map(x => trCore(x) ?? x).join(' ');
  if (k.endsWith('.') && I18N_AR[k.slice(0, -1)] != null) return I18N_AR[k.slice(0, -1)] + '.';
  for (const [re, f] of I18N_LATE) { const m = re.exec(k); if (m) return f(m, x => trCore(x) ?? x); }
  if (/[A-Za-z]{2}/.test(k)) I18N.missing.add(k);
  return null;
}
/* the Arabic for an English interface string (unchanged in English or when unknown) */
function tr(s) {
  if (I18N.lang !== 'ar' || typeof s !== 'string' || !/[A-Za-z]/.test(s)) return s;
  const k = s.trim(); if (!k) return s;
  const r = trCore(k);
  return r == null ? s : s.slice(0, s.indexOf(k)) + r + s.slice(s.indexOf(k) + k.length);
}
function i18nSkipped(el) { return !!(el && el.closest && el.closest(I18N_SKIP)); }
function i18nText(t) {
  if (!t.parentElement || i18nSkipped(t.parentElement)) return;
  const rec = I18N.text.get(t);
  const en = rec && t.data === rec.out ? rec.en : t.data;
  const out = tr(en);
  I18N.text.set(t, { en, out });
  if (t.data !== out) t.data = out;
}
function i18nAttrs(el) {
  if (i18nSkipped(el) && el.id !== 'text') return;
  let m = I18N.attr.get(el);
  for (const a of I18N_ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a), rec = m && m[a];
    const en = rec && v === rec.out ? rec.en : v;
    const out = tr(en);
    if (!m) { m = {}; I18N.attr.set(el, m); }
    m[a] = { en, out };
    if (v !== out) el.setAttribute(a, out);
  }
}
function i18nTree(root) {
  if (root.nodeType === 3) { i18nText(root); return; }
  if (root.nodeType !== 1) return;
  i18nAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) i18nText(n); else i18nAttrs(n); }
}
function setLanguage(lang) {
  I18N.lang = lang === 'ar' ? 'ar' : 'en';
  const html = document.documentElement;
  html.lang = I18N.lang; html.dir = I18N.lang === 'ar' ? 'rtl' : 'ltr';
  const b = document.getElementById('lang');
  if (b) { b.textContent = I18N.lang === 'ar' ? 'English' : 'العربية'; b.lang = I18N.lang === 'ar' ? 'en' : 'ar'; }
  document.title = I18N.lang === 'ar' ? 'قطرة — مصمم الخطوط البكسلية' : 'Qatra — liquid pixel type designer';
  i18nTree(document.body);
  try { localStorage.setItem(LANG_KEY, I18N.lang); } catch (e) { /* storage blocked */ }
}
function initLanguage() {
  let saved = null;
  try { saved = localStorage.getItem(LANG_KEY); } catch (e) { /* storage blocked */ }
  const lang = saved || (/^ar\b/i.test(navigator.language || '') ? 'ar' : 'en');
  I18N.obs = new MutationObserver(list => {
    if (I18N.lang !== 'ar') return;
    for (const r of list) {
      if (r.type === 'characterData') i18nText(r.target);
      else if (r.type === 'attributes') i18nAttrs(r.target);
      else for (const n of r.addedNodes) i18nTree(n);
    }
  });
  I18N.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
  setLanguage(lang);
}
