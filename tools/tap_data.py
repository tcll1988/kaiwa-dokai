#!/usr/bin/env python3
"""本文のタップ用データ（handbook/tap/*.js）を作る。単語 → 録音、文 → 文法ページ。

  python3 tools/tap_data.py            # 下の 2 つの表から作り直す
  python3 tools/tap_data.py --check    # 表・本文・録音・文法ページと食い違いがあれば終了コード 1（CI 用）
  python3 tools/tap_data.py --list     # 課ごとに、どの文のどの語にどの文法を付けたかを表示する

直すのは次の表（タブ区切り。表計算ソフトではなく、文字のまま編集する）:
  tools/word_sounds.tsv    単語 / ピンイン / 録音 / 声が始まる秒
  tools/grammar_marks.tsv  本文の番号 / 文法ページ / 印を付ける語
     「…」は離れた形（从…到）、「/」は同じ文の中の別の場所、「#2」は同じ字の 2 つ目。語の切れ目は handbook/text/ のデータに合わせる。
どの文法がどの文に出ているかは先生の判断が優先。印を消すときはその行を消し、足すときは行を足して、このツールを動かす。
"""
import glob, html, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = os.path.join(ROOT, 'tools', 'word_sounds.tsv')
MARKS = os.path.join(ROOT, 'tools', 'grammar_marks.tsv')
HEAD = '/* 本文のタップ用。単語の録音と、文法ページへの印。tools/tap_data.py が作るので、手では直さない。 */\n'
JAPANESE = re.compile(r'表現|補語$|述語|疑問文')
TYPO = {'動詞述語文詞': '動詞述語文'}      # 一覧の題の打ち間違い（ページの見出しは正しい）


