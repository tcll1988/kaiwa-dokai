#!/usr/bin/env python3
"""練習問題の「セット」情報・問題の種類と本文・単語・文法のページ番号を assets/ui/lessons.js の
"sets" / "kinds" / "pages" に、全体の問題数を kaiwa/assets/ui/ui.js の /*KD-TOTALS*/ に書き込む

  python3 tools/gen_sets.py          # 書き込み
  python3 tools/gen_sets.py --check  # 最新かどうかだけ確認（違えば終了コード 1）

宿題メニューの「問題1」= 9k-l1-1.html〜9k-l1-5.html のような 1 セット。
  "sets": {"9k-l1": [5, 5]}  … [ページ数, 確認ボタン（小問）の数]
ui.js がこれを使って、宿題メニューに「✓ 3/5」、問題ページに「問題1（2/5）」を表示する。
問題ページを足したり消したりしたら、このスクリプトを実行してください（CI でもチェック）。
"""
import os, re, sys, json, html, collections
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
check = '--check' in sys.argv
bad = 0
TOTALS = {}   # {"kaiwa": {"all": 462, "1": 35, ...}, "dokai": {...}} … ui.js の SITE_Q（トップページの「進捗 24 / 462 問」など）

# 宿題メニューに出す「問題の種類」。各セット 1 ページ目の指示文から判定する（上から順に最初に当たったもの）
KIND_RULES = [
    (r'発音と声調を練習', '朗読練習'),
    (r'「ピンイン」をつけ', 'ピンインをつける（数字で入力）'),
    (r'声調記号をつけ', '聞き取り・声調（数字で入力）'),
    (r'声調の組み合わせ', '声調の組み合わせ（選択）'),
    (r'並べ[替変]え', '並べ替え（番号で入力）'),
    (r'誤りを訂正', '誤りの訂正（入力）'),
    (r'短文を読んで', '短文読解（選択）'),
    (r'中国語に訳し', '中国語に訳す（入力）'),
    (r'日本語に訳し', '聞き取り・書き取り・日本語訳（入力）'),
    (r'録音と会話', '聞き取り・会話文（選択＋書き取り）'),
    (r'読まれたほう', '聞き取り（選択）'),
    (r'答えとして最も適切', '聞き取り・応答（選択）'),
    (r'対となる会話文', '会話文の組み合わせ（選択）'),
    (r'日本語の意味として正しい中国語', '日本語に合う中国語（選択）'),
    (r'穴埋め問題|下線の\s*上\s*に\s*入れ', '穴埋め（選択）'),
    (r'場合にもっとも適切な中国語の表現', '場面に合う表現（選択）'),
]


def page_text(path):
    s = open(path, encoding='utf-8', errors='replace').read()
    s = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', s)
    s = re.sub(r'(?s)<!--.*?-->', ' ', s)
    return re.sub(r'[\s　]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s)))


def kind_of(path):
    t = page_text(path)
    for pat, label in KIND_RULES:
        if re.search(pat, t):
            return label
    return ''
for site in ('kaiwa', 'dokai'):
    sets = collections.defaultdict(lambda: [0, 0])
    for dp, dn, fn in os.walk(os.path.join(ROOT, site)):
        for f in fn:
            m = re.match(r'(\d+k-l\d*)-(\d+)\.html$', f)
            if not m:
                continue
            s = re.sub(r'<!--.*?-->', '', open(os.path.join(dp, f), encoding='utf-8', errors='replace').read(), flags=re.S)
            n = len(re.findall(r'doRight\(\s*\d+\s*,\s*\d+\s*\)', s))
            if not n:
                continue
            sets[m.group(1)][0] += 1
            sets[m.group(1)][1] += n
    key = lambda k: (int(k.split('k')[0]), k)
    data = {k: sets[k] for k in sorted(sets, key=key)}
    tot = collections.Counter()
    for k, v in data.items():
        tot[str(int(k.split('k')[0]))] += v[1]
    TOTALS[site] = dict({'all': sum(tot.values())}, **{n: tot[n] for n in sorted(tot, key=int)})
    # 本文・単語・文法のページ番号（ui.js の「本文 1 2 3 4」ページ送りと「次は 単語へ」の判定用）
    #   "pages": {"9": {"h": [1,2,3,4], "t1": [1,2,3], "t2": [1,2], "p": [1,2,3,4,5,6]}}
    pages = collections.defaultdict(lambda: collections.defaultdict(list))
    for dp, dn, fn in os.walk(os.path.join(ROOT, site)):
        for f in fn:
            m = re.match(r'(\d+)k-(h|t1|t2)-(\d+)\.html$', f) or re.match(r'(\d+)k-(\d+)(p)\.html$', f)
            if not m:
                continue
            if m.group(3) == 'p':
                pages[m.group(1)]['p'].append(int(m.group(2)))
            else:
                pages[m.group(1)][m.group(2)].append(int(m.group(3)))
    pdata = {n: {k: sorted(v) for k, v in sorted(pages[n].items())} for n in sorted(pages, key=int)}
    # 問題の種類（宿題メニュー用）
    kinds = {}
    for k in data:
        first = os.path.join(ROOT, site, k.split('-')[0], 'homework', site, k + '-1.html')
        if os.path.exists(first):
            kd = kind_of(first)
            if kd:
                kinds[k] = kd
    p = os.path.join(ROOT, site, 'assets', 'ui', 'lessons.js')
    src = open(p, encoding='utf-8').read()
    m = re.match(r'\s*window\.UI_LESSONS\s*=\s*(\{.*\})\s*;?\s*$', src, re.S)
    obj = json.loads(m.group(1))
    if obj.get('sets') == data and obj.get('pages') == pdata and obj.get('kinds') == kinds:
        print(site, 'sets: 最新', len(data))
        continue
    if check:
        print(site, 'sets / pages / kinds が古い → python3 tools/gen_sets.py を実行してください'); bad = 1
        continue
    obj['sets'] = data
    obj['pages'] = pdata
    obj['kinds'] = kinds
    open(p, 'w', encoding='utf-8').write('window.UI_LESSONS=' + json.dumps(obj, ensure_ascii=False) + ';\n')
    print(site, 'sets / pages を書き込みました', len(data))

# ui.js（正本は kaiwa/assets/ui/ui.js）の問題数の表。トップページは lessons.js を読まないので ui.js に持たせる
uj = os.path.join(ROOT, 'kaiwa', 'assets', 'ui', 'ui.js')
src = open(uj, encoding='utf-8').read()
want = '/*KD-TOTALS*/' + json.dumps(TOTALS, ensure_ascii=False, separators=(',', ':')) + '/*KD-TOTALS-END*/'
cur = re.search(r'/\*KD-TOTALS\*/.*?/\*KD-TOTALS-END\*/', src)
if not cur:
    print('ui.js に /*KD-TOTALS*/ の目印がありません'); bad = 1
elif cur.group(0) == want:
    print('ui.js 問題数: 最新', TOTALS['kaiwa']['all'], TOTALS['dokai']['all'])
elif check:
    print('ui.js の問題数が古い → python3 tools/gen_sets.py と python3 tools/sync_assets.py を実行してください'); bad = 1
else:
    open(uj, 'w', encoding='utf-8').write(src[:cur.start()] + want + src[cur.end():])
    print('ui.js 問題数を書き込みました（python3 tools/sync_assets.py で読解側にもコピーしてください）')
sys.exit(bad)
