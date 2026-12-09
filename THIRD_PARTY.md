# Third-party code and credits

`index.html` embeds **no third-party code, libraries, fonts or images**. The geometry engine (polygon boolean, offsetting, corner rounding), the Arabic shaping and bidi logic, the OpenType/CFF/GSUB writer, the WOFF wrapper, the logo, and the starter glyph drawings were all written for this project and are covered by the MIT licence in `LICENSE`.

The app relies on standard browser APIs: SVG, Blob/URL, FileReader, localStorage, and `CompressionStream` for WOFF compression (it falls back to uncompressed tables if that is unavailable).

The interface uses the user's installed monospace fonts (`ui-monospace`, Cascadia Mono, SF Mono, Menlo, Consolas …). None are bundled.

Development-only tools are **not** part of the delivered app and are not redistributed:

- Node.js — runs `build.mjs` and the test scripts.
- fontTools (MIT) and uharfbuzz/HarfBuzz (Apache-2.0 / MIT-style) — used optionally by `tests/check_fonts.py` to check the exported fonts independently.
- Google Chrome (headless) — used to check `file://` startup and to render `og-image.png`.

Unicode character data (Arabic joining types and presentation-form code points) follows the Unicode Standard. The OpenType table layouts follow the OpenType specification.
