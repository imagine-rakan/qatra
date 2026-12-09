"""Independent parse of exported fonts with fontTools (and uharfbuzz shaping if present)."""
import sys, glob, io
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
try:
    import uharfbuzz as hb
except ImportError:
    hb = None
ok = True
for path in sorted(p for p in glob.glob('out/*.otf') + glob.glob('out/*.woff') if 'vf' not in p):
    f = TTFont(path)
    gs = f.getGlyphSet()
    order = f.getGlyphOrder()
    cmap = f.getBestCmap()
    bad = 0; ncont = 0
    for g in order:
        rp = RecordingPen(); gs[g].draw(rp)
        for op, args in rp.value:
            for pt in args:
                if pt is not None and any(v != v or abs(v) > 30000 for v in pt): bad += 1
        ncont += sum(1 for op, _ in rp.value if op == 'moveTo')
    h = f['hhea']; o = f['OS/2']; name = f['name']
    feats = [fr.FeatureTag for fr in f['GSUB'].table.FeatureList.FeatureRecord] if 'GSUB' in f else []
    print(f"{path}: flavor={f.flavor} glyphs={len(order)} cmap={len(cmap)} contours={ncont} badpts={bad} "
          f"asc={h.ascent} desc={h.descent} win={o.usWinAscent}/{o.usWinDescent} family={name.getDebugName(1)!r} ps={name.getDebugName(6)} gsub={feats}")
    if bad: ok = False
    # metrics consistency: hmtx advance vs CFF width
    cff = f['CFF '].cff.topDictIndex[0]
    for g in order[:50]:
        cs = cff.CharStrings[g]; cs.decompile()
        if cs.width != f['hmtx'][g][0]: print('  width mismatch', g, cs.width, f['hmtx'][g][0]); ok = False
    # check that no glyph overflows win metrics
    for g in order:
        bp = BoundsPen(gs); gs[g].draw(bp)
        if bp.bounds:
            x0, y0, x1, y1 = bp.bounds
            if y1 > o.usWinAscent or -y0 > o.usWinDescent: print('  clipped', g, bp.bounds); ok = False
            if x0 < -1 or x1 > f['hmtx'][g][0] + 1:
                print('  outside advance', g, [round(v) for v in bp.bounds], f['hmtx'][g][0])
    if hb and path.endswith('.otf'):
        blob = hb.Blob.from_file_path(path); face = hb.Face(blob); font = hb.Font(face)
        for text in ['سلام', 'بكسل', 'لا', 'مرحبا بالعالم', 'Qatra']:
            buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
            hb.shape(font, buf)
            print('   hb', text, [order[i.codepoint] for i in buf.glyph_infos])
print('ALL OK' if ok else 'PROBLEMS FOUND')
