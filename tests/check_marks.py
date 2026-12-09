# Shape the exported fonts with HarfBuzz and compare mark offsets with the app's own layout.
import json, sys, os
import uharfbuzz as hb
from fontTools.ttLib import TTFont
here = os.path.dirname(os.path.abspath(__file__))
exp = json.load(open(os.path.join(here, 'out/marks-expect.json'), encoding='utf-8'))
bad = 0
for fn in ['marks.otf', 'marks-vf.ttf']:
    path = os.path.join(here, 'out', fn)
    f = TTFont(path); assert 'GDEF' in f and 'GPOS' in f, fn
    blob = hb.Blob.from_file_path(path); font = hb.Font(hb.Face(blob))
    order = f.getGlyphOrder(); cls = f['GDEF'].table.GlyphClassDef.classDefs
    for text, want in exp.items():
        buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
        hb.shape(font, buf, {})
        infos, pos = buf.glyph_infos, buf.glyph_positions
        # a mark's offset is measured from the origin of the base in its cluster
        pen, xs = 0, []
        for p in pos: xs.append(pen); pen += p.x_advance
        base_at = {i.cluster: x for i, x in zip(infos, xs) if cls.get(order[i.codepoint]) != 3}
        got = []
        for i, p, x in zip(infos, pos, xs):
            if cls.get(order[i.codepoint]) == 3:
                assert p.x_advance == 0, (fn, text, 'mark advance')
                got.append([x + p.x_offset - base_at[i.cluster], p.y_offset])
        # HarfBuzz lists the RTL cluster mark-first or base-first depending on order; compare as sets
        okk = sorted(got) == sorted(want) or all(abs(a[0]-b[0]) <= 1 and abs(a[1]-b[1]) <= 1 for a, b in zip(sorted(got), sorted(want)))
        print(('  ok ' if okk else 'FAIL ') + fn + ' ' + text.encode('unicode_escape').decode() + ' hb=' + str(got) + ' app=' + str(want))
        bad += not okk
print('ALL OK' if not bad else str(bad) + ' PROBLEMS')
sys.exit(1 if bad else 0)
