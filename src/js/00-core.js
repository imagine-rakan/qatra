'use strict';
/* Qatra — liquid pixel type designer. Core constants and helpers. */
const APP = { name: 'Qatra', version: '1.0.0', schema: 'qatra-project', schemaVersion: 2 };
const MAXC = 20, MAXR = 24, MINC = 3, MINR = 5;
const DEFAULT_GRID = { cols: 7, rows: 12, baseline: 9 };
const UPM = 1000;

const LIMITS = {
  roundness: { min: 0, max: 400, slider: [0, 100], step: 1, unit: '%', def: 35, label: 'Pixel roundness' },
  join: { min: 0, max: 400, slider: [0, 100], step: 1, unit: '%', def: 40, label: 'Liquid join radius' },
  gap: { min: 0, max: 99, slider: [0, 60], step: 1, unit: '%', def: 10, label: 'Cell gap' },
  thickness: { min: 0, max: 300, slider: [0, 50], step: 1, unit: '%', def: 0, label: 'Outline thickness' },
  weight: { min: 1, max: 100, slider: [5, 100], step: 1, unit: '%', def: 40, label: 'Stroke weight' },
  dot: { min: 1, max: 100, slider: [5, 100], step: 1, unit: '%', def: 80, label: 'Element size' },
  size: { min: 8, max: 400, slider: [12, 160], step: 1, unit: 'px', def: 56, label: 'Size' },
  tracking: { min: -10, max: 40, slider: [-2, 8], step: 0.25, unit: 'cell', def: 0, label: 'Tracking' },
  leading: { min: -20, max: 40, slider: [-4, 12], step: 0.5, unit: 'cell', def: 2, label: 'Leading' }
};

const FILE_LIMIT = 20 * 1024 * 1024;
const MAX_GLYPHS = 3000;
const MAX_SYMBOLS = 1000;
const MAX_TEXT = 5000;
const MAX_NAME = 64;
const HISTORY_LIMIT = 200;
const PUA_START = 0xE000, PUA_END = 0xF8FF;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function hex(cp) { const h = cp.toString(16).toUpperCase(); return h.length < 4 ? '0000'.slice(h.length) + h : h; }
function gidOf(cp) { return 'U+' + hex(cp); }
function cpOfId(id) { return parseInt(id.slice(2), 16); }
function charOf(cp) { return String.fromCodePoint(cp); }

/* Unicode helpers */
function isControl(cp) { return cp < 0x20 || (cp >= 0x7F && cp <= 0x9F); }
function isSurrogate(cp) { return cp >= 0xD800 && cp <= 0xDFFF; }
function isNonChar(cp) { return (cp >= 0xFDD0 && cp <= 0xFDEF) || (cp & 0xFFFE) === 0xFFFE || cp > 0x10FFFF; }
function isFormatOrMark(cp) {
  // default-ignorable / combining / variation selectors / joiners: never usable as a standalone glyph mapping
  if (cp >= 0x0300 && cp <= 0x036F) return true;
  if (cp >= 0x0610 && cp <= 0x061A) return true;
  if (cp >= 0x064B && cp <= 0x065F) return true;
  if (cp === 0x0670 || (cp >= 0x06D6 && cp <= 0x06ED)) return true;
  if (cp >= 0x200B && cp <= 0x200F) return true;
  if (cp >= 0x2028 && cp <= 0x202E) return true;
  if (cp >= 0x2060 && cp <= 0x206F) return true;
  if (cp >= 0xFE00 && cp <= 0xFE0F) return true;
  if (cp >= 0xE0100 && cp <= 0xE01EF) return true;
  if (cp >= 0x1AB0 && cp <= 0x1AFF) return true;
  if (cp >= 0x20D0 && cp <= 0x20FF) return true;
  if (cp >= 0xFE20 && cp <= 0xFE2F) return true;
  if (cp === 0xFEFF || cp === 0x00AD || cp === 0x034F) return true;
  if (cp >= 0xE0000 && cp <= 0xE007F) return true;
  if (cp >= 0x1F3FB && cp <= 0x1F3FF) return true;
  return false;
}
function cleanText(s, max) {
  // strip control characters (keep newline/tab handled by caller), enforce max code points
  const out = [];
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (isSurrogate(cp)) continue;
    if (isControl(cp) && cp !== 10 && cp !== 9) continue;
    out.push(ch);
    if (out.length >= max) break;
  }
  return out.join('');
}
function cleanName(s) {
  return cleanText(String(s).replace(/[\r\n\t]+/g, ' '), MAX_NAME).trim();
}

/* Glyph bitmaps: immutable Uint8Array(MAXC*MAXR), index = r*MAXC + c */
function emptyBits() { return new Uint8Array(MAXC * MAXR); }
function bitsFromCells(cells) {
  const b = emptyBits();
  for (const [c, r] of cells) if (c >= 0 && c < MAXC && r >= 0 && r < MAXR) b[r * MAXC + c] = 1;
  return b;
}
function cellsFromBits(b) {
  const out = [];
  for (let r = 0; r < MAXR; r++) for (let c = 0; c < MAXC; c++) if (b[r * MAXC + c]) out.push([c, r]);
  return out;
}
function countVisible(b, cols, rows) {
  let n = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (b[r * MAXC + c]) n++;
  return n;
}
function countAll(b) { let n = 0; for (let i = 0; i < b.length; i++) n += b[i]; return n; }
function bitsKey(b) {
  // compact string identity of bits (used for geometry cache)
  let s = '';
  for (let i = 0; i < b.length; i += 8) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | (b[i + k] || 0);
    s += String.fromCharCode(v + 0x100);
  }
  return s;
}
