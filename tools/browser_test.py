#!/usr/bin/env python3
"""ブラウザでの動作テスト（任意。Playwright が必要: pip install playwright && playwright install chromium）

  python3 tools/browser_test.py                # 全ページ（数分）
  python3 tools/browser_test.py --sample 40    # 各種類から抜き出して
  python3 tools/browser_test.py --chrome /usr/bin/google-chrome

各ページを実際に開いて
  - JavaScript のエラーが出ないか（読み込み時・操作時）
  - 会話第2課の本文2ページでA/Bの一往復、補助表示、宿題への導線を確認
  - 本文/単語ページ: 「全文朗読」で文が上から順に 1 回ずつ再生され、終わったら止まるか、
    単文クリック後に勝手に次の文へ進まないか、表示切替でエラーが出ないか
    （音は出さず、play() を記録して ended を模擬）
  - 練習問題: すべての「確認」で、正しい答え → 〇、間違い → もう一度 → 2 回目で正解表示
  - 聞き取り「再生」: 指定の mp3 が再生されるか
  - スマホ幅（375px、単語ページは「全部」表示でも）で横にはみ出さないか
  - 文字と背景のコントラストが 4.5 以上（大きい文字は 3 以上）か（--theme dark で夜間モードも）
  - ボタン・入力欄・選択肢の高さが 40px 以上か（押しやすさ）
  - 練習問題の最初の「確認」が、開いた直後の画面（375×812）に入っているか（参考値。エラーにはしない）
を確かめます。
"""
import os, re, sys, json, random, argparse, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--root', default=ROOT)
ap.add_argument('--sample', type=int, default=0)
ap.add_argument('--chrome', default=None)
ap.add_argument('--load-only', action='store_true', help='読み込み時のエラーだけ調べる（旧版との比較用）')
ap.add_argument('--out', default=None)
ap.add_argument('--theme', choices=['light', 'dark'], default=None, help='夜間モード（dark）／昼（light）で調べる。コントラストの確認用')
a = ap.parse_args()

pages = []
for site in ['kaiwa', 'dokai']:
    for dp, dn, fn in os.walk(os.path.join(a.root, site)):
        if os.sep + os.path.join('dokai', 'dokai') in dp:
            continue
        for f in sorted(fn):
            if f.endswith('.html'):
                pages.append(os.path.relpath(os.path.join(dp, f), a.root))
