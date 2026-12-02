#!/usr/bin/env python3
"""会話・読解（全28課）の単語HTMLと音声から、単語ガチャ用データを生成する。

  python3 tools/gen_gacha_data.py          # hanzi-gacha/vocab-data.js を生成
  python3 tools/gen_gacha_data.py --check  # 最新か確認（差分があれば終了コード 1）

特徴:
  - kaiwa / dokai 各1〜14課の単語ページ（Nk-t1-*.html, Nk-t2-*.html, Nk-t.html）を解析
  - docs/content_fixes_for_teacher.md で確認待ちの未修正行（日文ずれ・ピンイン誤記の計11件）は除外
  - 全カードの実音声 MP3 の存在を確認し、同じ課の本文（Nk-h-*.html）に該当語があれば例文＋例文MP3も紐付け
  - レア度（N 60% / R 27% / SR 10% / SSR 3%）を決定論的に割り当て、各コース・各課に全レア度が含まれるよう調整
"""
import glob
import html
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, 'hanzi-gacha', 'vocab-data.js')

# docs/content_fixes_for_teacher.md 記載の未確定・誤記行（HTML本文は変更せずガチャ出題から除外）
SKIP_IDS = {
    '1k-t2-3',     # bàbai (typo)
    '5k-t-22',     # 快 -> 暑い (mismatch)
    '13k-t-29',    # gāngu (typo)
    'd1-9k-t-8',   # 第一名 -> mǎi (mismatch)
    'd1-13k-t-19', 'd1-13k-t-20', 'd1-13k-t-21', 'd1-13k-t-22',
    'd1-13k-t-23', 'd1-13k-t-24', 'd1-13k-t-25',  # 第12課の日文混入
}

SYLS = set((
    'a ai an ang ao e ei en eng er o ou r '
    'ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu '
    'pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu '
    'ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu '
    'fa fan fang fei fen feng fo fou fu '
    'da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo '
    'ta tai tan tang tao te tei teng ti tian tiao tie ting tong tou tu tuan tui tun tuo '
    'na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nun nuo nv nve nue '
    'la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve lue '
    'ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo '
    'ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo '
    'ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo '
    'ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun '
    'qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun '
    'xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun '
    'zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo '
    'cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo '
    'sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo '
    'ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo '
    'za zai zan zang zao ze zei zen zeng zi zong zou zu zuan zui zun zuo '
    'ca cai can cang cao ce cei cen ceng ci cong cou cu cuan cui cun cuo '
    'sa sai san sang sao se sen seng si song sou su suan sui sun suo '
    'ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun '
    'wa wai wan wang wei wen weng wo wu'
).split())

