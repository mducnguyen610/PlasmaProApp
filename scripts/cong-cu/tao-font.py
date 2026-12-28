"""Tạo ba tệp font của ứng dụng từ Josefin Sans (OFL 1.1).

Cách chạy: python3 scripts/cong-cu/tao-font.py <JosefinSans[wght].ttf>
Tệp nguồn: https://github.com/google/fonts/tree/main/ofl/josefinsans

Khác bản gốc:
- Tách ba độ đậm 400, 600, 700 vì iOS cần mỗi độ đậm một tệp.
- Thêm chữ số cùng bề rộng (tính năng tnum) cho đồng hồ, cột số đo và ngày.
- Tăng chiều cao dòng để dấu tiếng Việt chồng hai tầng (Ẩ, Ỗ) không bị cắt trên Android.
Giấy phép giữ riêng tên "Josefin Sans" cho bản gốc nên bản đã sửa mang tên "Plasma Pro Sans".
"""
import sys
from pathlib import Path

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

WEIGHTS = {'Regular': 400, 'Medium': 600, 'Bold': 700}
ASCENT, DESCENT = 1.03, 0.27
OUT = Path(__file__).resolve().parents[2] / 'assets' / 'fonts'


def tabular_digits(font):
    cmap, glyphs, metrics = font.getBestCmap(), font.getGlyphSet(), font['hmtx']
    digits = [cmap[ord(c)] for c in '0123456789']
    width = max(metrics[g][0] for g in digits)
    order, made = font.getGlyphOrder(), {}
    for name in digits:
        shape = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(shape)
        pen = TTGlyphPen(None)
        shape.replay(TransformPen(pen, (1, 0, 0, 1, round((width - metrics[name][0]) / 2), 0)))
        made[name] = (f'{name}.tnum', pen.glyph())
    font.setGlyphOrder(order + [n for n, _ in made.values()])
    for new, glyph in made.values():
        font['glyf'].glyphs[new] = glyph
        glyph.recalcBounds(font['glyf'])
        metrics[new] = (width, glyph.xMin)
    rules = ' '.join(f'sub {old} by {new};' for old, (new, _) in made.items())
    return rules


def add_feature(font, rules):
    """Gắn tnum vào bảng GSUB đang có, không làm mất ccmp và locl của tiếng Việt."""
    other = TTFont()
    other.setGlyphOrder(font.getGlyphOrder())
    addOpenTypeFeaturesFromString(other, f'languagesystem DFLT dflt; feature tnum {{ {rules} }} tnum;')
    if 'GSUB' not in font:
        font['GSUB'] = other['GSUB']
        return
    table, source = font['GSUB'].table, other['GSUB'].table
    lookup = len(table.LookupList.Lookup)
    table.LookupList.Lookup.extend(source.LookupList.Lookup)
    record = source.FeatureList.FeatureRecord[0]
    record.Feature.LookupListIndex = [lookup]
    # Bản ghi tính năng phải xếp theo tên; chèn đúng chỗ rồi dời các chỉ số phía sau.
    records = table.FeatureList.FeatureRecord
    at = next((i for i, r in enumerate(records) if r.FeatureTag > 'tnum'), len(records))
    records.insert(at, record)
    for script in table.ScriptList.ScriptRecord:
        for system in [script.Script.DefaultLangSys, *(l.LangSys for l in script.Script.LangSysRecord)]:
            if system is None:
                continue
            system.FeatureIndex = sorted([i + (i >= at) for i in system.FeatureIndex] + [at])
            if system.ReqFeatureIndex != 0xFFFF and system.ReqFeatureIndex >= at:
                system.ReqFeatureIndex += 1
    if getattr(table, 'FeatureVariations', None):
        table.FeatureVariations = None


def rename(font, style):
    names = font['name']
    ps = f'PlasmaProSans-{style}'
    for record in list(names.names):
        if record.nameID in (1, 2, 3, 4, 6, 16, 17, 21, 22, 25):
            names.removeNames(nameID=record.nameID)
    for id_, value in ((1, f'Plasma Pro Sans {style}'), (2, 'Regular'), (3, ps), (4, f'Plasma Pro Sans {style}'), (6, ps), (16, 'Plasma Pro Sans'), (17, style)):
        names.setName(value, id_, 3, 1, 0x409)


def main(source):
    for style, weight in WEIGHTS.items():
        font = instantiateVariableFont(TTFont(source), {'wght': weight})
        add_feature(font, tabular_digits(font))
        em = font['head'].unitsPerEm
        up, down = round(ASCENT * em), round(DESCENT * em)
        font['hhea'].ascent, font['hhea'].descent, font['hhea'].lineGap = up, -down, 0
        os2 = font['OS/2']
        os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = up, -down, 0
        os2.usWinAscent, os2.usWinDescent = max(up, font['head'].yMax), max(down, -font['head'].yMin)
        os2.usWeightClass = weight
        rename(font, style)
        font.save(OUT / f'PlasmaProSans-{style}.ttf')


if __name__ == '__main__':
    main(sys.argv[1])