pages.sort()
if a.sample:
    random.seed(1)
    kinds = {}
    for p in pages:
        b = os.path.basename(p)
        k = re.sub(r'\d+', 'N', b)
        kinds.setdefault(k, []).append(p)
    pick = set()
    for k, v in kinds.items():
        pick.update(random.sample(v, min(len(v), max(1, a.sample * len(v) // len(pages) + 1))))
    pages = sorted(pick)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x):
        pass


srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=a.root))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_address[1]

STUB = """
// アニメーション・色の切り替え途中を測らないように（コントラスト判定用）
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style');
  st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
  (document.head || document.documentElement).appendChild(st);
});
window.__plays = [];
HTMLMediaElement.prototype.play = function () { window.__plays.push(decodeURIComponent(this.getAttribute('src') || '').split('/').pop()); return Promise.resolve(); };
HTMLMediaElement.prototype.pause = function () {};
window.__ended = 0;
(function () { var oa = HTMLMediaElement.prototype.addEventListener; HTMLMediaElement.prototype.addEventListener = function (t, f, o) { if (t === 'ended') window.__ended++; return oa.call(this, t, f, o); }; })();
window.__audios = 0;
(function () { var OA = window.Audio; window.Audio = function (s) { window.__audios++; return new OA(s); }; })();
window.alert = function (m) { window.__alerts = (window.__alerts || []).concat([String(m)]); };
"""

DIALOGUE_JS = """() => {
  const lines = [...document.querySelectorAll('button.dlg-line')];
  if (lines.length !== 6) return 'expected six turns';
  const [a, b] = lines.map(line => line.getBoundingClientRect());
  const view = document.querySelector('.kd-stage');
  if (lines[0].dataset.role !== 'A' || lines[1].dataset.role !== 'B' ||
      a.left >= b.left || a.bottom > b.top || b.bottom > view.getBoundingClientRect().bottom ||
      view.scrollWidth > view.clientWidth) return 'first exchange not visible';
  if (!document.querySelector('.kd-rail-mods a[href$="2k-l.html"]')) return 'homework link missing';
  const [py, jp] = document.querySelectorAll('.dlg-aids button');
  const visible = id => document.getElementById(id).getBoundingClientRect().height > 0;
  const mode = () => [visible('td_py_1'), visible('td_jp_1')].map(Number).join('');
  const modes = [mode()];
  for (const button of [py, jp, py, jp]) {
    button.click();
    modes.push(mode());
  }
  if (modes.join() !== '11,01,00,10,11') return 'reading aids: ' + modes.join();
  return '';
}"""

READER_JS = """() => {
  const res = {};
  const ids = []; const seen = {};
  document.querySelectorAll('[onclick*="fileStart"][id$="_ch"]').forEach(e => { const k = e.id.split('_')[0]; if (!seen[k]) { seen[k] = 1; ids.push(k + '.mp3'); } });
  const au = document.getElementById('audiolocal');
  window.__plays = [];
  playAllRadioList(3);
  const hl = [];
  for (let i = 0; i < ids.length + 3; i++) {
    hl.push(document.querySelectorAll('.kd-playing').length);
    au.dispatchEvent(new Event('ended'));
  }
  res.expected = ids; res.played = window.__plays.slice(); res.hl = hl;
  res.after = document.querySelectorAll('.kd-playing').length;
  // 単文クリック → ended → 次へ進まない
  window.__plays = [];
  const el = document.getElementById(ids[Math.min(1, ids.length - 1)].replace('.mp3', '') + '_ch');
  if (el) { el.click(); au.dispatchEvent(new Event('ended')); au.dispatchEvent(new Event('ended')); }
  res.single = window.__plays.slice();
  // 全文朗読の途中で停止
  playAllRadioList(3); au.dispatchEvent(new Event('ended'));
  const b = Array.from(document.querySelectorAll('input[type=button]')).find(x => x.value === '終了');
  if (b) b.click(); else myrefresh();
  window.__plays = []; au.dispatchEvent(new Event('ended'));
  res.afterStop = window.__plays.length + document.querySelectorAll('.kd-playing').length;
  // 全文朗読ボタン：押すと「停止」表示、もう一度押すと止まって元の表示に
  const ab = Array.from(document.querySelectorAll('input[type=button]')).find(x => /playAllRadioList/.test(x.getAttribute('onclick') || ''));
  res.toggle = 'skip';
  if (ab) {
    const label = ab.value; window.__plays = [];
    ab.click(); const on = ab.value + '|' + ab.getAttribute('aria-pressed');
    ab.click(); const off = ab.value + '|' + ab.getAttribute('aria-pressed') + '|' + document.querySelectorAll('.kd-playing').length;
    au.dispatchEvent(new Event('ended'));
    res.toggle = (on === '停止|true' && off === label + '|false|0' && window.__plays.length === 1) ? 'ok' : ('NG ' + on + ' / ' + off + ' plays=' + window.__plays.length);
  }
  res.listeners = window.__ended; res.newAudio = window.__audios;
  // 表示切替
  const sel = document.getElementById('language_1');
  res.view = 'skip';
  if (sel) {
    sel.value = 'everything'; sel.dispatchEvent(new Event('change'));
    const hidden = Array.from(document.querySelectorAll('[id^="td_py"],[id^="td_jp"]')).filter(x => x.style.display === 'none').length;
    res.wideAll = document.documentElement.scrollWidth;
    sel.value = 'chinese'; sel.dispatchEvent(new Event('change'));
    const shown = Array.from(document.querySelectorAll('[id^="td_py"],[id^="td_jp"]')).filter(x => x.style.display !== 'none').length;
    res.view = (hidden === 0 && shown === 0) ? 'ok' : ('NG hidden=' + hidden + ' shown=' + shown);
    try { localStorage.clear(); } catch (e) {}
  }
  return res;
}"""

QUIZ_JS = """() => {
  const out = { n: 0, ok: 0, bad: [], flow: null, fileplay: null, freeN: 0, freeBad: [] };
  const btns = Array.from(document.querySelectorAll('[onclick^="doRight("]'));
  const fieldsOf = q => { const one = document.getElementById(q); if (one) return [one]; const l = []; let k = 1, e; while ((e = document.getElementById(q + '_' + k))) { l.push(e); k++; } return l; };
  btns.forEach((btn, idx) => {
    const m = btn.getAttribute('onclick').match(/doRight\\((\\d+)\\s*,\\s*(\\d+)\\)/); if (!m) return;
    const q = m[1] + '_' + m[2]; out.n++;
    const ans = KDQuiz.findAnswer(+m[1], +m[2]); const fs = fieldsOf(q);
    const parts = fs.length > 1 ? ans.split('@') : [ans];
    fs.forEach((f, i) => { f.value = parts[i]; });
    btn.click();
    const r = document.getElementById(q + '_R');
    if (r && r.textContent.trim() === '〇' && r.classList.contains('is-ok')) out.ok++; else out.bad.push(q + ' → ' + (r ? r.textContent : 'no _R') + ' / ans=' + ans);
    // 翻訳欄：間違えたら（他の欄は正しくても）〇にならず、× ＋模範解答をすぐ表示（原版どおり 1 回目から）
    const freeIdx = fs.map((f, i) => KDQuiz.isFree(f, parts[i])).map((b, i) => b ? i : -1).filter(i => i >= 0);
    if (freeIdx.length) {
      out.freeN++;
      freeIdx.forEach(i => { fs[i].value = 'まちがい'; });
      btn.click();
      const t = r.textContent, c = r.className;
      if (!(c.split(' ').indexOf('is-ng') >= 0 && c.split(' ').indexOf('is-model') >= 0 && t === parts.slice(0, fs.length).join('\\n') && !document.getElementById(q + '_self')))
        out.freeBad.push(q + ' → ' + t + ' / ' + c);
      fs.forEach((f, i) => { f.value = parts[i]; });
      btn.click();
      if (r.textContent.trim() !== '〇') out.freeBad.push(q + ' 正解なのに ' + r.textContent);
    }
    if (idx === 0) {
      // 間違い → もう一度 → 正解表示、未回答
      const f0 = fs[0];
      const wrong = f0.tagName === 'SELECT' ? (Array.from(f0.options).map(o => o.value).find(v => v !== '0' && v !== parts[0]) || 'ZZ') : 'まちがい';
      f0.value = wrong; btn.click(); const s1 = r.textContent.trim() + '|' + r.className;
      btn.click(); const s2 = r.textContent.trim() + '|' + r.className;
      f0.value = f0.tagName === 'SELECT' ? '0' : ''; btn.click(); const s3 = r.textContent.trim();
      out.flow = [s1, s2, s3];
      out.live = r.getAttribute('aria-live'); out.cls = r.className;
      out.free = KDQuiz.isFree(f0, parts[0]);
      out.selfBtn = !!document.getElementById(q + '_self');
      out.modelBtn = !!document.getElementById(q + '_model');
      if (f0.tagName !== 'SELECT' && /[a-z]/i.test(parts[0]) && /[1-5]/.test(parts[0]) && /^[a-z0-9 ]+$/i.test(parts[0])) {
        // 声調数字を各音節の末尾へ（ha3o → hao3）→ 〇
        f0.value = KDQuiz.pyKey(parts[0]).split('.').join(''); fs.slice(1).forEach((f, i) => { f.value = parts[i + 1]; });
        btn.click(); out.pinyinMoved = r.textContent.trim(); out.placeholder = f0.placeholder;
        // 数字を全部最後にまとめる（di4di → didi4）→ 最後の音節以外に声調があれば × （〇 にならない）
        const syl = KDQuiz.pyKey(parts[0]).split('.');
        if (syl.slice(0, -1).some(x => /[0-9]/.test(x))) {
          f0.value = parts[0].replace(/[0-9]/g, '') + parts[0].replace(/[^0-9]/g, ''); btn.click();
          out.pinyinOtherSyl = r.textContent.trim();
        }
      }
      // 大文字・全角でも正解（記述欄）
      if (f0.tagName !== 'SELECT' && fs.length === 1) { f0.value = parts[0].toUpperCase().replace(/[a-z0-9]/gi, c => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)) + '　'; btn.click(); out.lenient = r.textContent.trim(); }
      if (fs.length > 1) { fs[0].value = wrong; btn.click(); out.perfield = fs.map(f => f.className.indexOf('is-ng') >= 0 ? 'ng' : f.className.indexOf('is-ok') >= 0 ? 'ok' : '-').join(','); }
    }
  });
  const pb = document.querySelector('[onclick^="doFilePlay("]');
  if (pb) { window.__plays = []; pb.click(); out.fileplay = [pb.getAttribute('onclick'), window.__plays.slice()]; }
  return out;
}"""

summary = {'pages': 0, 'js_errors': 0, 'pages_with_errors': [], 'reader_pages': 0, 'reader_ok': 0, 'reader_bad': [],
           'quiz_questions': 0, 'quiz_ok': 0, 'quiz_bad': [], 'quiz_flow_bad': [], 'free_bad': [], 'fileplay': 0, 'fileplay_bad': [],
           'mobile_overflow': [], 'requests_404': [], 'low_contrast': [], 'small_targets': [],
           'exercise_pages': 0, 'check_on_first_screen': 0, 'check_below_first_screen': []}

# 見た目のチェック（読み込み直後に 1 回）
A11Y_JS = r'''() => {
  const vis = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.1) return false; } return true; };
  const rgba = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const over = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
  const bgOf = el => { const layers = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;   // グラデーション・画像の上は判定しない
      const c = rgba(cs.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
    let bg = [255, 255, 255, 1]; for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg); return bg; };
  const low = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set(); let n;
  while ((n = tw.nextNode())) {
    const el = n.parentElement; if (!el || seen.has(el) || !n.nodeValue.trim()) continue; seen.add(el);
    if (el.closest('select,option,script,style,noscript,[aria-hidden="true"]')) continue;
    if (!vis(el)) continue;
    const cs = getComputedStyle(el); const bg = bgOf(el); if (!bg) continue;
    let fg = rgba(cs.color); if (!fg) continue; fg = over(fg, bg);
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
    const need = (px >= 24 || (bold && px >= 18.66)) ? 3 : 4.5;
    if (ratio < need - 0.05) low.push(n.nodeValue.trim().slice(0, 16) + ' ' + ratio.toFixed(2) + ' ' + cs.color + ' on rgb(' + bg.slice(0, 3).map(Math.round).join(',') + ')');
  }
  const small = [];
  const SEL = 'button, input[type=button], input[type=submit], input[type=text], select, a.ui-btn, .kd-pager a, .kd-rail-mods a, .kd-steps a, [role=radio], a.kd-hw-link, a.kd-rail-pill, a.kd-rail-gacha, a.kd-pill-menu';
  document.querySelectorAll(SEL).forEach(el => {
    if (!vis(el) || el.closest('[aria-hidden="true"]')) return;
    const r = el.getBoundingClientRect();
    if (r.height < 39.5) small.push((el.className || el.tagName).toString().slice(0, 30) + ' "' + (el.value || el.textContent || '').trim().slice(0, 10) + '" ' + Math.round(r.width) + 'x' + Math.round(r.height));
  });
  const chk = document.querySelector('[onclick^="doRight("]');
  let first = null;
  if (chk && vis(chk)) { const r = chk.getBoundingClientRect(); first = r.bottom <= window.innerHeight; }
  return { low: low.slice(0, 6), lowN: low.length, small: small.slice(0, 6), smallN: small.length, first: first };
}'''
# tools/known_missing.txt に載っている欠落ページは 404 でも数えない。
# ui.js が「使い方」「次へ」「補充単語」の先を HEAD で確かめ、無ければボタンを隠す／「準備中」にするため。
KNOWN_404 = set()
try:
    for line in open(os.path.join(ROOT, 'tools', 'known_missing.txt'), encoding='utf-8'):
        parts = line.rstrip('\n').split('\t')
        if len(parts) == 2 and not line.startswith('#') and parts[0] != 'ORPHAN':
            KNOWN_404.add(os.path.normpath(os.path.join(os.path.dirname(parts[0]), parts[1])).replace(os.sep, '/'))
except OSError:
    pass


def is_known_404(url):
    return url.replace(BASE, '').split('?')[0] in KNOWN_404


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=a.chrome, args=['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage'])
    ctx = br.new_context(viewport={'width': 375, 'height': 812}, device_scale_factor=1, is_mobile=True, has_touch=True)
    ctx.add_init_script(STUB)
    if a.theme:
        ctx.add_init_script("try{localStorage.setItem('theme','%s')}catch(e){}" % a.theme)
    ctx.route(re.compile(r'.*\.(mp3|xlsx)(\?.*)?$'), lambda r: r.fulfill(status=200, body=b'', content_type='audio/mpeg'))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e).split('\n')[0]))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)  # 404 は requests_404 で別集計
    pg.on('response', lambda r: summary['requests_404'].append(r.url.replace(BASE, '')) if r.status == 404 and not r.url.endswith('favicon.ico') and not is_known_404(r.url) else None)
    for i, p in enumerate(pages):
        errs.clear()
        try:
            pg.goto(BASE + p, wait_until='load', timeout=20000)
        except Exception as e:
            errs.append('goto: ' + str(e)[:80])
        summary['pages'] += 1
        if not a.load_only:
            try:
                ax = pg.evaluate(A11Y_JS)
                if ax['lowN']:
                    summary['low_contrast'].append({'page': p, 'n': ax['lowN'], 'ex': ax['low']})
                if ax['smallN']:
                    summary['small_targets'].append({'page': p, 'n': ax['smallN'], 'ex': ax['small']})
                if ax['first'] is not None:
                    summary['exercise_pages'] += 1
                    if ax['first']:
                        summary['check_on_first_screen'] += 1
                    else:
                        summary['check_below_first_screen'].append(p)
            except Exception as e:
                errs.append('a11y: ' + str(e).split('\n')[0][:120])
            s = pg.content()
            try:
                if pg.evaluate("typeof playAllRadioList") == 'function' and pg.query_selector('#audiolocal'):
                    if p.replace(os.sep, '/') in ('kaiwa/2k/homework/kaiwa/2k-h-1.html', 'kaiwa/2k/homework/kaiwa/2k-h-2.html'):
                        issue = pg.evaluate(DIALOGUE_JS)
                        if issue:
                            errs.append('dialogue: ' + issue)
                    summary['reader_pages'] += 1
                    r = pg.evaluate(READER_JS)
                    good = (r['played'] == r['expected'] and len(r['single']) == 1 and r['afterStop'] == 0 and r['after'] == 0
                            and r['view'] in ('ok', 'skip') and r['toggle'] in ('ok', 'skip') and r['listeners'] <= 1 and r['newAudio'] == 0
                            and r.get('wideAll', 0) <= 376 and all(h >= 1 for h in r['hl'][:len(r['expected'])]))
                    if good:
                        summary['reader_ok'] += 1
                    else:
                        summary['reader_bad'].append({'page': p, **r})
                if pg.evaluate("typeof doRight") == 'function' and 'doRight(' in s:
                    q = pg.evaluate(QUIZ_JS)
                    summary['quiz_questions'] += q['n']; summary['quiz_ok'] += q['n'] - len(q['bad'])
                    summary['quiz_bad'] += [p + ': ' + b for b in q['bad']]
                    summary['free_questions'] = summary.get('free_questions', 0) + q['freeN']
                    summary['free_bad'] += [p + ': ' + b for b in q['freeBad']]
                    if q.get('lenient') not in (None, '〇'):
                        summary['quiz_flow_bad'].append({'page': p, 'lenient': q['lenient']})
                    if q.get('perfield') and not q.get('free') and not q['perfield'].startswith('ng'):
                        summary['quiz_flow_bad'].append({'page': p, 'perfield': q['perfield']})
                    if q.get('pinyinMoved') not in (None, '〇') or (q.get('pinyinMoved') and q.get('placeholder') != '例：ba4'):
                        summary['quiz_flow_bad'].append({'page': p, 'pinyin': q.get('pinyinMoved'), 'ph': q.get('placeholder')})
                    if q.get('pinyinOtherSyl') == '〇':
                        summary['quiz_flow_bad'].append({'page': p, 'pinyin_other_syllable_ok': True})
                    if q.get('pinyinOtherSyl') is not None:
                        summary['pinyin_other_syl_checked'] = summary.get('pinyin_other_syl_checked', 0) + 1
                    if q.get('pinyinMoved'):
                        summary['pinyin_checked'] = summary.get('pinyin_checked', 0) + 1
                    if q['flow'] and q.get('free'):
                        summary['free_checked'] = summary.get('free_checked', 0) + 1
                        if not (q['flow'][0].endswith('|is-ng is-model') and q['flow'][1].endswith('|is-ng is-model') and q['selfBtn'] is False and q['modelBtn']):
                            summary['quiz_flow_bad'].append({'page': p, 'free_flow': q['flow'], 'self': q['selfBtn'], 'model': q['modelBtn']})
                        q['flow'] = None
                    if q['flow'] and q.get('live') != 'polite':
                        summary['quiz_flow_bad'].append({'page': p, 'live': q.get('live')})
                    if q['flow'] and not (q['flow'][0].startswith('×') and q['flow'][0].endswith('is-ng is-retry') and not q['flow'][1].startswith('×') and q['flow'][1].endswith('is-ng is-answer') and q['flow'][2] == '未回答です'):
                        summary['quiz_flow_bad'].append({'page': p, 'flow': q['flow']})
                    if q['fileplay']:
                        summary['fileplay'] += 1
                        exp = re.search(r"doFilePlay\('([^']+)'\)", q['fileplay'][0])
                        if not exp or q['fileplay'][1] != [exp.group(1)]:
                            summary['fileplay_bad'].append({'page': p, 'fp': q['fileplay']})
            except Exception as e:
                errs.append('test: ' + str(e).split('\n')[0][:120])
        w = pg.evaluate("Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0)")
        if w > 375:
            summary['mobile_overflow'].append('%s (%dpx)' % (p, w))
        if errs:
            summary['js_errors'] += len(errs)
            summary['pages_with_errors'].append({'page': p, 'errors': sorted(set(errs))[:3]})
        if (i + 1) % 200 == 0:
            print('...%d/%d' % (i + 1, len(pages)), flush=True)
    br.close()
