#!/usr/bin/env python3
"""ピンインの声調つき母音だけの小さなフォント（handbook/fonts/*.woff2）を作る

  python3 tools/make_pinyin_font.py フォントのフォルダー

理由：Google Fonts の「latin」用ファイルには o と U+0304（長音の記号）が入っているため、
ブラウザーが ō を「o ＋ 記号」に分けて描き、第一声の記号が右にずれる。
声調つき母音だけをこのフォントで先に描けば、記号の位置が正しくなる。
元のフォント（どちらも SIL Open Font License 1.1）：
  M PLUS Rounded 1c … MPLUSRounded1c-{Medium,Bold,ExtraBold}.ttf
  Noto Sans SC      … NotoSansSC-{Medium,Bold,Black}.ttf
要 fonttools と brotli（普段のサイト更新では使わない）
"""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

CHARS = 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹḿĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛÜ'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'handbook', 'fonts')
JOBS = [('MPLUSRounded1c-Medium.ttf', 'pinyin-rounded-500'), ('MPLUSRounded1c-Bold.ttf', 'pinyin-rounded-700'),
        ('MPLUSRounded1c-ExtraBold.ttf', 'pinyin-rounded-800'), ('NotoSansSC-Medium.ttf', 'pinyin-sans-500'),
        ('NotoSansSC-Bold.ttf', 'pinyin-sans-700'), ('NotoSansSC-Black.ttf', 'pinyin-sans-900')]

os.makedirs(OUT, exist_ok=True)
for src, name in JOBS:
    font = TTFont(os.path.join(sys.argv[1], src))
    opt = subset.Options(layout_features=[], name_IDs=[0, 1, 2, 13, 14], hinting=False, notdef_outline=True)
    s = subset.Subsetter(opt); s.populate(text=CHARS); s.subset(font)
    have = font.getBestCmap()
    print(name, len(have), '足りない字:', ''.join(c for c in CHARS if ord(c) not in have) or 'なし')
    font.flavor = 'woff2'; font.save(os.path.join(OUT, name + '.woff2'))