def table(path, cols):
    with open(path, encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            if line.strip() and not line.startswith('#'):
                c = line.rstrip('\n').split('\t')
                yield n, c + [''] * (cols - len(c))


def texts():
    out = {}
    for path in sorted(glob.glob(os.path.join(ROOT, 'handbook', 'text', '*.js'))):
        with open(path, encoding='utf-8') as f:
            body = f.read().split('window.KD_TEXT = ', 1)[1].rstrip().rstrip(';')
        out[os.path.basename(path)[:-3]] = {k: [w for w in r if isinstance(w, list)] for k, r in json.loads(body).items()}
    return out


def key(zh, py):
    return zh + ' ' + unicodedata.normalize('NFC', py).lower()


def sound_file(name):
    if name.startswith('~'):
        return 'handbook/words/%s.mp3' % name[1:]
    m = re.match(r'(d1-)?(\d+)k-t\d*-\d+$', name)
    if not m:
        return None
    site = 'dokai' if m[1] else 'kaiwa'
    return '%s/%sk/homework/%s/sound/%s.mp3' % (site, m[2], site, name)


def titles(site, lesson):
    """文法の一覧（Nk-p.html）に並ぶ題。順番も一覧のとおり。"""
    path = os.path.join(ROOT, site, '%dk' % lesson, 'homework', site, '%dk-p.html' % lesson)
    with open(path, encoding='utf-8') as f:
        found = re.findall(r'<a href="(\d+k-\d+p)\.html">(.*?)</a>', f.read(), re.S)
    out = {}
    for page, body in found:
        t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', body))).strip()
        t = re.sub(r'“\s+', '“', re.sub(r'\s+”', '”', t))
        t = re.sub(r'…+', '……', t)
        t = re.sub(r'(について|の使い方)(?=[①-⑨]?$)', '', t)
        t = TYPO.get(t, t)
        m = re.fullmatch(r'“([^“”]*)”', t)
        if m and JAPANESE.search(m[1]):                 # 日本語の用語なら “ ” を外す（“ ”の中は中国語として見せる）
            t = m[1]
        out[page] = re.sub(r'“([^“”]*)”', lambda q: '“%s”' % q[1].strip(), t)
    return out


def find(words, pattern):
    """印の指定 → 語の番号の並び"""
    joined, at = '', []
    for i, w in enumerate(words):
        joined += w[1]
        at += [i] * len(w[1])
    got = set()
    for piece in pattern.split('/'):
        pos = 0
        for part in piece.split('…'):
            m = re.fullmatch(r'(.+?)(?:#(\d+))?', part)
            text, nth = m[1], int(m[2] or 0)
            i = joined.find(text, 0 if nth else pos)
            for _ in range(nth - 1):
                i = joined.find(text, i + 1)
            if i < 0:
                raise ValueError('「%s」が本文にない' % part)
            end = i + len(text)
            if (i and at[i] == at[i - 1]) or (end < len(at) and at[end] == at[end - 1]):
                raise ValueError('「%s」が語の途中で切れている（%s）' % (part, '|'.join(w[1] for w in words)))
            got.update(at[i:end])
            pos = end
    return sorted(got)


def build():
    bad, book = [], texts()
    where = {s: name for name, rows in book.items() for s in rows}
    sounds, used = {}, set()
    for n, (zh, py, name, start) in table(WORDS, 4):
        path, k = sound_file(name), key(zh, py)
        if not path or not os.path.exists(os.path.join(ROOT, path)):
            bad.append('word_sounds.tsv %d 行目: 録音がない %s %s' % (n, zh, name))
        if k in sounds:
            bad.append('word_sounds.tsv %d 行目: 重複 %s' % (n, k))
        skip = max(0, round(float(start or 0) - .1, 2))
        sounds[k] = name + ('@%g' % skip if skip >= .12 else '')
    out = {}
    for name, rows in book.items():
        site, lesson = name.split('-')
        need = {}
        for s, words in rows.items():
            for w in words:
                k = key(w[1], w[2])
                if k in sounds:
                    need[k] = sounds[k]
                    used.add(k)
                else:
                    bad.append('%s: 「%s %s」の録音が word_sounds.tsv にない' % (s, w[1], w[2]))
        out[name] = {'sounds': need, 'points': titles(site, int(lesson)), 'marks': {}}
    bad += ['word_sounds.tsv: 本文に出てこない語 %s' % k for k in sounds if k not in used]
    for n, (s, page, pattern) in table(MARKS, 3):
        name = where.get(s)
        if not name:
            bad.append('grammar_marks.tsv %d 行目: 本文にない番号 %s' % (n, s))
            continue
        site = name.split('-')[0]
        if page not in out[name]['points'] or not os.path.exists(os.path.join(ROOT, site, page.split('-')[0], 'homework', site, page + '.html')):
            bad.append('grammar_marks.tsv %d 行目: 文法ページがない %s' % (n, page))
            continue
        row = out[name]['marks'].setdefault(s, [])
        if any(p == page for p, _ in row):
            bad.append('grammar_marks.tsv %d 行目: 同じ文に同じ文法が二度 %s %s' % (n, s, page))
        try:
            row.append([page, find(book[name][s], pattern)])
        except ValueError as e:
            bad.append('grammar_marks.tsv %d 行目 %s %s: %s' % (n, s, page, e))
    for name, d in out.items():
        for row in d['marks'].values():
            row.sort(key=lambda m: list(d['points']).index(m[0]))
        d['marks'] = {s: d['marks'][s] for s in book[name] if s in d['marks']}
    return bad, book, out


def dump(d):
    line = lambda o: ',\n'.join('%s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False, separators=(',', ':'))) for k, v in o.items())
    return HEAD + 'window.KD_TAP = {\n' + ',\n'.join('"%s": {\n%s\n}' % (k, line(d[k])) for k in ('points', 'marks', 'sounds')) + '\n};\n'


def main():
    bad, book, out = build()
    for b in bad:
        print('NG', b)
    if '--list' in sys.argv:
        for name, d in out.items():
            print('\n## ' + name)
            for page, title in d['points'].items():
                print('  %s %s' % (page, title))
                hits = [(s, m) for s, row in d['marks'].items() for p, m in row if p == page]
                for s, m in hits:
                    print('     %-9s %s' % (s, ''.join('【%s】' % w[1] if i in m else w[1] for i, w in enumerate(book[name][s]))))
                if not hits:
                    print('     （この課の本文に例なし）')
        return sys.exit(1 if bad else 0)
    folder = os.path.join(ROOT, 'handbook', 'tap')
    os.makedirs(folder, exist_ok=True)
    for name, d in out.items():
        path, fresh = os.path.join(folder, name + '.js'), dump(d)
        old = open(path, encoding='utf-8').read() if os.path.exists(path) else ''
        if old != fresh:
            if '--check' in sys.argv:
                print('NG 作り直しが必要', os.path.relpath(path, ROOT))
                bad.append(name)
            else:
                with open(path, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(fresh)
    marks = sum(len(r) for d in out.values() for r in d['marks'].values())
    print('NG: %d 件' % len(bad) if bad else 'OK: 単語 %d 個に録音、文法の印 %d 個' % (sum(1 for _ in table(WORDS, 4)), marks))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