srv.shutdown()
summary['requests_404'] = sorted(set(summary['requests_404']))
short = {k: (len(v) if isinstance(v, list) else v) for k, v in summary.items()}
print(json.dumps(short, ensure_ascii=False))
if a.out:
    json.dump(summary, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for k in ('pages_with_errors', 'reader_bad', 'quiz_bad', 'quiz_flow_bad', 'free_bad', 'fileplay_bad', 'mobile_overflow', 'requests_404', 'low_contrast', 'small_targets'):
    for x in summary[k][:8]:
        print(k.upper(), json.dumps(x, ensure_ascii=False)[:300])
if summary['exercise_pages']:
    print('参考: 練習問題 %d ページ中 %d ページで、最初の「確認」が開いた直後の画面に入っています' % (summary['exercise_pages'], summary['check_on_first_screen']))
bad = summary['js_errors'] + sum(len(summary[k]) for k in ('reader_bad', 'quiz_bad', 'quiz_flow_bad', 'free_bad', 'fileplay_bad', 'mobile_overflow', 'requests_404', 'low_contrast', 'small_targets'))
if not a.load_only and summary['quiz_questions'] == 0:
    bad += 1; print('NG: 練習問題を 1 問もテストできませんでした')
print('OK: 問題なし' if not bad else 'NG: 問題 %d 件' % bad)
sys.exit(1 if bad else 0)