# 代表的な語彙への絵文字（該当しない抽象語・文法語は空文字＝カード上で落款スタンプ表示）
EMOJI_EXACT = {
    '你好': '👋', '您好': '🙇', '再见': '👋', '谢谢': '🙏', '不客气': '😊', '对不起': '🙇',
    '老师': '👩‍🏫', '学生': '🎓', '同学': '🧑‍🎓', '朋友': '🤝', '男朋友': '💑', '女朋友': '💑',
    '爸爸': '👨', '妈妈': '👩', '哥哥': '👦', '姐姐': '👧', '弟弟': '👦', '妹妹': '👧',
    '爷爷': '👴', '奶奶': '👵', '家人': '👨‍👩‍👧‍👦', '孩子': '🧒',
    '中国': '🇨🇳', '日本': '🇯🇵', '北京': '🏯', '上海': '🏙️', '东京': '🗼', '长城': '🧱',
    '学校': '🏫', '大学': '🏛️', '图书馆': '📚', '医院': '🏥', '饭馆': '🏮', '饭馆儿': '🏮',
    '食堂': '🍱', '商店': '🏪', '超市': '🛒', '银行': '🏦', '邮局': '📮', '机场': '🛫',
    '车站': '🚉', '公园': '🌳', '房间': '🚪', '家': '🏠', '宿舍': '🏢', '教室': '🖍️',
    '书': '📖', '中文书': '📕', '词典': '📘', '杂志': '📰', '报纸': '🗞️', '本子': '📓',
    '笔': '🖊️', '圆珠笔': '🖊️', '铅笔': '✏️', '书包': '🎒', '地图': '🗺️', '信': '✉️',
    '茶': '🍵', '乌龙茶': '🍵', '红茶': '☕', '绿茶': '🍵', '咖啡': '☕', '水': '💧',
    '牛奶': '🥛', '啤酒': '🍺', '酒': '🍶', '可乐': '🥤', '果汁': '🧃',
    '饭': '🍚', '米饭': '🍚', '早饭': '🍳', '午饭': '🍱', '晚饭': '🍲', '菜': '🥗',
    '中国菜': '🥘', '日本菜': '🍣', '饺子': '🥟', '包子': '🥟', '面条': '🍜', '面包': '🍞',
    '烤鸭': '🦆', '北京烤鸭': '🦆', '麻婆豆腐': '🌶️', '火锅': '🍲', '点心': '🥮', '月饼': '🥮',
    '水果': '🍎', '苹果': '🍎', '香蕉': '🍌', '西瓜': '🍉', '草莓': '🍓', '鸡蛋': '🥚',
    '肉': '🥩', '鱼': '🐟', '汤': '🥣', '筷子': '🥢',
    '猫': '🐱', '小猫': '🐱', '狗': '🐶', '小狗': '🐶', '熊猫': '🐼', '鸟': '🐦',
    '花': '🌸', '树': '🌲', '山': '⛰️', '富士山': '🗻', '海': '🌊', '河': '🏞️',
    '天气': '🌤️', '晴天': '☀️', '太阳': '☀️', '月亮': '🌙', '雨': '🌧️', '下雨': '🌧️',
    '雪': '❄️', '下雪': '❄️', '风': '🍃', '春天': '🌸', '夏天': '🌻', '秋天': '🍁', '冬天': '⛄',
    '热': '🥵', '冷': '🥶', '暖和': '☀️', '凉快': '🎐',
    '公共汽车': '🚌', '汽车': '🚗', '出租车': '🚕', '自行车': '🚲', '电车': '🚃', '地铁': '🚇',
    '火车': '🚄', '新干线': '🚅', '飞机': '✈️', '船': '⛴️',
    '电话': '☎️', '打电话': '📞', '手机': '📱', '电脑': '💻', '电视': '📺', '电影': '🎬',
    '音乐': '🎵', '歌': '🎤', '唱歌': '🎤', '跳舞': '💃', '照片': '📷', '照相机': '📷',
    '运动': '🏃', '打网球': '🎾', '网球': '🎾', '篮球': '🏀', '打篮球': '🏀', '足球': '⚽',
    '棒球': '⚾', '乒乓球': '🏓', '游泳': '🏊', '跑步': '🏃', '散步': '🚶', '爬山': '🥾',
    '太极拳': '🥋', '围棋': '⚫',
    '买': '🛍️', '买东西': '🛍️', '钱': '💴', '日元': '💴', '人民币': '💴', '便宜': '🏷️', '贵': '💎',
    '衣服': '👕', '毛衣': '🧶', '裙子': '👗', '鞋': '👟', '礼物': '🎁', '手表': '⌚', '伞': '☂️',
    '看病': '🩺', '医生': '🩺', '感冒': '😷', '发烧': '🤒', '药': '💊', '头疼': '🤕', '嗓子': '😷',
    '休息': '🛋️', '睡觉': '😴', '起床': '⏰', '洗澡': '🛁',
    '生日': '🎂', '春节': '🧧', '暑假': '🏖️', '寒假': '⛄', '旅行': '🧳', '留学': '✈️',
    '时间': '🕒', '今天': '📅', '明天': '📆', '昨天': '🗓️', '早上': '🌅', '晚上': '🌃',
    '学习': '📝', '宿题': '✏️', '作业': '✏️', '考试': '💯', '问题': '❓', '汉字': '🀄',
    '中文': '🀄', '汉语': '🀄', '日语': '🗾', '英语': '🔤',
    '喜欢': '❤️', '高兴': '😄', '愉快': '😊', '快乐': '🎉', '漂亮': '✨', '好看': '✨',
    '好吃': '😋', '忙': '💼', '累': '😮‍💨', '加油': '💪',
}


def clean_html(s):
    s = html.unescape(re.sub(r'<[^>]+>', '', s))
    return re.sub(r'[\s\u3000\u00a0\u2002\u2003]+', ' ', s).strip()


def base_char(c):
    d = unicodedata.normalize('NFD', c.lower())
    b = ''.join(ch for ch in d if unicodedata.category(ch) != 'Mn')
    if '\u0308' in d:
        b = 'v'
    return b


