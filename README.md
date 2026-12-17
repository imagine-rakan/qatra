# Qatra — liquid pixel type designer

Qatra (قطرة, "drop") is a single-file browser tool for drawing a pixel alphabet — Latin **and Arabic** — shaping it with shared "liquid" geometry, and exporting vector SVG plus installable OTF and WOFF fonts, static or variable.

Open `index.html`. That's all: no install, no server, no network.

## Features

- **Alphabet:** A–Z, a–z, 0–9, ASCII punctuation and « ». Arabic: every letter in its isolated, initial, medial and final form (Presentation Forms code points), the lam-alef ligatures (لا لأ لإ لآ), tatweel, Arabic-Indic digits, and ، ؛ ؟. Includes original starter drawings, or you can start from a blank alphabet.
- **Editor:** tap a cell to toggle it, drag to paint, right-drag to erase or use the Erase tool. Keyboard: arrow keys move, Space/Enter toggles, Delete erases, `[` `]` move to the previous/next glyph, Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) undo and redo. Mirror, shift, clear. Undo history holds up to 200 steps.
- **Grid:** 3–20 columns and 5–24 rows, with a baseline setting. With "Stretch glyphs to fit" on, resizing resamples every glyph. With it off, cells keep their coordinates, so cells outside a smaller grid are hidden but kept.
- **Shape:** pixel roundness, liquid join radius, cell gap and outline thickness. Each has a slider and a number field. The number field accepts values above the slider's range, and the exact value is stored. Adjacent merge (HOR / VER / Both), diagonal merge, and an outline-only (hollow) mode.
- **Arabic shaping:** the preview picks contextual forms, forms lam-alef ligatures and lays out right-to-left (simplified bidi with mirrored brackets). The exported font has a GSUB table (`init`, `medi`, `fina`, `rlig`), so HarfBuzz, browsers and design apps shape it the same way. Joining forms carry a flat stroke on the row above the baseline that reaches the advance edge, so joined letters connect seamlessly at any gap or thickness.
- **Symbols:** named symbols mapped to one Unicode character (supplementary planes such as 😀 included) or to an automatic Private Use code point. Random symbol generator.
- **Exports:** selected glyph, whole alphabet and typed specimen as SVG; OTF (CFF outlines) and WOFF. Fonts are snapshots, so export again after edits.
- **Styles:** the same pixel drawings can be rendered in ten styles, picked from a grid of live samples in the Shape panel: Liquid pixel (the original, with roundness, join radius, gap, thickness, merge and outline options, plus a *Liquid joins* switch: off draws every pixel as its own rounded square that never melts into its neighbours; the variable font then has ROND, GAPS and, with outline, THCK axes), Monoline (round-ended strokes with liquid joins), H lines and V lines (stripes per row or column, with flat ends where Arabic letters join), Dots, Halftone (dots grow where cells cluster), Rings, Diamonds, Plus and Cross. Each style shows only its own controls: *Stroke weight* (% of a cell for Monoline and the stripes; % of the element for Rings, Plus and Cross) and *Element size* (% of a cell). Preview, alphabet, editor, SVG and every font export use the chosen style. For Arabic joining forms, the element styles keep their rhythm up to the advance edge so letters still connect visually. Changing style is undoable and is saved in the project file.
- **Outlines + effects:** in *Use a font*, choose **Outlines + effects** to keep an uploaded font's own smooth shapes (Latin and Arabic, with every joining form) instead of redrawing them as pixels. The Shape panel then offers effects that stack: *Corner radius* (sharp corners become arcs, thin strokes are kept), *Fill* (solid, outline, inline, stripes, double, dots, diagonal, tiles, pixel strips with 15 pixel types and a size gradient, tapered stripes with 12 profiles, contours, Bayer dither, echoes, glitch, wavy or dashed), *Shadow* (drop, 3D, hatched or fading speed lines in eight directions, or a halo all round, with length and a gap that separates it from the letter) and *Behind the letters* (dots, a solid tag, or horizontal lines across the whole line of text, cut through the letters or passing behind them; by default they are spread over the full height of the font's letters, or set count and height yourself). Sizes are in font units (1000 = one em). Arabic joins stay seamless: each joining form is traced with a tatweel past its joining edge so outlines and shadows stay open across the join, then cut exactly at the edge. The editor shows the glyph read-only in this mode; *Back to pixel letters* (undoable) returns to drawing. OTF, WOFF and SVG exports carry the effects; variable fonts are for the pixel styles only.
- **Tashkeel (Arabic marks):** fatha, damma, kasra, sukun, shadda, fathatan, dammatan, kasratan, superscript alef, maddah and hamza above/below are editable glyphs in the *Tashkeel* group. Only their shape matters: they are placed automatically, centred over the letter's ink and one cell clear of it, with shadda first and a fatha or damma stacked on top. The preview and the exported fonts (GDEF plus GPOS `mark`/`mkmk`, zero-width marks) use the same anchors; marks typed between lam and alef keep the lam-alef ligature. *Use a font* also traces the marks. Projects saved before this version get the starter marks when opened.
- **Move tool:** pick pixels in the glyph editor (click one, double-click a connected shape such as a letter's dot, drag a box, Shift+click to add or remove) and drag them anywhere in the grid; the arrow keys and the ← → ↑ ↓ buttons move the picked pixels one cell, Delete removes them, Esc lets go. Without a pick, ↑ and ↓ shift the whole glyph like ← and →.
- **Fonts reopen as projects:** every exported OTF, WOFF and variable font carries its project (the same JSON as *Download JSON*) in a private `QTRA` table that font software ignores. *Project → Open project or font…*, or uploading it in *Use a font*, restores the exact drawing, style and settings. Fonts exported before that table existed are rebuilt: the grid comes from the font's metrics (a cell is UPM / rows units), each glyph is read back cell by cell, and the style and slider values are chosen by comparing redrawn glyphs with the font (the style named at the end of the family name wins). Fonts made before tashkeel get the starter marks. *New project…* starts again from the default settings; undo brings the previous project back.
- **Ligatures (compound letters):** uploading a font in *Use a font* also reads the ligatures of its GSUB table (`liga`, `rlig`, `clig`), including Arabic ones such as لم، لح، بح، محمد in the joining forms the font defines (initial, medial, final or isolated). The ones made of characters in the alphabet are traced like the other letters and appear in a *Ligatures* group, where they can be edited like any glyph (the *Ligatures* switch turns this off). The preview uses a ligature when its characters appear with the same joining on both ends and no mark between them, and the exported fonts carry them in the `rlig` lookup, longest first. Lam-alef stays built in. At most 500 ligatures of up to 8 characters; ligatures wider than the grid are left out and listed in the report. They are saved in the project file.
- **Layout on every screen:** desktop has three columns (settings with tabs: Look, Grid, Font, Symbols, Export, Project · editor and alphabet · preview). Tablets in portrait put the settings beside the preview, with the editor and alphabet below. Phones stack everything in one column, and the preview stays pinned under the header while the settings are on screen, so effects can be watched as they change.
- **Interface:** English or Arabic (the button at the top switches; the choice is remembered, and the first visit follows the browser language). In Arabic the interface reads right to left, while the work area keeps its order: settings on the left, the glyph editor and alphabet in the middle, and the preview on the right so effects can be watched while they change. The preview wraps the text to its width; its size, spacing and colours are under *Size, spacing and colours*.
- **Tooltips and export report:** every button explains itself in a tooltip on hover or keyboard focus (in the interface language). The Export tab lists what to know before exporting (what goes into a font, the limits, where Arabic shaping works). After each export a short report pops up: the file, what went in (glyphs, characters, Arabic forms, marks, symbols, ligatures, axes) and what did not (undrawn glyphs by kind, ligatures whose letter forms are not drawn, clamped axis values, and what fonts never store).
- **Look panel:** pixel styles and outline effects share one panel of cards, each with a small live preview (outline effect previews use a letter of the uploaded font with your current settings).
- **Export names:** by default the look is added to the exported family name (for example *Qatra Liquid Rings* or *Qatra Liquid Outline 3D Lines*) and every export gets a unique ID, because operating systems and design apps cache fonts by name and would otherwise keep showing an earlier export. Turn off *Add the style to the font name* to keep the exact family name.
- **Font to pixels:** upload any TTF, OTF, WOFF or WOFF2 font that the browser can read. Each character is drawn with the browser's own text shaper and sampled into the grid, and the liquid pixel effect then applies as usual. Arabic initial, medial and final forms and lam-alef come from the font's own shaping rules. Options: grid height (12–24 rows; more rows keep more detail), size, ink threshold, vertical shift, which character groups to convert, and widening the grid for wide letters. Characters the font lacks keep their current drawing, and the report lists them along with any glyph that was clipped. After the first Apply, changing an option re-applies within the same undo step, and one Undo restores the previous drawings. The uploaded font is never stored or sent anywhere; only the resulting pixel drawings are saved. Converting is designed as an effect stage (`EFFECTS` in `src/js/47-source.js`), so other effects can be added later.
- **Variable font:** TrueType (`glyf` + `gvar` + `fvar` + `STAT`) as TTF or WOFF, with four axes in the same units as the Shape panel: `ROND` roundness (0–100), `JOIN` join radius (0–50), `GAPS` cell gap (0–60) and `THCK` thickness (0–50). Each range is widened to include your current value, and your current values are the default instance. Named instances: Regular, Square, Liquid, Heavy. Use it in CSS with `font-variation-settings: "ROND" 80, "GAPS" 20;`. Other styles get their own axes: Monoline `STRK` stroke weight and `JOIN`, the stripes `STRK`, Dots, Halftone and Diamonds `ELSZ` element size, and Rings, Plus and Cross `ELSZ` and `STRK`. Their named instances are Regular, Light and Bold.
- **Projects:** autosave in the browser, JSON download and restore (versioned schema `qatra-project` v1, fully validated).

## Geometry

Booleans run on exact straight-edged polygons, and the curves are added afterwards, so nothing is flattened:

1. Each filled cell is a square of size `1 − gap`. Merges add bridge rectangles between neighbours, plus a centre fill where four cells meet. A diagonal merge adds a band only where two cells touch diagonally and nothing else connects them.
2. Thickness grows every primitive outward (a mitred offset).
3. A winding-number polygon boolean unions everything. It keeps holes and counters, and its output contours have the solid on their left.
4. Outline-only mode erodes the union inward by the same amount and subtracts it, which leaves a ring. Arabic join stubs are clipped flat at the advance edge.
5. Convex corners get the pixel roundness (+ thickness/2). Concave corners — which only appear where cells connect — get the liquid join radius (− thickness/2). Every radius is scaled down so it fits the available edge length. Corners are cubic Béziers.

The preview, editor, alphabet thumbnails, SVG exports and fonts all draw the same outlines. Advance widths come from one metrics function, so proportional spacing (each glyph's occupied width + one empty column + thickness) agrees between the preview and the font.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The complete app (built output; the only file end users need) |
| `og-image.png` | 1200×630 social preview image |
| `logo.svg` | Static logo (no scripts, no external references) |
| `src/` | Source: `template.html`, `app.css`, `js/*.js`, `logo-path.txt` |
| `build.mjs` | Maintainer build: inlines the sources and computes the CSP hashes |
| `tools-og.cjs` | Regenerates the social image SVG from the app's own geometry |
| `tests/` | Node logic tests, font build tests, fontTools/HarfBuzz checker, browser font check page |
| `LICENSE`, `THIRD_PARTY.md` | Licence and credits |

## Hosting and URLs

Upload `index.html` and `og-image.png` to any static host, in the same folder. A ready copy (with an Arabic how-to, `اقرأني.txt`) is in `dist/qatra-site/` and zipped as `dist/qatra-site.zip`; refresh it after rebuilding. The page contains these destination URLs, and you must set them for your host:

- Canonical URL and `og:url`: `https://example.com/qatra/` (placeholder)
- `og:image` and `twitter:image`: `https://example.com/qatra/og-image.png` (placeholder)
- Author meta: `Qatra contributors` (placeholder)

Rebuild with your real values (the URL must be absolute https and end with `/`):

```
node build.mjs --url https://your.site/qatra/ --author "Your Name"
```

The app makes no network requests while you edit or export. Downloads are created locally as `blob:` links.

## Content Security Policy

`index.html` has a strict CSP in a `<meta>` tag: `default-src 'none'`. The inline script and style are allowed only by their SHA-256 hashes, and `img-src` allows only `data:` (for the favicon). **Any change to the inline script or style changes its hash, and the browser will then block it.** Always edit `src/` and run `node build.mjs`, which recomputes both hashes and prints them. If you edit `index.html` by hand, recompute the hash of the exact text between `<script>` and `</script>` (after converting CRLF line endings to LF, as browsers do) and update `script-src`. Do the same for `<style>` and `style-src`. The browser console reports the expected hash when they don't match.

If your host can send HTTP headers, you can also send the same policy plus `frame-ancestors 'none'`. That directive is ignored inside `<meta>`.

## Development

```
node build.mjs                    # build index.html
node tests/logic.cjs              # geometry over every join combination, extremes, random symbols, file validation
node tests/font-node.cjs          # build OTF/WOFF variants into tests/out
node tests/varfont-node.cjs       # build variable TTF/WOFF variants + exact outlines at random axis locations
python tests/check_varfont.py     # fontTools interpolation vs exact geometry, bounds, HarfBuzz shaping with variations
node tests/vector.cjs             # outline effects against exact areas, joining edges, lines, save/load, fonts
node tests/marks.cjs              # tashkeel anchors, stacking, lam-alef with marks, old projects; writes fonts for:
python tests/check_marks.py       # HarfBuzz mark positions in the exported OTF and variable TTF match the app
node tests/restore.cjs            # the project inside exported fonts, and the grid read back from older fonts
node tests/ligatures.cjs          # ligatures: GSUB read back, shaping context, project round trip, export
node tests/styles.cjs             # every style × settings × glyph: finite, inside advance and line box, joins, file validation
python tests/check_fonts.py       # independent parse with fontTools (+ HarfBuzz shaping if uharfbuzz is installed)
node tests/font-browser-prep.cjs  # then open tests/fontcheck.html via a local server to load the fonts in a browser
```

## Limitations

- Arabic: Persian/Urdu letters (پ چ ژ گ ک ی …) are not in the starter set. Bidi is simplified: no explicit embeddings or isolates.
- Preview tracking is not stored in the font, and it is skipped between joined Arabic letters.
- Very small values (under 0.01% of a cell) of gap or thickness count as zero.
- Fonts contain no hinting and no kerning.
- In outline-only mode, extreme thickness on very thin details can merge or drop tiny inner counters, because those inner regions vanish when eroded.
- Ligatures are read from TTF, OTF and WOFF fonts; WOFF2 fonts are traced without their ligatures. Contextual ligatures (GSUB type 6/8 chains) and ligatures that contain marks are not read.
- Font to pixels: for left-joining Arabic forms the letter is drawn followed by a tatweel, which is then cut away, because browsers ignore a trailing zero-width joiner. If the font has no tatweel, the Arabic Presentation Forms code points are used instead, and a font without those shows isolated shapes. Coverage detection relies on a built-in blank fallback font, so characters missing from the upload are never taken from a system font. Hinting, colour fonts and font collections (.ttc) are not supported. Make sure the uploaded font's licence allows derivative works before you publish what you make from it.
- Styles: element styles (Dots, Rings, …) are separate shapes per cell, so Arabic letters "join" by continuing the element rhythm, not with a solid stroke; use H lines, Monoline or Liquid pixel for solid joins. Halftone sizes dots by neighbouring cells, not by real tones. Outline-only mode applies to Liquid pixel only.
- Outline mode traces the uploaded font from the browser's own rendering (about 0.5 font units of accuracy), so contours are fine polylines rather than the original curves; effects are computed on a distance field sampled every 4 units (2 for small pixels). Pattern fills (dots, diagonal, tiles, pixel strips, dither) start afresh in each letter, so the pattern itself does not line up across an Arabic join. Kerning and mark positioning from the source font are not carried over.
- Variable fonts draw each glyph as overlapping pieces (cells, merged runs, join fillets) instead of one merged outline, because a variable font needs the same points at every axis value. They render correctly in browsers and current operating systems, but font editors show the overlaps, and a very old rasteriser may show faint seams. Outline-only mode is exported filled. Diagonal joins get no concave fillets, and at gap 0 unmerged neighbours keep their own rounded corners. The default instance therefore differs slightly from the static OTF in those cases. Axis maxima are capped at roundness 100, join radius 50, gap 90 and thickness 100; a larger current value is clamped, and the export message says so.
- The name "Qatra" has not been checked for trademarks.

## Licence

The code and starter glyph drawings are released under the MIT licence (see `LICENSE`). Fonts you design and export are your own work, and you choose their licence. No third-party code is embedded (see `THIRD_PARTY.md`).
