"""Independent checks of the variable fonts: parse, interpolate with fontTools, shape with HarfBuzz."""
import glob, json, io
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.boundsPen import BoundsPen
try:
    import uharfbuzz as hb
except ImportError:
    hb = None
try:
    import ots
except ImportError:
    ots = None
exp = json.load(open('out/vf-expected.json'))
ok = True
for name, samples in exp.items():
    path = f'out/{name}.ttf'
    f = TTFont(path)
    for t in f.keys():
        f[t]  # force decompile of every table
    axes = [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in f['fvar'].axes]
    insts = [(f['name'].getDebugName(i.subfamilyNameID), i.coordinates) for i in f['fvar'].instances]
    print(name, 'axes', axes, 'instances', [n for n, _ in insts], 'gsub', [r.FeatureTag for r in f['GSUB'].table.FeatureList.FeatureRecord])
    # round-trip compile must work
    buf = io.BytesIO(); f.save(buf)
    if ots:
        r = ots.sanitize(path, '-', capture_output=True)
        print('   OTS', 'ok' if r.returncode == 0 else 'FAIL ' + r.stderr.decode()[:300]); ok &= r.returncode == 0
    worst = 0; nchk = 0
    for s in samples:
        inst = instancer.instantiateVariableFont(TTFont(path), dict(s['loc']))
        glyf = inst['glyf']; hmtx = inst['hmtx']
        for gname, g in s['glyphs'].items():
            coords = list(glyf[gname].getCoordinates(glyf)[0]) if glyf[gname].numberOfContours else []
            if len(coords) != len(g['pts']): print('  point count mismatch', gname, len(coords), len(g['pts'])); ok = False; continue
            for (x, y), (ex, ey) in zip(coords, g['pts']):
                worst = max(worst, abs(x - ex), abs(y - ey))
            worst = max(worst, abs(hmtx[gname][0] - g['adv']))
            nchk += 1
    print(f'   interpolation: {nchk} glyph instances checked, worst error {worst} units')
    if worst > 3: ok = False
    # bounds of extreme instances must stay inside win metrics
    os2 = f['OS/2']
    for loc in [{a[0]: a[3] for a in axes}, {a[0]: a[1] for a in axes}]:
        inst = instancer.instantiateVariableFont(TTFont(path), loc)
        gs = inst.getGlyphSet()
        for gname in inst.getGlyphOrder():
            bp = BoundsPen(gs); gs[gname].draw(bp)
            if bp.bounds and (bp.bounds[3] > os2.usWinAscent or -bp.bounds[1] > os2.usWinDescent):
                print('  clipped', gname, loc, bp.bounds); ok = False; break
    if hb:
        face = hb.Face(hb.Blob.from_file_path(path)); font = hb.Font(face)
        order = f.getGlyphOrder()
        for loc in [{}, {'ROND': 100, 'THCK': 40}]:
            font.set_variations(loc)
            for text in ['سلام', 'لا', 'Qatra']:
                buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf)
                print('   hb', loc, text, [order[i.codepoint] for i in buf.glyph_infos], sum(p.x_advance for p in buf.glyph_positions))
print('ALL OK' if ok else 'PROBLEMS FOUND')