def split_pinyin(py):
    out = []
    # 括弧付きの別読み 例: wéi(wèi) は先頭読みをルビ用に使う
    py_main = re.sub(r'[\(（][^\)）]*[\)）]', '', py).strip() or py.strip()
    for tok in re.split(r"[\s'’]+", py_main):
        if not tok:
            continue
        for m in re.finditer(r'[^\W\d_]+|…+|\.+|[^\w\s]+|\d+', tok, re.U):
            seg = m.group(0)
            if not re.match(r'^[^\W\d_]+$', seg, re.U):
                out.append(seg)
                continue
            base = ''.join(base_char(c) for c in seg)
            memo = {}

            def go(i):
                if i == len(base):
                    return []
                if i in memo:
                    return memo[i]
                for ln in range(min(6, len(base) - i), 0, -1):
                    if base[i:i + ln] in SYLS:
                        r = go(i + ln)
                        if r is not None:
                            memo[i] = [i + ln] + r
                            return memo[i]
                memo[i] = None
                return None

            ends = go(0)
            if not ends:
                out.append(seg)
            else:
                st = 0
                for e in ends:
                    # 儿化音（単独 r）で漢字が「儿」を含む場合はそのまま、含まない場合は前音節へ結合
                    out.append(seg[st:e])
                    st = e
    return out


def align_syls(hanzi, py):
    # 漢字側も連続する「……」を漢字1文字ずつと対応しやすいトークンに分解
    h_tokens = re.findall(r'…+|.', hanzi)
    syls = split_pinyin(py)
    # 儿化（例: 饭馆儿 fànguǎnr → ['fàn','guǎn','r']）は一致
    if len(syls) == len(h_tokens):
        return [[h_tokens[i], syls[i]] for i in range(len(h_tokens))]
    # 一致しない場合は語全体を1組として返す
    return [[hanzi, py]]


def load_lesson_titles(site):
    p = os.path.join(ROOT, site, 'assets', 'ui', 'lessons.js')
    s = open(p, encoding='utf-8').read()
    m = re.search(r'window\.UI_LESSONS\s*=\s*(\{.*\})\s*;?\s*$', s, re.S)
    return json.loads(m.group(1)).get('titles', {}) if m else {}


def load_sentences(site, n):
    base = os.path.join(ROOT, site, f'{n}k', 'homework', site)
    sents = []
    seen = set()
    for hf in sorted(glob.glob(os.path.join(base, f'{n}k-h*.html'))):
        s = open(hf, encoding='utf-8', errors='ignore').read()
        chs = dict(re.findall(r'<lable[^>]*id="([^"]+)_ch"[^>]*>(.*?)</lable>', s, re.I | re.S))
        jps = dict(re.findall(r'<lable[^>]*id="([^"]+)_jp"[^>]*>(.*?)</lable>', s, re.I | re.S))
        for k, raw_ch in chs.items():
            if k in seen:
                continue
            seen.add(k)
            ch = re.sub(r'^[A-ZＡ-Ｚ][:：]\s*', '', clean_html(raw_ch))
            jp = re.sub(r'^[A-ZＡ-Ｚ][:：]\s*', '', clean_html(jps.get(k, '')))
            rel_mp3 = f'../{site}/{n}k/homework/{site}/sound/{k}.mp3'
            if ch and os.path.exists(os.path.join(base, 'sound', f'{k}.mp3')):
                sents.append((ch, jp, rel_mp3))
    return sents


def match_sentence(hanzi, sents):
    # 「……」「（…）」を除いた検索キー
    core = re.sub(r'[….（）\(\)\s]+', '', hanzi)
    if not core:
        return None
    # 短すぎず長すぎない文を優先（12〜34文字付近がカード上で最も読みやすい）
    cands = [s for s in sents if core in s[0]]
    if not cands and '……' in hanzi:
        parts = [p for p in hanzi.split('……') if p]
        if len(parts) >= 2:
            pat = re.compile('.*'.join(re.escape(p) for p in parts))
            cands = [s for s in sents if pat.search(s[0])]
    if not cands:
        return None
    cands.sort(key=lambda s: abs(len(s[0]) - 18))
    best = cands[0]
    return [best[0], best[1], best[2]]


def mix_hash(idx, key):
    h = (idx * 2654435761) & 0xFFFFFFFF
    for ch in key:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    h ^= (h >> 16)
    h = (h * 0x21F0AAAD) & 0xFFFFFFFF
    h ^= (h >> 15)
    return h


def assign_rarities(cards):
    # まず決定論ハッシュで全体比率 N:60% / R:27% / SR:10% / SSR:3% を割り当てる
    by_group = {}
    for c in cards:
        by_group.setdefault((c['site'], c['lesson']), []).append(c)

    for (site, lesson), grp in sorted(by_group.items()):
        scored = sorted(grp, key=lambda x: mix_hash(x['id'], x['key']))
        m = len(scored)
        # 各課（約25〜35語）に必ず SSR>=1, SR>=2, R>=6, 残り N を配分し、どの課プールでも全レア度が出るようにする
        n_ssr = max(1, round(m * 0.035))
        n_sr = max(2, round(m * 0.105))
        n_r = max(5, round(m * 0.27))
        for i, item in enumerate(scored):
            if i < n_ssr:
                item['rarity'] = 'SSR'
            elif i < n_ssr + n_sr:
                item['rarity'] = 'SR'
            elif i < n_ssr + n_sr + n_r:
                item['rarity'] = 'R'
            else:
                item['rarity'] = 'N'


