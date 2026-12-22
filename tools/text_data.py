#!/usr/bin/env python3
"""本文の一字ごとのピンイン（handbook/text/*.js）を、本文ページと突き合わせる。

  python3 tools/text_data.py --check   # 本文と違うところがあれば終了コード 1（CI 用）
  python3 tools/text_data.py           # 本文の声調記号や大文字を直したあと、データに写す

データの形（一文が一行）:
  "6k-h-3": [[0.22,"我","Wǒ"],[0.45,"去","qù"], … ,[1.16,"电影","diàn yǐng"],"。",2.05]
  語は [音声の中で始まる秒, 漢字, 一字ごとのピンイン（空白で区切る）]、句読点は文字列、最後の数は読み終わりの秒。
  秒が null の語は、その文の音声に入っていない（ト書きなど）。数字は「208」のように一まとまりで扱う。
本文の漢字が変わった文、綴りまで変わった文は自動では直せないので名前を出す。その文のデータを手で直す。
音声を差し替えた文は秒も変わる。reader.js は漢字が本文と違う課では、従来の一行のピンインに戻る。
"""
import glob, html, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 本文のピンインの側に乱れがあり、データでは漢字の順に直してある文（docs/content_fixes_for_teacher.md）
KNOWN = {'1k-h-3', '14k-h-16', 'd1-12k-h-9'}
LABEL = re.compile(r'<lable\b[^>]*\bid="([\w-]+)_(ch|py)"[^>]*>(.*?)</lable>', re.S | re.I)


def page_texts():
    out = {}
    for path in glob.glob(os.path.join(ROOT, '*', '*k', 'homework', '*', '*k-h-*.html')):
        course, lesson = os.path.relpath(path, ROOT).split(os.sep)[:2]
        with open(path, encoding='utf-8') as f:
            for key, kind, body in LABEL.findall(f.read()):
                text = html.unescape(re.sub(r'<[^>]+>', '', body))
                text = re.sub(r'^\s*[AB]\s*[:：]', '', text)
                out.setdefault('%s-%02d' % (course, int(lesson[:-1])), {}).setdefault(key, {})[kind] = text
    return out


def letters(text):
    """声調記号の付いた字母だけを、一つずつ。"""
    return [c for c in unicodedata.normalize('NFC', text) if c.isalpha()]


def bare(chars):
    return [unicodedata.normalize('NFD', c)[0].lower() for c in chars]


def main():
    check, bad, changed = '--check' in sys.argv, 0, 0
    pages = page_texts()
    for name, texts in sorted(pages.items()):
        path = os.path.join(ROOT, 'handbook', 'text', name + '.js')
        if not os.path.exists(path):
            print('NG データがありません', os.path.relpath(path, ROOT)); bad += 1
            continue
        with open(path, encoding='utf-8') as f:
            source = f.read()
        head, body = source.split('window.KD_TEXT = ', 1)
        data = json.loads(body.rstrip().rstrip(';'))
        for key in sorted(set(texts) ^ set(data)):
            print('NG 本文とデータの片方にしかない文', name, key); bad += 1
        for key, row in data.items():
            if key not in texts:
                continue
            words = [w for w in row if isinstance(w, list)]
            zh = ''.join(w[1] if isinstance(w, list) else w for w in row[:-1])
            if zh != re.sub(r'\s+', '', texts[key]['ch']):
                print('NG 漢字が違う', name, key); bad += 1
                continue
            times = [w[0] for w in words if w[0] is not None]
            shape = all(w[1].isdigit() or len(w[1]) == len(w[2].split(' ')) for w in words)
            if times != sorted(times) or times[-1] >= row[-1] or not shape:
                print('NG データの形', name, key); bad += 1
            if key in KNOWN:
                continue
            now, want = letters(''.join(w[2] for w in words)), letters(texts[key]['py'])
            if now == want:
                continue
            if check or bare(now) != bare(want):
                print('NG ピンインが違う', name, key, texts[key]['py'].strip()); bad += 1
                continue
            it = iter(want)
            for w in words:
                w[2] = ''.join(next(it) if c.isalpha() else c for c in unicodedata.normalize('NFC', w[2]))
            changed += 1
        if not check:
            lines = ',\n'.join('%s: %s' % (json.dumps(k), json.dumps(r, ensure_ascii=False, separators=(',', ':'))) for k, r in data.items())
            fresh = head + 'window.KD_TEXT = {\n' + lines + '\n};\n'
            if fresh != source:
                with open(path, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(fresh)
    total = sum(map(len, pages.values()))
    print(('NG: %d 件' % bad) if bad else 'OK: 本文 %d 文、漢字もピンインも一致%s' % (total, '' if check else '（%d 文を更新）' % changed))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
