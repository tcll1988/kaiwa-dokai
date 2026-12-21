#!/usr/bin/env python3
"""全 HTML の <head> に共通の 2 行を入れる／アセットの ?v= を一括で更新する（何度実行しても同じ結果）。

  python3 tools/head_meta.py                       # <meta robots noindex> と favicon を入れる
  python3 tools/head_meta.py --check               # 入っていないページがあれば終了コード 1
  python3 tools/head_meta.py --bump ui.js=20261210 ui.css=20261210
                                                   # 指定したファイルの ?v= を全ページで書き換え

入れる 2 行（<head> の直後）:
  <meta name="robots" content="noindex">           … 検索エンジンに載せない（老师 2026-12-10 同意）
  <link rel="icon" href="…/favicon.svg" type="image/svg+xml">   … 会話・読解は各 assets/ui/favicon.svg、入口とガチャはルートの favicon.svg
表示テキストは変わらないので tools/verify_text.py には影響しない。

ui.css / gacha.css を使うページには、さらに </head> の直前に 4 行（2026-12 デザイン刷新）:
  <script>/*kd-theme*/…</script>   … 夜間モード。描画前に <html data-theme="dark|light"> を付ける
                                      （中国語学習ポータルと同じ localStorage "theme"。無ければ端末の設定に合わせる）
  <link rel="preconnect" …> ×2 と Google Fonts（日本語 = M PLUS Rounded 1c、中国語 = Noto Sans SC）
  文字を変えるときは下の FONTS を直して実行すると、全ページの Google Fonts の行が入れ替わる。
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'docs', 'tools', '.github'}
MARK = '<meta name="robots" content="noindex">'
THEME_MARK = '/*kd-theme*/'
THEME = ("<script>/*kd-theme*/try{var t=localStorage.getItem('theme');"
         "if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';"
         "document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>")
FONTS = ['<link rel="preconnect" href="https://fonts.googleapis.com">',
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous">',
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800&amp;family=Noto+Sans+SC:wght@500;700;900&amp;display=swap">']
USES_SKIN = re.compile(r'(ui|gacha)\.css\?v=')
FONT_LINE = re.compile(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/css2\?[^"]*">')


def html_files():
    for dp, dn, fn in os.walk(ROOT):
        dn[:] = [x for x in dn if x not in SKIP_DIRS and not (os.path.relpath(os.path.join(dp, x), ROOT) == os.path.join('dokai', 'dokai'))]
        for f in fn:
            if f.endswith('.html'):
                yield os.path.join(dp, f)


def icon_href(path):
    """会話のページ → kaiwa/assets/ui/favicon.svg（橙「話」）、読解 → dokai/…（空色「読」）、
    それ以外（入口・ガチャ）→ ルートの favicon.svg。各サイトの中を指すので linkcheck も通る。"""
    relpage = os.path.relpath(path, ROOT).replace(os.sep, '/')
    site = relpage.split('/')[0]
    target = os.path.join(ROOT, site, 'assets', 'ui', 'favicon.svg') if site in ('kaiwa', 'dokai') else os.path.join(ROOT, 'favicon.svg')
    return os.path.relpath(target, os.path.dirname(path)).replace(os.sep, '/')


ICON_RE = re.compile(r'<link rel="icon" href="[^"]*" type="image/svg\+xml">')


def head_lines(path, eol):
    return MARK + eol + '<link rel="icon" href="' + icon_href(path) + '" type="image/svg+xml">' + eol


def main():
    args = sys.argv[1:]
    check = '--check' in args
    bumps = {}
    if '--bump' in args:
        for a in args[args.index('--bump') + 1:]:
            if '=' in a:
                k, v = a.split('=', 1)
                bumps[k] = v
    missing = changed = 0
    for p in sorted(html_files()):
        # 改行コード（CRLF / LF）をそのまま保つため newline='' で読み書きする
        with open(p, encoding='utf-8', newline='') as fh:
            s = fh.read()
        orig = s
        eol = '\r\n' if '\r\n' in s else '\n'
        if MARK not in s:
            if check:
                missing += 1
                print('MISSING', os.path.relpath(p, ROOT))
                continue
            m = re.search(r'<head[^>]*>(\r?\n)?', s, re.I)
            if not m:
                print('NO <head>:', os.path.relpath(p, ROOT))
                continue
            s = s[:m.end()] + head_lines(p, eol) + s[m.end():]
        else:
            want = '<link rel="icon" href="' + icon_href(p) + '" type="image/svg+xml">'
            if ICON_RE.search(s) and want not in s:
                if check:
                    missing += 1
                    print('WRONG-ICON', os.path.relpath(p, ROOT))
                    continue
                s = ICON_RE.sub(want, s, count=1)
        if USES_SKIN.search(s) and THEME_MARK not in s:
            if check:
                missing += 1
                print('NO-THEME', os.path.relpath(p, ROOT))
                continue
            m2 = re.search(r'</head>', s, re.I)
            if m2:
                s = s[:m2.start()] + THEME + eol + eol.join(FONTS) + eol + s[m2.start():]
        if USES_SKIN.search(s) and THEME_MARK in s and FONTS[2] not in s and FONT_LINE.search(s):
            if check:
                missing += 1
                print('OLD-FONT', os.path.relpath(p, ROOT))
                continue
            s = FONT_LINE.sub(lambda m: FONTS[2], s, count=1)
        for name, ver in bumps.items():
            s = re.sub(r'(' + re.escape(name) + r')\?v=[0-9A-Za-z]+', r'\1?v=' + ver, s)
        if s != orig and not check:
            open(p, 'w', encoding='utf-8', newline='').write(s)
            changed += 1
    if check:
        print('OK: 全ページに noindex / favicon（と夜間モード・文字の行）あり' if not missing else 'NG: %d ページに無い（python3 tools/head_meta.py を実行）' % missing)
        sys.exit(1 if missing else 0)
    print('updated', changed, 'files')


if __name__ == '__main__':
    main()
