/* ===================== Glyph registry and starter drawings =====================
   Starter drawings target the default grid (7 columns x 12 rows, baseline below row 9).
   Each drawing is [topRow, rows[]] with '#' = filled; narrower drawings are centred. */

const LATIN_UPPER = {
  A: [2, ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']],
  B: [2, ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.']],
  C: [2, ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.']],
  D: [2, ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.']],
  E: [2, ['#####', '#....', '#....', '####.', '#....', '#....', '#####']],
  F: [2, ['#####', '#....', '#....', '####.', '#....', '#....', '#....']],
  G: [2, ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####']],
  H: [2, ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']],
  I: [2, ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###']],
  J: [2, ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..']],
  K: [2, ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#']],
  L: [2, ['#....', '#....', '#....', '#....', '#....', '#....', '#####']],
  M: [2, ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#']],
  N: [2, ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#']],
  O: [2, ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']],
  P: [2, ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....']],
  Q: [2, ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#']],
  R: [2, ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#']],
  S: [2, ['.####', '#....', '#....', '.###.', '....#', '....#', '####.']],
  T: [2, ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..']],
  U: [2, ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']],
  V: [2, ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..']],
  W: [2, ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#']],
  X: [2, ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#']],
  Y: [2, ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..']],
  Z: [2, ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####']]
};
const LATIN_LOWER = {
  a: [4, ['.###.', '....#', '.####', '#...#', '.####']],
  b: [2, ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.']],
  c: [4, ['.####', '#....', '#....', '#....', '.####']],
  d: [2, ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####']],
  e: [4, ['.###.', '#...#', '#####', '#....', '.###.']],
  f: [2, ['..##', '.#..', '.#..', '###.', '.#..', '.#..', '.#..']],
  g: [4, ['.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.']],
  h: [2, ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#']],
  i: [2, ['.#.', '...', '##.', '.#.', '.#.', '.#.', '###']],
  j: [2, ['..#', '...', '.##', '..#', '..#', '..#', '..#', '#.#', '.#.']],
  k: [2, ['#...', '#...', '#..#', '#.#.', '##..', '#.#.', '#..#']],
  l: [2, ['##.', '.#.', '.#.', '.#.', '.#.', '.#.', '###']],
  m: [4, ['##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#']],
  n: [4, ['####.', '#...#', '#...#', '#...#', '#...#']],
  o: [4, ['.###.', '#...#', '#...#', '#...#', '.###.']],
  p: [4, ['####.', '#...#', '#...#', '#...#', '####.', '#....', '#....']],
  q: [4, ['.####', '#...#', '#...#', '#...#', '.####', '....#', '....#']],
  r: [4, ['#.##', '##..', '#...', '#...', '#...']],
  s: [4, ['.####', '#....', '.###.', '....#', '####.']],
  t: [2, ['.#..', '.#..', '###.', '.#..', '.#..', '.#..', '..##']],
  u: [4, ['#...#', '#...#', '#...#', '#...#', '.####']],
  v: [4, ['#...#', '#...#', '#...#', '.#.#.', '..#..']],
  w: [4, ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.']],
  x: [4, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']],
  y: [4, ['#...#', '#...#', '#...#', '#...#', '.####', '....#', '.###.']],
  z: [4, ['#####', '...#.', '..#..', '.#...', '#####']]
};
const DIGITS = {
  0: [2, ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.']],
  1: [2, ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###']],
  2: [2, ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####']],
  3: [2, ['####.', '....#', '....#', '.###.', '....#', '....#', '####.']],
  4: [2, ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.']],
  5: [2, ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.']],
  6: [2, ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.']],
  7: [2, ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...']],
  8: [2, ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.']],
  9: [2, ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.']]
};
const PUNCT = {
  ' ': [0, []],
  '!': [2, ['#', '#', '#', '#', '#', '.', '#']],
  '"': [2, ['#.#', '#.#']],
  '#': [3, ['.#.#.', '#####', '.#.#.', '#####', '.#.#.']],
  '$': [2, ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..']],
  '%': [2, ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##']],
  '&': [2, ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#']],
  "'": [2, ['#', '#']],
  '(': [2, ['.#', '#.', '#.', '#.', '#.', '#.', '.#']],
  ')': [2, ['#.', '.#', '.#', '.#', '.#', '.#', '#.']],
  '*': [3, ['..#..', '#.#.#', '.###.', '#.#.#', '..#..']],
  '+': [4, ['..#..', '..#..', '#####', '..#..', '..#..']],
  ',': [7, ['.#', '.#', '#.']],
  '-': [6, ['####']],
  '.': [8, ['#']],
  '/': [2, ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....']],
  ':': [5, ['#', '.', '.', '#']],
  ';': [5, ['.#', '..', '..', '.#', '#.']],
  '<': [3, ['...#', '..#.', '.#..', '..#.', '...#']],
  '=': [5, ['####', '....', '####']],
  '>': [3, ['#...', '.#..', '..#.', '.#..', '#...']],
  '?': [2, ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..']],
  '@': [2, ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.####']],
  '[': [2, ['##', '#.', '#.', '#.', '#.', '#.', '##']],
  '\\': [2, ['#....', '.#...', '.#...', '..#..', '...#.', '...#.', '....#']],
  ']': [2, ['##', '.#', '.#', '.#', '.#', '.#', '##']],
  '^': [2, ['..#..', '.#.#.', '#...#']],
  '_': [10, ['#####']],
  '`': [2, ['#.', '.#']],
  '{': [2, ['..##', '.#..', '.#..', '#...', '.#..', '.#..', '..##']],
  '|': [1, ['#', '#', '#', '#', '#', '#', '#', '#', '#']],
  '}': [2, ['##..', '..#.', '..#.', '...#', '..#.', '..#.', '##..']],
  '~': [5, ['.#...', '#.#.#', '...#.']],
  '«': [4, ['..#.#', '.#.#.', '#.#..', '.#.#.', '..#.#']],
  '»': [4, ['#.#..', '.#.#.', '..#.#', '.#.#.', '#.#..']]
};

/* ---- Arabic ----
   Every contextual form is its own editable glyph, mapped to its Arabic Presentation Forms
   code point; the base letter maps to the isolated form. Forms joining to the left (init, medi)
   or right (fina, medi) get a flat stub on the join row (the row just above the baseline). */
function art(top, rows, dots) {
  const cells = [];
  rows.forEach((row, i) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') cells.push([c, top + i]); });
  if (dots) for (const d of dots) cells.push([d[0], d[1]]);
  return cells;
}
const HAMZA_ABOVE = (c, r) => [[c, r], [c + 1, r], [c, r + 1]];
const AB = {
  behI: [7, ['#.....#', '#######']],
  behF: [7, ['#......', '#######']],
  toothI: [7, ['..#', '###']],
  toothM: [7, ['.#.', '###']],
  noon: [7, ['#...#', '#...#', '#...#', '.###.']],
  yehI: [5, ['..###', '.#...', '..##.', '#...#', '.###.']],
  yehF: [6, ['..#..', '...#.', '#...#', '.###.']],
  jeemI: [6, ['####.', '...#.', '..#..', '.#...', '#....', '.###.']],
  jeemF: [6, ['####..', '...#..', '..####', '.#....', '#.....', '.##...']],
  jeemInit: [6, ['####', '..#.', '###.']],
  jeemMedi: [6, ['.###', '..#.', '####']],
  dal: [6, ['.#.', '..#', '###']],
  reh: [7, ['..#', '..#', '.##', '##.']],
  seenI: [7, ['#.#.#.#', '#.#####', '#.#....', '###....']],
  seenInit: [7, ['#.#.#', '#####']],
  sadI: [6, ['..#####', '#.#...#', '#.#####', '#.#....', '###....']],
  sadInit: [6, ['..####', '#.#..#', '######']],
  tah: [2, ['.#...', '.#...', '.#...', '.#...', '.####', '.#..#', '#####']],
  ainI: [4, ['.###.', '#....', '#....', '.###.', '#....', '#....', '#....', '.####']],
  ainF: [6, ['.##...', '#..#..', '.#####', '#.....', '#.....', '.#####']],
  ainInit: [5, ['.###', '#...', '#...', '####']],
  ainMedi: [6, ['#..#', '.##.', '####']],
  fehI: [6, ['....###', '#...#.#', '#######']],
  loop3: [6, ['###', '#.#', '###']],
  qafI: [6, ['...###', '#..#.#', '#..###', '#....#', '.####.']],
  kafI: [2, ['.....#', '.....#', '.....#', '..##.#', '..#..#', '#....#', '######']],
  kafInit: [2, ['####', '...#', '...#', '...#', '...#', '...#', '####']],
  lamI: [2, ['....#', '....#', '....#', '....#', '....#', '#...#', '#...#', '.###.']],
  lamInit: [2, ['.#', '.#', '.#', '.#', '.#', '.#', '##']],
  lamMedi: [2, ['.#.', '.#.', '.#.', '.#.', '.#.', '.#.', '###']],
  meemI: [6, ['.##', '#.#', '###', '#..', '#..', '#..']],
  meemInit: [6, ['.##', '.##', '###']],
  meemMedi: [6, ['.##.', '.##.', '####']],
  hehI: [5, ['.##.', '#..#', '#..#', '.##.']],
  hehF: [6, ['.##..', '#..#.', '#####']],
  hehInit: [4, ['#..', '##.', '#.#', '#.#', '###']],
  hehMedi: [5, ['.#.', '#.#', '.#.', '###']],
  waw: [5, ['.##', '#.#', '.##', '..#', '.#.', '#..']],
  alefI: [2, ['#', '#', '#', '#', '#', '#', '#']],
  alefF: [2, ['#.', '#.', '#.', '#.', '#.', '#.', '##']],
  alefShortI: [3, ['#', '#', '#', '#', '#', '#']],
  alefShortF: [3, ['#.', '#.', '#.', '#.', '#.', '##']],
  alefMaddaI: [3, ['.#.', '.#.', '.#.', '.#.', '.#.', '.#.']],
  alefMaddaF: [3, ['.#.', '.#.', '.#.', '.#.', '.#.', '.##']],
  hamza: [5, ['.##', '#..', '.##', '##.']],
  lamAlef: [2, ['#...#', '#...#', '.#..#', '.#..#', '..#.#', '..###', '#####']],
  lamAlefShort: [3, ['#...#', '.#..#', '.#..#', '..#.#', '..###', '#####']]
};
function A(name, dots) { const b = AB[name]; return art(b[0], b[1], dots); }
// lam-alef with its stem starting one row lower (room for hamza / madda); stem column 4 is kept tall
function lamAlefShort(dots) { return art(2, ['....#'], null).concat(A('lamAlefShort', dots)); }
const MADDA = [[0, 1], [1, 1], [2, 1]];

/* [base, [isol, fina, init, medi] presentation code points, {form: cells}] */
const ARABIC_LETTERS = [
  [0x0621, [0xFE80], { isol: A('hamza') }],
  [0x0622, [0xFE81, 0xFE82], { isol: A('alefMaddaI', MADDA), fina: A('alefMaddaF', MADDA) }],
  [0x0623, [0xFE83, 0xFE84], { isol: A('alefShortI', HAMZA_ABOVE(0, 0)), fina: A('alefShortF', HAMZA_ABOVE(0, 0)) }],
  [0x0624, [0xFE85, 0xFE86], { isol: A('waw', HAMZA_ABOVE(1, 2)), fina: A('waw', HAMZA_ABOVE(1, 2)) }],
  [0x0625, [0xFE87, 0xFE88], { isol: A('alefI', HAMZA_ABOVE(0, 10)), fina: A('alefF', HAMZA_ABOVE(0, 10)) }],
  [0x0626, [0xFE89, 0xFE8A, 0xFE8B, 0xFE8C], { isol: A('yehI', HAMZA_ABOVE(2, 2)), fina: A('yehF', HAMZA_ABOVE(1, 3)), init: A('toothI', HAMZA_ABOVE(1, 4)), medi: A('toothM', HAMZA_ABOVE(1, 4)) }],
  [0x0627, [0xFE8D, 0xFE8E], { isol: A('alefI'), fina: A('alefF') }],
  [0x0628, [0xFE8F, 0xFE90, 0xFE91, 0xFE92], { isol: A('behI', [[3, 10]]), fina: A('behF', [[3, 10]]), init: A('toothI', [[2, 10]]), medi: A('toothM', [[1, 10]]) }],
  [0x0629, [0xFE93, 0xFE94], { isol: A('hehI', [[0, 3], [3, 3]]), fina: A('hehF', [[1, 4], [3, 4]]) }],
  [0x062A, [0xFE95, 0xFE96, 0xFE97, 0xFE98], { isol: A('behI', [[2, 5], [4, 5]]), fina: A('behF', [[2, 5], [4, 5]]), init: A('toothI', [[0, 5], [2, 5]]), medi: A('toothM', [[0, 5], [2, 5]]) }],
  [0x062B, [0xFE99, 0xFE9A, 0xFE9B, 0xFE9C], { isol: A('behI', [[3, 3], [2, 5], [4, 5]]), fina: A('behF', [[3, 3], [2, 5], [4, 5]]), init: A('toothI', [[1, 3], [0, 5], [2, 5]]), medi: A('toothM', [[1, 3], [0, 5], [2, 5]]) }],
  [0x062C, [0xFE9D, 0xFE9E, 0xFE9F, 0xFEA0], { isol: A('jeemI', [[4, 9]]), fina: A('jeemF', [[4, 10]]), init: A('jeemInit', [[1, 10]]), medi: A('jeemMedi', [[2, 10]]) }],
  [0x062D, [0xFEA1, 0xFEA2, 0xFEA3, 0xFEA4], { isol: A('jeemI'), fina: A('jeemF'), init: A('jeemInit'), medi: A('jeemMedi') }],
  [0x062E, [0xFEA5, 0xFEA6, 0xFEA7, 0xFEA8], { isol: A('jeemI', [[1, 4]]), fina: A('jeemF', [[1, 4]]), init: A('jeemInit', [[1, 4]]), medi: A('jeemMedi', [[2, 4]]) }],
  [0x062F, [0xFEA9, 0xFEAA], { isol: A('dal'), fina: A('dal') }],
  [0x0630, [0xFEAB, 0xFEAC], { isol: A('dal', [[1, 4]]), fina: A('dal', [[1, 4]]) }],
  [0x0631, [0xFEAD, 0xFEAE], { isol: A('reh'), fina: A('reh') }],
  [0x0632, [0xFEAF, 0xFEB0], { isol: A('reh', [[2, 5]]), fina: A('reh', [[2, 5]]) }],
  [0x0633, [0xFEB1, 0xFEB2, 0xFEB3, 0xFEB4], { isol: A('seenI'), fina: A('seenI'), init: A('seenInit'), medi: A('seenInit') }],
  [0x0634, [0xFEB5, 0xFEB6, 0xFEB7, 0xFEB8], { isol: A('seenI', [[4, 3], [3, 5], [5, 5]]), fina: A('seenI', [[4, 3], [3, 5], [5, 5]]), init: A('seenInit', [[2, 3], [1, 5], [3, 5]]), medi: A('seenInit', [[2, 3], [1, 5], [3, 5]]) }],
  [0x0635, [0xFEB9, 0xFEBA, 0xFEBB, 0xFEBC], { isol: A('sadI'), fina: A('sadI'), init: A('sadInit'), medi: A('sadInit') }],
  [0x0636, [0xFEBD, 0xFEBE, 0xFEBF, 0xFEC0], { isol: A('sadI', [[4, 4]]), fina: A('sadI', [[4, 4]]), init: A('sadInit', [[3, 4]]), medi: A('sadInit', [[3, 4]]) }],
  [0x0637, [0xFEC1, 0xFEC2, 0xFEC3, 0xFEC4], { isol: A('tah'), fina: A('tah'), init: A('tah'), medi: A('tah') }],
  [0x0638, [0xFEC5, 0xFEC6, 0xFEC7, 0xFEC8], { isol: A('tah', [[3, 4]]), fina: A('tah', [[3, 4]]), init: A('tah', [[3, 4]]), medi: A('tah', [[3, 4]]) }],
  [0x0639, [0xFEC9, 0xFECA, 0xFECB, 0xFECC], { isol: A('ainI'), fina: A('ainF'), init: A('ainInit'), medi: A('ainMedi') }],
  [0x063A, [0xFECD, 0xFECE, 0xFECF, 0xFED0], { isol: A('ainI', [[2, 2]]), fina: A('ainF', [[2, 4]]), init: A('ainInit', [[2, 3]]), medi: A('ainMedi', [[1, 4]]) }],
  [0x0641, [0xFED1, 0xFED2, 0xFED3, 0xFED4], { isol: A('fehI', [[5, 4]]), fina: A('fehI', [[5, 4]]), init: A('loop3', [[1, 4]]), medi: A('loop3', [[1, 4]]) }],
  [0x0642, [0xFED5, 0xFED6, 0xFED7, 0xFED8], { isol: A('qafI', [[3, 4], [5, 4]]), fina: A('qafI', [[3, 4], [5, 4]]), init: A('loop3', [[0, 4], [2, 4]]), medi: A('loop3', [[0, 4], [2, 4]]) }],
  [0x0643, [0xFED9, 0xFEDA, 0xFEDB, 0xFEDC], { isol: A('kafI'), fina: A('kafI'), init: A('kafInit'), medi: A('kafInit') }],
  [0x0644, [0xFEDD, 0xFEDE, 0xFEDF, 0xFEE0], { isol: A('lamI'), fina: A('lamI'), init: A('lamInit'), medi: A('lamMedi') }],
  [0x0645, [0xFEE1, 0xFEE2, 0xFEE3, 0xFEE4], { isol: A('meemI'), fina: A('meemI'), init: A('meemInit'), medi: A('meemMedi') }],
  [0x0646, [0xFEE5, 0xFEE6, 0xFEE7, 0xFEE8], { isol: A('noon', [[2, 5]]), fina: A('noon', [[2, 5]]), init: A('toothI', [[2, 5]]), medi: A('toothM', [[1, 5]]) }],
  [0x0647, [0xFEE9, 0xFEEA, 0xFEEB, 0xFEEC], { isol: A('hehI'), fina: A('hehF'), init: A('hehInit'), medi: A('hehMedi') }],
  [0x0648, [0xFEED, 0xFEEE], { isol: A('waw'), fina: A('waw') }],
  [0x0649, [0xFEEF, 0xFEF0, 0xFBE8, 0xFBE9], { isol: A('yehI'), fina: A('yehF'), init: A('toothI'), medi: A('toothM') }],
  [0x064A, [0xFEF1, 0xFEF2, 0xFEF3, 0xFEF4], { isol: A('yehI', [[1, 11], [3, 11]]), fina: A('yehF', [[1, 11], [3, 11]]), init: A('toothI', [[0, 10], [2, 10]]), medi: A('toothM', [[0, 10], [2, 10]]) }]
];
/* lam + alef ligatures: [alef base, isol pf, fina pf, cells] */
const LAM_ALEF = [
  [0x0622, 0xFEF5, 0xFEF6, lamAlefShort(MADDA)],
  [0x0623, 0xFEF7, 0xFEF8, lamAlefShort(HAMZA_ABOVE(0, 0))],
  [0x0625, 0xFEF9, 0xFEFA, A('lamAlef', HAMZA_ABOVE(0, 10))],
  [0x0627, 0xFEFB, 0xFEFC, A('lamAlef')]
];
const ARABIC_OTHER = [
  [0x0640, art(8, ['###']), 'Tatweel', { l: 1, r: 1 }],
  [0x060C, art(6, ['.#', '#.', '##']), 'Comma'],
  [0x061B, art(4, ['.#', '..', '.#', '#.', '##']), 'Semicolon'],
  [0x061F, art(2, ['.###.', '#...#', '#....', '.#...', '..#..', '.....', '..#..']), 'Question'],
  [0x0660, art(5, ['.#.', '#.#', '.#.'])],
  [0x0661, art(2, ['##', '.#', '.#', '.#', '.#', '.#', '.#'])],
  [0x0662, art(2, ['#.##', '##..', '#...', '#...', '#...', '#...', '#...'])],
  [0x0663, art(2, ['#.#.#', '#####', '#....', '#....', '#....', '#....', '#....'])],
  [0x0664, art(2, ['..##', '.#..', '..#.', '.#..', '#...', '#...', '.###'])],
  [0x0665, art(4, ['.##.', '#..#', '#..#', '#..#', '.##.'])],
  [0x0666, art(2, ['###', '..#', '..#', '..#', '..#', '..#', '..#'])],
  [0x0667, art(2, ['#...#', '#...#', '.#.#.', '.#.#.', '..#..', '..#..', '..#..'])],
  [0x0668, art(2, ['..#..', '..#..', '.#.#.', '.#.#.', '#...#', '#...#', '#...#'])],
  [0x0669, art(2, ['.##', '#.#', '.##', '..#', '..#', '..#', '..#'])]
];

/* Tashkeel (harakat): [cp, cells, name, side]. Only the drawn shape matters; the position comes from
   anchors (centred over the letter's ink, one cell clear of it, stacking on the previous mark). */
const ARABIC_MARKS = [
  [0x064E, art(3, ['..##', '##..']), 'fatha', 'above'],
  [0x064F, art(1, ['.##', '.##', '..#', '##.']), 'damma', 'above'],
  [0x0650, art(10, ['..##', '##..']), 'kasra', 'below'],
  [0x0652, art(2, ['.#.', '#.#', '.#.']), 'sukun', 'above'],
  [0x0651, art(3, ['#.#.#', '#####']), 'shadda', 'above'],
  [0x064B, art(1, ['..##', '##..', '..##', '##..']), 'fathatan', 'above'],
  [0x064C, art(1, ['.##..##', '.##..##', '..#...#', '##..##.']), 'dammatan', 'above'],
  [0x064D, art(8, ['..##', '##..', '..##', '##..']), 'kasratan', 'below'],
  [0x0670, art(1, ['#', '#', '#', '#']), 'superscript alef', 'above'],
  [0x0653, art(2, ['.#...', '#.#.#', '...#.']), 'maddah', 'above'],
  [0x0654, art(1, ['.##', '#..', '.##', '##.']), 'hamza above', 'above'],
  [0x0655, art(8, ['.##', '#..', '.##', '##.']), 'hamza below', 'below']
];
/* order marks the way HarfBuzz does (Unicode combining classes, shadda first), so the preview
   stacks them like the exported font */
const MARK_ORDER = { 0x0651: 27, 0x064B: 28, 0x064C: 29, 0x064D: 30, 0x064E: 31, 0x064F: 32, 0x0650: 33, 0x0652: 34, 0x0670: 35, 0x0655: 219, 0x0654: 229, 0x0653: 230 };

const FORM_NAMES = ['isol', 'fina', 'init', 'medi'];
const FORM_LABEL = { isol: 'isolated', fina: 'final', init: 'initial', medi: 'medial' };
const FORM_JOIN = { isol: {}, fina: { r: 1 }, init: { l: 1 }, medi: { l: 1, r: 1 } };

/* Build the registry: ordered glyph definitions with ids, groups and join flags. */
function centreCells(cells, cols) {
  if (!cells.length) return cells;
  let w = 0; for (const [c] of cells) w = Math.max(w, c + 1);
  const off = Math.max(0, Math.floor((cols - w) / 2));
  return cells.map(([c, r]) => [c + off, r]);
}
function cellsFromArt(def) {
  const [top, rows] = def;
  const cells = [];
  rows.forEach((row, i) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') cells.push([c, top + i]); });
  return cells;
}

const REGISTRY = [];       // [{id, cp, label, group, join, base, form, starter}]
const REG_BY_ID = new Map();
const ARABIC_BASE = new Map(); // base cp -> {type:'D'|'R'|'U'|'C', forms:{isol:id,...}}
const LAM_ALEF_MAP = new Map(); // alef base cp -> {isol:id, fina:id}
(function buildRegistry() {
  const add = (def) => { REGISTRY.push(def); REG_BY_ID.set(def.id, def); };
  const cols = DEFAULT_GRID.cols;
  for (const ch of Object.keys(LATIN_UPPER)) add({ id: gidOf(ch.codePointAt(0)), cp: ch.codePointAt(0), label: ch, group: 'Uppercase', join: {}, starter: centreCells(cellsFromArt(LATIN_UPPER[ch]), cols) });
  for (const ch of Object.keys(LATIN_LOWER)) add({ id: gidOf(ch.codePointAt(0)), cp: ch.codePointAt(0), label: ch, group: 'Lowercase', join: {}, starter: centreCells(cellsFromArt(LATIN_LOWER[ch]), cols) });
  for (const ch of Object.keys(DIGITS)) add({ id: gidOf(ch.codePointAt(0)), cp: ch.codePointAt(0), label: ch, group: 'Digits', join: {}, starter: centreCells(cellsFromArt(DIGITS[ch]), cols) });
  for (const ch of Object.keys(PUNCT)) add({ id: gidOf(ch.codePointAt(0)), cp: ch.codePointAt(0), label: ch === ' ' ? 'space' : ch, group: 'Punctuation', join: {}, starter: centreCells(cellsFromArt(PUNCT[ch]), cols) });
  for (const [base, pfs, forms] of ARABIC_LETTERS) {
    const type = pfs.length === 4 ? 'D' : pfs.length === 2 ? 'R' : 'U';
    const info = { type, forms: {} };
    pfs.forEach((pf, i) => {
      const form = FORM_NAMES[i];
      const id = gidOf(pf);
      info.forms[form] = id;
      add({ id, cp: pf, base, form, label: charOf(base), group: 'Arabic', join: FORM_JOIN[form], starter: centreCells(forms[form] || [], cols) });
    });
    ARABIC_BASE.set(base, info);
  }
  for (const [alef, pi, pf, cells] of LAM_ALEF) {
    const ii = gidOf(pi), fi = gidOf(pf);
    add({ id: ii, cp: pi, base: 0x0644, ligAlef: alef, form: 'isol', label: 'ل' + charOf(alef), group: 'Lam-alef', join: {}, starter: centreCells(cells, cols) });
    add({ id: fi, cp: pf, base: 0x0644, ligAlef: alef, form: 'fina', label: 'ل' + charOf(alef), group: 'Lam-alef', join: { r: 1 }, starter: centreCells(cells, cols) });
    LAM_ALEF_MAP.set(alef, { isol: ii, fina: fi });
  }
  for (const [cp, cells, , join] of ARABIC_OTHER) {
    add({ id: gidOf(cp), cp, label: charOf(cp), group: 'Arabic digits & marks', join: join || {}, starter: centreCells(cells, cols) });
  }
  for (const [cp, cells, name, side] of ARABIC_MARKS) {
    add({ id: gidOf(cp), cp, label: '\u25CC' + charOf(cp), name, mark: side, group: 'Tashkeel', join: {}, starter: centreCells(cells, cols) });
  }
  ARABIC_BASE.set(0x0640, { type: 'C', forms: { isol: gidOf(0x0640) } });
})();

/* Code point -> glyph id for direct (non-shaped) lookup: base letters map to isolated forms. */
function directGlyphId(cp, project) {
  const sym = project.symbolByCp.get(cp);
  if (sym) return sym.id;
  const ar = ARABIC_BASE.get(cp);
  if (ar) return ar.forms.isol;
  const id = gidOf(cp);
  return REG_BY_ID.has(id) ? id : null;
}