def pick_emoji(hanzi):
    core = re.sub(r'[….（）\(\)\s]+', '', hanzi)
    if hanzi in EMOJI_EXACT:
        return EMOJI_EXACT[hanzi]
    if core in EMOJI_EXACT:
        return EMOJI_EXACT[core]
    return ''


def build_data():
    titles = {s: load_lesson_titles(s) for s in ('kaiwa', 'dokai')}
    cards = []
    cid = 0

    for site in ('kaiwa', 'dokai'):
        seen_k = set()
        for n in range(1, 15):
            base = os.path.join(ROOT, site, f'{n}k', 'homework', site)
            sents = load_sentences(site, n)
            # 分割ページ（Nk-t1-*, Nk-t2-*）を先に走査して正確なページリンクを取得し、残りを Nk-t.html で補完
            tfiles = (
                sorted(glob.glob(os.path.join(base, f'{n}k-t1-*.html')))
                + sorted(glob.glob(os.path.join(base, f'{n}k-t2-*.html')))
                + sorted(glob.glob(os.path.join(base, f'{n}k-t.html')))
            )
            for tf in tfiles:
                fname = os.path.basename(tf)
                s = open(tf, encoding='utf-8', errors='ignore').read()
                chs = re.findall(r'<lable[^>]*id="([^"]+)_ch"[^>]*>(.*?)</lable>', s, re.I | re.S)
                pys = dict(re.findall(r'<lable[^>]*id="([^"]+)_py"[^>]*>(.*?)</lable>', s, re.I | re.S))
                jps = dict(re.findall(r'<lable[^>]*id="([^"]+)_jp"[^>]*>(.*?)</lable>', s, re.I | re.S))
                for k, raw_ch in chs:
                    if k in seen_k or k in SKIP_IDS:
                        continue
                    seen_k.add(k)
                    hanzi = clean_html(raw_ch)
                    pinyin = clean_html(pys.get(k, ''))
                    gloss = clean_html(jps.get(k, ''))
                    mp3_disk = os.path.join(base, 'sound', f'{k}.mp3')
                    if not (hanzi and pinyin and gloss and os.path.exists(mp3_disk)):
                        continue
                    cid += 1
                    ex = match_sentence(hanzi, sents)
                    card = {
                        'id': cid,
                        'key': f'{site}:{k}',
                        'site': site,
                        'lesson': n,
                        'hanzi': hanzi,
                        'pinyin': pinyin,
                        'ruby': align_syls(hanzi, pinyin),
                        'gloss': gloss,
                        'emoji': pick_emoji(hanzi),
                        'mp3': f'../{site}/{n}k/homework/{site}/sound/{k}.mp3',
                        'page': f'../{site}/{n}k/homework/{site}/{fname}',
                    }
                    if ex:
                        card['ex'] = ex
                    cards.append(card)

    assign_rarities(cards)
    payload = {
        'titles': titles,
        'cards': cards,
    }
    return '/* Auto-generated by tools/gen_gacha_data.py — do not edit by hand. */\nwindow.KD_GACHA_DATA = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n'


def main():
    content = build_data()
    if '--check' in sys.argv:
        cur = open(OUT_PATH, encoding='utf-8').read() if os.path.exists(OUT_PATH) else ''
        if cur == content:
            print('OK: hanzi-gacha/vocab-data.js は最新です')
            sys.exit(0)
        print('NG: hanzi-gacha/vocab-data.js が古いか未生成です（python3 tools/gen_gacha_data.py を実行）')
        sys.exit(1)

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)

    data = json.loads(content.split('=', 1)[1].rstrip(';\n'))
    cards = data['cards']
    by_r = {}
    for c in cards:
        by_r[c['rarity']] = by_r.get(c['rarity'], 0) + 1
    with_ex = sum(1 for c in cards if 'ex' in c)
    with_em = sum(1 for c in cards if c['emoji'])
    print(f'Generated {len(cards)} cards (examples: {with_ex}, emojis: {with_em}, rarities: {by_r}) -> {os.path.relpath(OUT_PATH, ROOT)}')


if __name__ == '__main__':
    main()
