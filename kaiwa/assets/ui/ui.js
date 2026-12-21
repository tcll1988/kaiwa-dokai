/* ==========================================================================
   ui.js — HANZI ATELIER / 現代語学書スタジオ UI エンジン (v2026-11-28b)
   再生（assets/js/player.js）・採点（assets/js/quiz.js）のロジックには一切触れず、
   全1,315ページを「墨色サイドレール＋和紙ステージ＋ハードカバー装丁」のスタジオUIへ昇華する。
   編集後は `python3 tools/sync_assets.py` で dokai 側へ同期。
   ========================================================================== */
(function () {
  'use strict';

  var d = document, b = d.body;
  if (!b) return;
  var path = location.pathname || '';
  var file = decodeURIComponent(path.split('/').pop() || 'index.html');
  var UL = window.UI_LESSONS || null;
  var SITE = (UL && UL.site) || (/\/dokai(\/|$)/.test(path) ? 'dokai' : /\/kaiwa(\/|$)/.test(path) ? 'kaiwa' : '');
  var TITLES = (UL && UL.titles) || {};
  var SETS = (UL && UL.sets) || {};

  d.documentElement.lang = d.documentElement.lang || 'ja';
  d.documentElement.setAttribute('data-site', SITE || 'portal');

  /* ---- 夜間モード：中国語学習ポータルと同じ localStorage "theme"（同じサイト内なので切り替えが共有される）。
     各ページの <head> 先頭の 1 行（tools/head_meta.py）が描画前に data-theme を付ける。ここは付いていない時の保険 ---- */
  function curTheme() { return d.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function paintTheme(th) {
    d.documentElement.setAttribute('data-theme', th);
    var tc = d.querySelector('meta[name="theme-color"]');
    if (!tc && d.head) { tc = d.createElement('meta'); tc.setAttribute('name', 'theme-color'); d.head.appendChild(tc); }
    if (tc) tc.setAttribute('content', th === 'dark' ? '#111318' : '#f7f3ec');
  }
  (function () {
    var t = d.documentElement.getAttribute('data-theme');
    if (t !== 'dark' && t !== 'light') {
      try { t = localStorage.getItem('theme'); } catch (e) { t = null; }
      if (t !== 'dark' && t !== 'light') t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    paintTheme(t);
  })();
  function setTheme(th) {
    paintTheme(th);
    try { localStorage.setItem('theme', th); } catch (e) { }
    try { d.dispatchEvent(new CustomEvent('kd:theme', { detail: th })); } catch (e) { }
  }
  /* 線のアイコン（handbook/common.js と同じ太さ）。絵文字は端末ごとに形と色が変わるので使わない */
  var LINE_ICONS = {
    moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
    menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
    cards: 'M8 8h12v12H8zM16 8V4H4v12h4', list: 'M4 6h16M4 12h16M4 18h16',
    sound: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
    gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
    note: 'M6 4h12v17H6zM10 2.5v3M14 2.5v3M9.5 11h5M9.5 15h3.5'
  };
  function ico(name) {
    return '<svg class="kd-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + LINE_ICONS[name] + '"/></svg>';
  }
  /* 「夜」「昼」の切り替えボタン */
  function themeButton(extraCls) {
    var bt = d.createElement('button');
    bt.type = 'button';
    bt.className = 'kd-theme-btn' + (extraCls ? ' ' + extraCls : '');
    var sync = function () {
      var dark = curTheme() === 'dark';
      bt.innerHTML = ico(dark ? 'sun' : 'moon') + '<span class="kd-theme-lbl">' + (dark ? '昼' : '夜') + '</span>';
      bt.setAttribute('aria-label', dark ? '明るい表示にする' : '夜間モードにする');
      bt.title = dark ? '明るい表示にする' : '夜間モードにする';
    };
    bt.addEventListener('click', function () { setTheme(curTheme() === 'dark' ? 'light' : 'dark'); });
    d.addEventListener('kd:theme', sync);
    sync();
    return bt;
  }
  var GO_SVG = '<svg width="16" height="10" viewBox="0 0 16 10" fill="none" aria-hidden="true"><path d="M1 5h13M10 1l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function $all(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function txt(el) { return (el ? (el.textContent || '') : '').replace(/[\s\u3000\u00a0]+/g, ''); }
  /* 隠した選択欄の場所に「（ B ）」を出す（文の中の下線の代わり。1 つの選択欄に 1 回だけ） */
  function makeBlank(sel) {
    if (sel.previousSibling && sel.previousSibling.className === 'kd-blank') return;
    var blank = d.createElement('span');
    blank.className = 'kd-blank';
    blank.setAttribute('aria-hidden', 'true');
    var syncBlank = function () {
      var v = (sel.value || '').trim();
      var on = /^[A-F]$/.test(v);
      blank.textContent = on ? v : '\u3000';
      blank.classList.toggle('is-set', on);
    };
    sel.addEventListener('change', syncBlank);
    syncBlank();
    sel.parentNode.insertBefore(blank, sel);
  }
  /* 行 tr の中身が el だけ（空白・コメント以外なし）か */
  function onlyHolds(tr, el) {
    var c = tr.cloneNode(true);
    var marks = el.id ? c.querySelectorAll('[id="' + el.id.replace(/"/g, '') + '"]') : c.querySelectorAll(el.tagName);
    Array.prototype.forEach.call(marks, function (m) { m.parentNode.removeChild(m); });
    return !c.querySelector('input,select,textarea,img,button,a,audio,video') && !txt(c);
  }
  /* 漢字（全角記号）の間の余計な空白・改行・全角スペースを表示上だけ詰める（HTML は変えない）
     行頭の字下げ（「　　你好」）は前に漢字がないので残る */
  function mergeCjkSpaces(root) {
    if (!root) return;
    var CJK = '[\\u3001-\\u303f\\u3400-\\u9fff\\uff00-\\uffef\\u201c\\u201d\\u2018\\u2019]';
    var SP = '[ \\t\\r\\n\\u00a0\\u3000]+';
    var re = new RegExp('(' + CJK + ')' + SP + '(?=' + CJK + ')', 'g');
    var endCjk = new RegExp(CJK + '$'), headSp = new RegExp('^' + SP + '(?=' + CJK + ')');
    var tw = d.createTreeWalker(root, 4, null, false), n, list = [];
    while ((n = tw.nextNode())) list.push(n);
    list.forEach(function (t) {
      var v = t.nodeValue || '';
      var nv = v.replace(re, '$1');
      if (nv !== v) t.nodeValue = nv;
    });
    /* テキストノードの境目（「…跳舞」＋「 一直到…」）にまたがる空白 */
    for (var i = 1; i < list.length; i++) {
      var a = list[i - 1], bb = list[i];
      if (a.parentNode === bb.parentNode && endCjk.test(a.nodeValue || '') && headSp.test(bb.nodeValue || '')) {
        bb.nodeValue = bb.nodeValue.replace(headSp, '');
      }
    }
  }
  function trimTxt(el) { return (el ? (el.textContent || '') : '').replace(/[\s\u3000\u00a0]+/g, ' ').trim(); }
  function add(el, c) { if (el) el.classList.add(c); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* リンク先が実在するか（GitHub Pages 上で HEAD）。404 のときだけ「ない」とみなす。
     file:// で開いた・通信できない等で確かめられないときは「ある」扱い（ボタンを消さない） */
  function ifExists(href, yes, no) {
    var done = false;
    var ok = function () { if (!done) { done = true; if (yes) yes(); } };
    var ng = function () { if (!done) { done = true; if (no) no(); } };
    if (!window.fetch || location.protocol === 'file:') { ok(); return; }
    try {
      fetch(href, { method: 'HEAD', cache: 'no-store' })
        .then(function (r) { if (r.status === 404) ng(); else ok(); })
        .catch(ok);
    } catch (e) { ok(); }
  }

  function hideBroken(img) {
    img.addEventListener('error', function () { img.style.display = 'none'; });
    if (img.complete && !img.naturalWidth && img.getAttribute('src')) img.style.display = 'none';
  }

  /* ---- ページ種別と課番号の判定 ---- */
  var type = 'other';
  if (!SITE && d.querySelector('main a[href*="kaiwa/k1.html"]')) type = 'portal';
  else if (/^(k1|d1)\.html$/.test(file)) type = 'index';
  else if (/^\d+k\.html$/.test(file)) type = 'hub';
  else if (d.getElementById('language_1')) type = /-t\d*-\d+\.html$|-t\.html$/.test(file) ? 'vocab' : 'reader';
  else if (/-p\.html$/.test(file)) type = 'grammar-list';
  else if (/-\dp\.html$/.test(file)) type = 'grammar';
  else if (/-l\.html$/.test(file)) type = 'hwmenu';
  else if (/-l-o\.html$/.test(file)) type = 'done';
  else if ($all('input[value="確認"]').length) type = 'exercise';

  var isPoem = (type === 'reader' && /^\d+k-l-\d+\.html$/.test(file));
  add(b, 'ui-' + type);
  if (type === 'vocab') add(b, 'ui-reader');
  if (isPoem) add(b, 'ui-poem');

  var lm = path.match(/\/(\d+)k\//) || file.match(/^(\d+)k/);
  var lessonNum = lm ? parseInt(lm[1], 10) : 0;
  var lessonFullTitle = (lessonNum && TITLES[lessonNum]) ? TITLES[lessonNum] : (lessonNum ? '第' + lessonNum + '課' : '');
  var lessonZhTitle = lessonFullTitle.replace(/^第\s*\S+?課\s*/, '');

  /* ---- 進捗集計（localStorage） ---- */
  function progress() {
    try { return JSON.parse(localStorage.getItem('kd-progress')) || {}; } catch (e) { return {}; }
  }
  function setDone(dir, key) {
    var all = progress(), n = 0, pre = dir + key + '-';
    for (var k in all) {
      if (k.indexOf(pre) === 0 && /^\d+\.html$/.test(k.slice(pre.length))) n += all[k].length;
    }
    return n;
  }
  function dirOf(href) {
    var u = new URL(href, location.href);
    return decodeURIComponent(u.pathname).replace(/[^\/]*$/, '');
  }

  /* 問題数（tools/gen_sets.py が書き換える。手で直さない） */
  var SITE_Q = /*KD-TOTALS*/{"kaiwa":{"all":462,"1":35,"2":35,"3":35,"4":35,"5":35,"6":35,"7":35,"8":31,"9":31,"10":31,"11":31,"12":31,"13":31,"14":31},"dokai":{"all":392,"1":28,"2":28,"3":28,"4":28,"5":28,"6":28,"7":28,"8":28,"9":28,"10":28,"11":28,"12":28,"13":28,"14":28}}/*KD-TOTALS-END*/;
  function calcSiteProgress(targetSite, targetLesson) {
    var all = progress(), done = 0;
    var re = /\/(kaiwa|dokai)\/(\d+)k\/homework\/(?:kaiwa|dokai)\/(\d+k-l\d*)-\d+\.html$/;
    for (var k in all) {
      var m = k.match(re);
      if (!m || m[1] !== targetSite) continue;
      if (targetLesson && parseInt(m[2], 10) !== targetLesson) continue;
      done += (all[k] ? all[k].length : 0);
    }
    var tot = 0;
    if (targetSite === SITE && UL && UL.sets) {
      for (var sk in SETS) {
        if (!targetLesson || sk.indexOf(targetLesson + 'k-') === 0) tot += SETS[sk][1];
      }
    } else if (SITE_Q[targetSite]) {
      tot = SITE_Q[targetSite][targetLesson ? String(targetLesson) : 'all'] || 0;
    }
    return { done: tot ? Math.min(done, tot) : done, total: tot };
  }

  /* ---- 課内モジュールのページ番号（lessons.js の "pages"。tools/gen_sets.py が生成） ----
     MODPG = { kind: 'h'|'t1'|'t2'|'p', cur: 2, list: [1,2,3,4] } … 本文・単語・文法のページ送り用 */
  var PAGES = (UL && UL.pages && lessonNum && UL.pages[String(lessonNum)]) || {};
  var MODPG = null;
  (function () {
    var mm = file.match(/^\d+k-(h|t1|t2)-(\d+)\.html$/);
    var mp = file.match(/^\d+k-(\d+)p\.html$/);
    if (mm && PAGES[mm[1]]) MODPG = { kind: mm[1], cur: parseInt(mm[2], 10), list: PAGES[mm[1]] };
    else if (mp && PAGES.p) MODPG = { kind: 'p', cur: parseInt(mp[1], 10), list: PAGES.p };
  })();

  /* このページの短い名前（タブのタイトル・「前回の続き」に使う） */
  var pageLabel = '';
  (function () {
    var ex = file.match(/^\d+k-l(\d*)-(\d+)\.html$/);
    if (type === 'reader' && isPoem) pageLabel = '朗読練習';
    else if (type === 'reader') pageLabel = '本文' + (MODPG && MODPG.list.length > 1 ? ' ' + MODPG.cur : '');
    else if (type === 'vocab') pageLabel = (MODPG && MODPG.kind === 't2' ? '補充単語' : '単語') + (MODPG && MODPG.list.length > 1 ? ' ' + MODPG.cur : '');
    else if (type === 'grammar-list') pageLabel = '文法一覧';
    else if (type === 'grammar') pageLabel = '文法' + (MODPG ? ' ' + MODPG.cur : '');
    else if (type === 'hwmenu') pageLabel = '宿題（問題一覧）';
    else if (type === 'done') pageLabel = '提出';
    else if (type === 'exercise' && ex) pageLabel = '問題' + ex[1] + '-' + ex[2];
  })();

  /* ブラウザのタブ・履歴・ブックマークで、どの課のどのページか分かる名前にする */
  (function () {
    var courseShort = SITE === 'dokai' ? '読解' : SITE === 'kaiwa' ? '会話' : '';
    if (!courseShort) return;
    var parts = [];
    if (type === 'hub') parts = [lessonFullTitle || d.title, courseShort];
    else if (type === 'index') parts = [SITE === 'dokai' ? '初級中国語読解' : '初級中国語会話'];
    else if (lessonNum) parts = [pageLabel || d.title, '第' + lessonNum + '課 ' + courseShort];
    if (parts.length) d.title = parts.filter(Boolean).join('｜') + '｜中国語宿題';
  })();

  if (SITE && lessonNum >= 1 && lessonNum <= 14) {
    try {
      var hm = decodeURIComponent(path).match(/\/((?:kaiwa|dokai)\/.+\.html)$/);
      localStorage.setItem('kd-last', JSON.stringify({
        site: SITE,
        lesson: lessonNum,
        zh: lessonZhTitle,
        href: hm ? hm[1] : '',
        label: type === 'hub' ? '' : pageLabel
      }));
    } catch (e) { }
  }

  /* 学習手帳。既存の教材・採点をそのまま使い、共通の表示層を両コースで共有する。 */
  (function loadHandbook(src) {
    if (!src) return;
    var base = new URL('../../../handbook/', src).href;
    var ver = new URL(src).search;   /* 更新したとき古いファイルが残らないよう、ui.js の ?v= をそのまま付ける */
    var modules = ['common'];
    if (type === 'reader' && !isPoem) modules.push('reader');
    if (['hwmenu', 'exercise', 'done'].indexOf(type) >= 0) modules.push('homework');
    modules.forEach(function (name) {
      var link = d.createElement('link');
      link.rel = 'stylesheet';
      link.href = base + name + '.css' + ver;
      d.head.appendChild(link);
    });
    function attach() {
      window.KDHandbook = { site: SITE, type: type, lesson: lessonNum, title: lessonZhTitle,
        pages: PAGES, label: pageLabel, progress: calcSiteProgress, gacha: gachaSummary };
      modules.forEach(function (name, index) {
        var script = d.createElement('script');
        script.async = false;
        script.src = base + name + '.js' + ver;
        if (index === modules.length - 1) script.onload = function () {
          d.documentElement.classList.add('hb-ready');
        };
        d.body.appendChild(script);
      });
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', attach, { once: true });
    else setTimeout(attach, 0);
  })(d.currentScript && d.currentScript.src);

  /* ---- 単語ガチャ統計 & 復習ノート集計 ---- */
  var GACHA_TOTAL_WORDS = 832;
  function gachaSummary() {
    var coins = 9, ownedCount = 0, credited = {};
    try {
      var raw = JSON.parse(localStorage.getItem('kd-gacha-v1') || 'null');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        if (typeof raw.coins === 'number' && isFinite(raw.coins) && raw.coins >= 0) coins = Math.floor(raw.coins);
        if (raw.owned && typeof raw.owned === 'object') {
          Object.keys(raw.owned).forEach(function (k) { if (raw.owned[k] > 0) ownedCount += 1; });
        }
        if (raw.hwCredited && typeof raw.hwCredited === 'object') credited = raw.hwCredited;
      }
      var allP = progress();
      Object.keys(allP).forEach(function (pk) {
        var arr = allP[pk];
        if (!Array.isArray(arr)) return;
        arr.forEach(function (qid) {
          if (!credited[pk + '#' + qid]) coins += 1;
        });
      });
    } catch (e) { }
    return { coins: coins, owned: ownedCount, total: GACHA_TOTAL_WORDS };
  }

  function collectMistakes(prefixToRoot) {
    var items = [];
    try {
      var raw = JSON.parse(localStorage.getItem('kd-mistakes') || '{}') || {};
      var re = /\/(kaiwa|dokai)\/(\d+)k\/homework\/(?:kaiwa|dokai)\/([^\/]+\.html)$/;
      Object.keys(raw).forEach(function (pageKey) {
        var m = pageKey.match(re);
        if (!m) return;
        var qmap = raw[pageKey] || {};
        var qids = Object.keys(qmap);
        if (!qids.length) return;
        var sName = m[1], lNum = parseInt(m[2], 10), fName = m[3];
        var relHref = (prefixToRoot || '') + sName + '/' + lNum + 'k/homework/' + sName + '/' + fName;
        var first = qmap[qids[0]] || {};
        var fm = fName.match(/^\d+k-l(\d*)-(\d+)\.html$/);
        var qTitle = (sName === 'dokai' ? '読解' : '会話') + ' 第' + lNum + '課' +
          (fm ? ' 問題' + (fm[1] || '') + '-' + fm[2] : '');
        items.push({
          pageKey: pageKey,
          href: relHref,
          title: qTitle,
          snippet: first.q || '',
          count: qids.length,
          ts: first.t || 0
        });
      });
    } catch (e) { }
    items.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return items;
  }

  /* 復習ノートの件数＝間違えたままの小問の数（ページ数ではない） */
  function missCount(list) {
    var n = 0;
    (list || []).forEach(function (it) { n += it.count || 1; });
    return n;
  }

  function openMistakeDrawer(prefixToRoot) {
    var old = d.getElementById('kdMistakeModal');
    if (old) old.remove();
    var list = collectMistakes(prefixToRoot);
    var overlay = d.createElement('div');
    overlay.id = 'kdMistakeModal';
    overlay.className = 'kd-modal-backdrop';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '復習ノート');

    var box = d.createElement('div');
    box.className = 'kd-modal-sheet';
    box.innerHTML =
      '<div class="kd-modal-head">' +
        '<div><span class="kd-kicker">復習ノート</span><h3>間違えた問題（' + missCount(list) + ' 問）</h3></div>' +
        '<button type="button" class="kd-modal-close" aria-label="閉じる">✕</button>' +
      '</div>' +
      '<p class="kd-modal-note">もう一度挑戦して、ヒントを見ずに1回で「〇」になると自動的にノートから消えます。</p>' +
      '<div class="kd-mistake-list"></div>';

    var ul = box.querySelector('.kd-mistake-list');
    if (!list.length) {
      ul.innerHTML = '<div class="kd-mistake-empty">現在、間違えたままの問題はありません！</div>';
    } else {
      list.forEach(function (it) {
        var a = d.createElement('a');
        a.className = 'kd-mistake-item';
        a.href = it.href;
        a.innerHTML =
          '<span class="kd-mistake-main"><b></b><small></small></span>' +
          '<span class="kd-mistake-cta">再挑戦 →</span>';
        a.querySelector('b').textContent = it.title + (it.count > 1 ? '（' + it.count + ' 問）' : '');
        a.querySelector('small').textContent = it.snippet || 'タップして問題を開く';
        ul.appendChild(a);
      });
    }

    overlay.appendChild(box);
    b.appendChild(overlay);
    var opener = d.activeElement;
    var closeButton = box.querySelector('.kd-modal-close');
    function close() {
      overlay.remove();
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    }
    closeButton.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    overlay.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key !== 'Tab') return;
      var last = box.querySelector('.kd-mistake-item:last-child') || closeButton;
      if ((e.shiftKey && e.target === closeButton) || (!e.shiftKey && e.target === last)) {
        e.preventDefault();
        (e.shiftKey ? last : closeButton).focus();
      }
    });
    closeButton.focus();
  }

  /* ========================================================================
     0. 入口（index.html）— 中国語学習ポータルと同じ構成：ヘッダー・中央の見出し・カード
     ======================================================================== */
  if (type === 'portal') {
    var mainEl = d.querySelector('main');
    var h1El = mainEl && mainEl.querySelector('h1');
    var kLink = mainEl && mainEl.querySelector('a[href*="kaiwa/k1.html"]');
    var dLink = mainEl && mainEl.querySelector('a[href*="dokai/d1.html"]');
    if (mainEl && h1El && kLink && dLink) {
      var kSt = calcSiteProgress('kaiwa', 0);
      var dSt = calcSiteProgress('dokai', 0);
      var totalDone = kSt.done + dSt.done;
      var totalAll = kSt.total + dSt.total;
      var totalPct = totalAll ? Math.round(100 * totalDone / totalAll) : 0;


      /* ヘッダー：朱の印・名前・夜間モード */
      var pHead = d.createElement('header');
      pHead.className = 'kd-p-head';
      pHead.innerHTML =
        '<div class="kd-p-brand"><span class="kd-hanko" aria-hidden="true">語</span>' +
        '<div><b>初級中国語</b><span>愛知淑徳大学</span></div></div>';
      var pTools = d.createElement('div');
      pTools.className = 'kd-p-tools';
      pTools.appendChild(themeButton());
      pHead.appendChild(pTools);

      /* 中央の見出し */
      var pHero = d.createElement('section');
      pHero.className = 'kd-p-hero';
      pHero.innerHTML = '<p class="kd-p-greet">会話・読解　第1課〜第14課</p>';
      if (trimTxt(h1El) === '中国語 宿題サイト') h1El.innerHTML = '中国語 <em>宿題</em>サイト';
      pHero.appendChild(h1El);
      var pLead = d.createElement('p');
      pLead.className = 'kd-p-lead';
      pLead.textContent = 'まずはコースと課を選んでください。';
      pHero.appendChild(pLead);
      var pMeter = d.createElement('div');
      pMeter.className = 'kd-p-meter';
      pMeter.innerHTML = totalDone
        ? '<span class="kd-bar"><i style="width:' + totalPct + '%"></i></span><span>総合達成度 <b>' + totalDone + '</b> / ' + totalAll + ' 問（' + totalPct + '%）</span>'
        : '<span>練習問題 全 ' + totalAll + ' 問</span>';
      pHero.appendChild(pMeter);
      var pRule = d.createElement('div');
      pRule.className = 'kd-p-rule';
      pHero.appendChild(pRule);

      /* カード：会話・読解 */
      var pGrid = d.createElement('div');
      pGrid.className = 'kd-p-grid';
      [
        { el: kLink, key: 'kaiwa', st: kSt, tag: '会話', glyph: '话', zh: '初级汉语会话' },
        { el: dLink, key: 'dokai', st: dSt, tag: '読解', glyph: '读', zh: '初级汉语阅读' }
      ].forEach(function (cfg) {
        var a = cfg.el;
        var sp = a.querySelector('span');
        if (sp) sp.remove();
        var mainTitle = trimTxt(a);
        var pct = cfg.st.total ? Math.round(100 * cfg.st.done / cfg.st.total) : 0;
        a.textContent = '';
        a.className = 'kd-pcard kd-vol kd-vol--' + cfg.key;
        a.innerHTML =
          '<span class="kd-pcard-glyph" aria-hidden="true">' + cfg.glyph + '</span>' +
          '<span class="kd-pcard-stamp">全14課</span>' +
          '<span class="kd-pcard-tag">' + cfg.tag + '</span>' +
          '<span class="kd-pcard-title"></span>' +
          '<span class="kd-pcard-cn" lang="zh-CN">' + cfg.zh + '</span>' +
          '<span class="kd-pcard-desc">第1課〜第14課 ・ 本文・単語・文法と練習問題 ' + cfg.st.total + ' 問</span>' +
          (cfg.st.done
            ? '<span class="kd-pcard-meter"><span class="kd-bar"><i style="width:' + pct + '%"></i></span><span>進捗 ' + cfg.st.done + ' / ' + cfg.st.total + ' 問（' + pct + '%）</span></span>'
            : '') +
          '<span class="kd-pcard-go">開く ' + GO_SVG + '</span>';
        a.querySelector('.kd-pcard-title').textContent = mainTitle;
        pGrid.appendChild(a);
      });

      /* 前回の続き */
      try {
        var last = JSON.parse(localStorage.getItem('kd-last') || 'null');
        if (last && (last.site === 'kaiwa' || last.site === 'dokai') && last.lesson >= 1 && last.lesson <= 14) {
          var resumeEl = d.createElement('a');
          resumeEl.className = 'kd-pcard kd-pcard--wide kd-resume';
          /* 最後に開いたページそのものへ（古い記録・不正な値は課トップへ） */
          var okHref = typeof last.href === 'string' &&
            /^(kaiwa|dokai)\/\d+k\/(\d+k\.html|homework\/(kaiwa|dokai)\/[\w\-]+\.html)$/.test(last.href) &&
            last.href.indexOf(last.site + '/') === 0;
          resumeEl.href = okHref ? last.href : last.site + '/' + last.lesson + 'k/' + last.lesson + 'k.html';
          var sLabel = last.site === 'dokai' ? '初級中国語読解' : '初級中国語会話';
          resumeEl.innerHTML =
            '<span class="kd-pcard-glyph" aria-hidden="true">续</span>' +
            '<span class="kd-pcard-tag">前回の続き</span>' +
            '<span class="kd-pcard-title kd-resume-title"></span>' +
            '<span class="kd-pcard-go">再開 ' + GO_SVG + '</span>';
          resumeEl.querySelector('.kd-resume-title').textContent =
            sLabel + '　第' + last.lesson + '課' + (last.zh ? '「' + last.zh + '」' : '') +
            (okHref && last.label ? '　' + last.label + ' から' : '');
          pGrid.appendChild(resumeEl);
        }
      } catch (e) { }

      /* 単語ガチャ */
      var gs = gachaSummary();
      var gachaCard = d.createElement('a');
      gachaCard.className = 'kd-pcard kd-pcard--wide kd-gacha-ticket';
      gachaCard.href = 'hanzi-gacha/index.html';
      gachaCard.innerHTML =
        '<span class="kd-pcard-glyph" aria-hidden="true">扭</span>' +
        '<span class="kd-pcard-tag">授業のあとの復習</span>' +
        '<span class="kd-pcard-title">単語ガチャで復習する</span>' +
        '<span class="kd-pcard-cn" lang="zh-CN">汉字扭蛋 · 词汇图鉴</span>' +
        '<span class="kd-pcard-desc"><span class="kd-nw"><b>' + gs.coins + '</b> コイン</span> ・ <span class="kd-nw">図鑑 <b>' + gs.owned + '</b> / ' + gs.total + ' 語</span></span>' +
        '<span class="kd-pcard-go">回す ' + GO_SVG + '</span>';
      pGrid.appendChild(gachaCard);

      var portalMistakes = collectMistakes('');
      if (portalMistakes.length) {
        var mBtn = d.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'kd-mistake-trigger';
        mBtn.innerHTML = '<span>復習ノート（間違えた問題 ' + missCount(portalMistakes) + ' 問）</span><span>一覧を開く →</span>';
        mBtn.addEventListener('click', function () { openMistakeDrawer(''); });
        pGrid.appendChild(mBtn);
      }

      /* 使い方（3 ステップ）と保存場所の説明 */
      var howto = d.createElement('section');
      howto.className = 'kd-howto';
      howto.setAttribute('aria-label', '使い方');
      howto.innerHTML =
        '<div class="kd-howto-lbl">使い方　怎么用</div>' +
        '<ol>' +
          '<li><b>コースと課を選ぶ</b><span>会話・読解、それぞれ第1課〜第14課</span></li>' +
          '<li><b>本文・単語・文法で予習・復習</b><span>行や単語をタップすると音声が流れます</span></li>' +
          '<li><b>宿題（練習問題）を解いて提出</b><span>答えを確かめたら、パソコンで提出用 Excel に入力して提出</span></li>' +
        '</ol>' +
        '<p class="kd-howto-note">※ 正解の記録・コインは、この端末のブラウザーにだけ保存されます。別の端末やシークレットモードでは引き継がれません。</p>';

      mainEl.textContent = '';
      mainEl.appendChild(pHead);
      mainEl.appendChild(pHero);
      mainEl.appendChild(pGrid);
      mainEl.appendChild(howto);
      var pFoot = d.querySelector('.kd-portal-foot');
      if (pFoot) mainEl.appendChild(pFoot);
    }
    return;
  }

  /* ---- 中身のない <p>（<br> だけ）を詰める：問題・文法ページの指示文の下や最後の大きな空白の原因 ---- */
  $all('p').forEach(function (p0) {
    if (p0.querySelector('img,input,select,textarea,audio,video,iframe,object,embed,button,a,label,lable')) return;
    if (!txt(p0)) add(p0, 'kd-empty-p');
  });

  /* ---- 中国語・ピンインの lang 指定とキーボード対応 ---- */
  $all('lable[id$="_ch"], lable[id$="_py"]').forEach(function (el) {
    el.setAttribute('lang', /_py$/.test(el.id) ? 'zh-Latn' : 'zh-CN');
  });
  $all('table[border="1"] td').forEach(function (td) {
    if (/[\u4e00-\u9fff]/.test(td.textContent) && !/[\u3040-\u30ff]/.test(td.textContent)) {
      td.setAttribute('lang', 'zh-CN');
    }
  });
  $all('lable[onclick]').forEach(function (el) {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    });
  });

  /* ========================================================================
     1. 本文・単語のダークコンソール化（1タップ表示切替ピル）＆整列
     ======================================================================== */
  if (type === 'reader' || type === 'vocab') {
    var titleTbl = d.getElementById('title');
    var langSel = d.getElementById('language_1');

    /* ダークコンソール内に 1タップ表示切替セグメントを構築（#language_1 は DOM 保持） */
    if (titleTbl && langSel) {
      add(langSel, 'kd-sr-select');
      $all('td', titleTbl).forEach(function (td) {
        if (td.querySelector('lable') && !td.querySelector('select,input,a')) add(td, 'kd-hide-label');
        var aBack = td.querySelector('a');
        if (aBack && txt(aBack) === '戻る') add(td, 'kd-hide-label');
        /* 「終了」は「全文朗読」が再生中「停止」になるので重複。DOM は残して非表示（myrefresh はそのまま使える） */
        if (td.querySelector('input[value="終了"]') && !td.querySelector('select,a')) add(td, 'kd-hide-label');
      });

      var seg = d.createElement('div');
      seg.className = 'kd-seg';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', '表示選択');
      var segBtns = [];
      var activeMode = (langSel.value || 'chinese').trim() || 'chinese';
      [
        ['chinese', '中国語'],
        ['pinyin', '+ピンイン'],
        ['japanese', '+日本語'],
        ['everything', '全部']
      ].forEach(function (m) {
        var btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'kd-seg-btn';
        btn.setAttribute('data-mode', m[0]);
        btn.textContent = m[1];
        btn.addEventListener('click', function () {
          activeMode = m[0];
          langSel.value = m[0];
          if (window.setViewItem) window.setViewItem(m[0]);
          else {
            try { langSel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
          }
          syncSeg(m[0]);
        });
        seg.appendChild(btn);
        segBtns.push(btn);
      });

      function syncSeg(ev) {
        if (typeof ev === 'string' && ev) activeMode = ev;
        else if (ev && typeof ev.detail === 'string' && ev.detail) activeMode = ev.detail;
        else if (langSel.value && langSel.value.trim()) activeMode = langSel.value.trim();
        segBtns.forEach(function (btn) {
          var on = btn.getAttribute('data-mode') === activeMode;
          btn.classList.toggle('is-active', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      langSel.parentNode.insertBefore(seg, langSel);
      langSel.addEventListener('change', function () { syncSeg((langSel.value || '').trim()); });
      d.addEventListener('kd:viewchange', syncSeg);
      if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { syncSeg(); });
      else setTimeout(function () { syncSeg(); }, 0);
      syncSeg();

      /* 再生オプション行（速度 0.75×/1×/1.25×・リピート・シャドーイング・単語カード暗記） */
      if (window.KDPlayer && window.KDPlayer.opts) {
        var subTr = d.createElement('tr');
        subTr.className = 'kd-console-sub';
        var subTd = d.createElement('td');
        subTd.className = 'kd-console-sub-td';
        subTd.innerHTML =
          '<button type="button" class="kd-popt" data-popt="rate" title="再生速度を切替">1×</button>' +
          '<button type="button" class="kd-popt" data-popt="loop" aria-pressed="false" title="1文または全文を繰り返し再生">リピート</button>' +
          '<button type="button" class="kd-popt" data-popt="shadow" aria-pressed="false" title="1文ごとに発音練習の間を空ける">シャドー</button>' +
          (type === 'vocab' ? '<button type="button" class="kd-popt kd-popt--deck" id="kdDeckToggle" aria-pressed="false">' + ico('cards') + '暗記カード</button>' : '');
        subTr.appendChild(subTd);
        (titleTbl.querySelector('tbody') || titleTbl).appendChild(subTr);

        var rateBtn = subTd.querySelector('[data-popt="rate"]');
        var loopBtn = subTd.querySelector('[data-popt="loop"]');
        var shadBtn = subTd.querySelector('[data-popt="shadow"]');

        /* スマホでは「速度・リピート・シャドー」を「設定」の中にしまう（全文朗読・暗記カードは外に出したまま） */
        var gear = null;
        var allPlay = titleTbl.querySelector('input[value="全文朗読"]');
        var allTd = allPlay && allPlay.closest('td');
        if (allTd) {
          add(allTd, 'kd-console-main');
          var deckBtn0 = subTd.querySelector('#kdDeckToggle');
          if (deckBtn0) allTd.appendChild(deckBtn0);
          gear = d.createElement('button');
          gear.type = 'button';
          gear.className = 'kd-popt kd-gear';
          gear.setAttribute('aria-expanded', 'false');
          gear.setAttribute('aria-label', '再生の設定（速度・リピート・シャドー）');
          gear.innerHTML = ico('gear') + '設定';
          gear.addEventListener('click', function () {
            var open = titleTbl.classList.toggle('is-opts-open');
            gear.setAttribute('aria-expanded', open ? 'true' : 'false');
          });
          allTd.appendChild(gear);
        }
        var syncPOpts = function () {
          var o = window.KDPlayer.opts();
          if (gear) gear.classList.toggle('is-on', o.rate !== 1 || !!o.loop || !!o.shadow);
          rateBtn.textContent = '速度 ' + o.rate + '×';
          rateBtn.classList.toggle('is-on', o.rate !== 1);
          loopBtn.classList.toggle('is-on', !!o.loop);
          loopBtn.setAttribute('aria-pressed', o.loop ? 'true' : 'false');
          shadBtn.classList.toggle('is-on', !!o.shadow);
          shadBtn.setAttribute('aria-pressed', o.shadow ? 'true' : 'false');
        };
        rateBtn.addEventListener('click', function () {
          var o = window.KDPlayer.opts();
          var idx = (o.rates.indexOf(o.rate) + 1) % o.rates.length;
          window.KDPlayer.setOpts({ rate: o.rates[idx] });
        });
        loopBtn.addEventListener('click', function () {
          window.KDPlayer.setOpts({ loop: !window.KDPlayer.opts().loop });
        });
        shadBtn.addEventListener('click', function () {
          window.KDPlayer.setOpts({ shadow: !window.KDPlayer.opts().shadow });
        });
        d.addEventListener('kd:playeropts', syncPOpts);
        syncPOpts();
      }
    }

    var tables = $all('table').filter(function (x) { return x !== titleTbl && x.querySelector('lable[onclick]'); });
    tables.forEach(function (x) { add(x, 'ui-text'); });
    /* 「你在 干什么」「现在　不行」のような漢字の間の余計な空白を表示上だけ詰める（HTML は変えない） */
    $all('lable[id$="_ch"]').forEach(function (el) { mergeCjkSpaces(el); });

    /* クロスホバー＋行頭・行末の全角スペース除去 */
    $all('.ui-text lable[id]').forEach(function (el) {
      var target = el.querySelector('font') || el;
      if (target.childNodes.length === 1 && target.firstChild.nodeType === 3) {
        target.firstChild.nodeValue = target.firstChild.nodeValue.replace(/^[\s\u3000\u00a0]+|[\s\u3000\u00a0]+$/g, '');
      }
      var pre = el.id.replace(/_(ch|py|jp)$/, '');
      if (!pre || pre === el.id) return;
      el.addEventListener('mouseenter', function () {
        ['_ch', '_py', '_jp'].forEach(function (s) {
          var sib = d.getElementById(pre + s);
          if (sib) sib.classList.add('is-row-hover');
        });
      });
      el.addEventListener('mouseleave', function () {
        ['_ch', '_py', '_jp'].forEach(function (s) {
          var sib = d.getElementById(pre + s);
          if (sib) sib.classList.remove('is-row-hover');
        });
      });
    });

    if (type === 'reader' && tables[0]) {
      $all('td', tables[0]).forEach(function (td) {
        if (!td.children.length && /^[1-9]$/.test(txt(td))) {
          var num = txt(td);
          add(td, 'kd-scene-badge');
          td.innerHTML = '<span>場面 ' + parseInt(num, 10) + '</span>';
        }
      });
      var hintOff = false;
      try { hintOff = localStorage.getItem('kd-hint-reader') === '1'; } catch (e) { }
      if (!hintOff) {
        var hint = d.createElement('div');
        hint.className = 'kd-reader-hint';
        hint.innerHTML = '<span>▶ 各行をタップするとネイティブ音声を再生します</span>' +
          '<button type="button" class="kd-hint-x" aria-label="この説明を今後表示しない">×</button>';
        hint.querySelector('.kd-hint-x').addEventListener('click', function () {
          try { localStorage.setItem('kd-hint-reader', '1'); } catch (e) { }
          hint.remove();
        });
        tables[0].parentNode.insertBefore(hint, tables[0]);
      }
    }

    if (type === 'vocab' && tables[0]) {
      var rowCh = d.getElementById('ch_1') || tables[0].querySelector('tr');
      if (rowCh && !tables[0].querySelector('.kd-vocab-head')) {
        var theadTr = d.createElement('tr');
        theadTr.className = 'kd-vocab-head';
        theadTr.innerHTML =
          '<th data-col="ch">単語</th>' +
          '<th data-col="py">ピンイン</th>' +
          '<th data-col="jp">意味</th>';
        rowCh.parentNode.insertBefore(theadTr, rowCh);

        var syncVocabHead = function () {
          var vis = [];
          ['ch', 'py', 'jp'].forEach(function (col) {
            var td = d.getElementById('td_' + col);
            var th = theadTr.querySelector('th[data-col="' + col + '"]');
            if (td && th) {
              th.style.display = td.style.display;
              if (td.style.display !== 'none') vis.push(th);
            }
          });
          var widths = vis.length === 1 ? ['100%'] : vis.length === 2 ? ['42%', '58%'] : [];
          $all('th', theadTr).forEach(function (th) { th.style.width = ''; });
          vis.forEach(function (th, i) { if (widths[i]) th.style.width = widths[i]; });
        };
        syncVocabHead();
        d.addEventListener('kd:viewchange', syncVocabHead);
        if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', syncVocabHead);
        else setTimeout(syncVocabHead, 0);
      }

      /* 単語フラッシュカード（暗記カード）デッキ */
      var deckToggle = d.getElementById('kdDeckToggle');
      var vocabItems = [];
      $all('lable[id$="_ch"]', tables[0]).forEach(function (chEl) {
        var pre = chEl.id.replace(/_ch$/, '');
        var pyEl = d.getElementById(pre + '_py');
        var jpEl = d.getElementById(pre + '_jp');
        if (trimTxt(chEl)) {
          vocabItems.push({ pre: pre, ch: trimTxt(chEl), py: trimTxt(pyEl), jp: trimTxt(jpEl) });
        }
      });
      if (deckToggle && vocabItems.length) {
        var KNOWN_KEY = 'kd-vocab-known';
        var loadKnown = function () { try { return JSON.parse(localStorage.getItem(KNOWN_KEY) || '{}') || {}; } catch (_) { return {}; } };
        var deck = d.createElement('div');
        deck.className = 'kd-flashdeck';
        deck.hidden = true;
        deck.innerHTML =
          '<div class="kd-fc-meta"><span class="kd-fc-pos"></span><span class="kd-fc-known-cnt"></span></div>' +
          '<button type="button" class="kd-fc-card" aria-label="カードをめくる">' +
            '<span class="kd-fc-front"><b lang="zh-CN"></b><small>タップでピンイン・意味を表示</small></span>' +
            '<span class="kd-fc-back" hidden><b lang="zh-CN"></b><i lang="zh-Latn"></i><em></em></span>' +
          '</button>' +
          '<div class="kd-fc-controls">' +
            '<button type="button" class="kd-fc-btn" data-fc="prev">← 前</button>' +
            '<button type="button" class="kd-fc-btn" data-fc="sound">' + ico('sound') + '音声</button>' +
            '<button type="button" class="kd-fc-btn kd-fc-btn--know" data-fc="know">✓ 覚えた</button>' +
            '<button type="button" class="kd-fc-btn" data-fc="next">次 →</button>' +
          '</div>';
        tables[0].parentNode.insertBefore(deck, tables[0]);

        var fcIdx = 0, fcFlipped = false;
        var fcCard = deck.querySelector('.kd-fc-card');
        var fcFront = deck.querySelector('.kd-fc-front');
        var fcBack = deck.querySelector('.kd-fc-back');
        var fcKnowBtn = deck.querySelector('[data-fc="know"]');

        var renderFC = function () {
          var it = vocabItems[fcIdx];
          var kn = loadKnown();
          var knownTotal = vocabItems.filter(function (v) { return !!kn[SITE + ':' + v.pre]; }).length;
          deck.querySelector('.kd-fc-pos').textContent = (fcIdx + 1) + ' / ' + vocabItems.length + ' 語';
          deck.querySelector('.kd-fc-known-cnt').textContent = '習得 ' + knownTotal + ' / ' + vocabItems.length;
          fcFront.querySelector('b').textContent = it.ch;
          fcBack.querySelector('b').textContent = it.ch;
          fcBack.querySelector('i').textContent = it.py;
          fcBack.querySelector('em').textContent = it.jp;
          fcFront.hidden = fcFlipped;
          fcBack.hidden = !fcFlipped;
          var isK = !!kn[SITE + ':' + it.pre];
          fcKnowBtn.classList.toggle('is-known', isK);
          fcKnowBtn.textContent = isK ? '✓ 習得済み' : '✓ 覚えた';
        };

        fcCard.addEventListener('click', function () {
          fcFlipped = !fcFlipped;
          renderFC();
          if (window.fileStart) window.fileStart(vocabItems[fcIdx].pre + '_ch');
        });
        deck.querySelector('[data-fc="prev"]').addEventListener('click', function () {
          fcIdx = (fcIdx - 1 + vocabItems.length) % vocabItems.length;
          fcFlipped = false;
          renderFC();
        });
        deck.querySelector('[data-fc="next"]').addEventListener('click', function () {
          fcIdx = (fcIdx + 1) % vocabItems.length;
          fcFlipped = false;
          renderFC();
        });
        deck.querySelector('[data-fc="sound"]').addEventListener('click', function () {
          if (window.fileStart) window.fileStart(vocabItems[fcIdx].pre + '_ch');
        });
        fcKnowBtn.addEventListener('click', function () {
          var kn = loadKnown(), k = SITE + ':' + vocabItems[fcIdx].pre;
          if (kn[k]) delete kn[k]; else kn[k] = 1;
          try { localStorage.setItem(KNOWN_KEY, JSON.stringify(kn)); } catch (_) { }
          renderFC();
        });

        deckToggle.addEventListener('click', function () {
          var on = deck.hidden;
          deck.hidden = !on;
          tables[0].style.display = on ? 'none' : '';
          deckToggle.classList.toggle('is-on', on);
          deckToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
          deckToggle.innerHTML = on ? ico('list') + '一覧に戻す' : ico('cards') + '暗記カード';
          b.classList.toggle('kd-deck-on', on);
          if (on) renderFC();
        });
      }
    }
  }

  /* ---- 戻る / 前へ / 次へ をボタン化 ---- */
  var NAV = { '戻る': 'back', '前へ': 'prev', '次へ': 'next', '補充単語': 'more' };
  var rows = [];
  $all('a').forEach(function (a) {
    var k = NAV[txt(a)];
    if (!k || a.closest('#title')) return;
    add(a, 'ui-btn');
    add(a, 'ui-btn--' + k);
    if (type === 'done') return;
    var p = a.closest('td,p,h1,div');
    if (p && rows.indexOf(p) < 0) rows.push(p);
  });
  rows.forEach(function (p) {
    add(p, 'ui-navrow');
    if (type === 'vocab' && p.tagName === 'TD') p.colSpan = 3;
    Array.prototype.slice.call(p.childNodes).forEach(function (n) {
      if (n.nodeType === 3 && !n.nodeValue.replace(/[\s\u3000\u00a0]/g, '')) p.removeChild(n);
    });
  });
  /* \u5358\u8a9e\u30da\u30fc\u30b8\u306e\u300c\u6b21\u3078\u300d\u300c\u88dc\u5145\u5358\u8a9e\u300d\u306e\u5148\u304c\u672a\u4f5c\u6210\uff08\u4f8b\uff1a\u4f1a\u8a71\u7b2c8\u8ab2 8k-t1-3 / 8k-t2-1\uff09\u306a\u3089 404 \u306b\u98db\u3070\u3055\u305a\u300c\u6e96\u5099\u4e2d\u300d\u8868\u793a */
  if (type === 'vocab') {
    $all('a').forEach(function (a) {
      var t = txt(a), href = a.getAttribute('href') || '';
      if ((t !== '\u6b21\u3078' && t !== '\u88dc\u5145\u5358\u8a9e') || !/^[^\/:]+\.html$/.test(href)) return;
      ifExists(href, null, function () {
        var sp = d.createElement('span');
        sp.className = 'ui-btn ui-btn--disabled';
        sp.setAttribute('aria-disabled', 'true');
        sp.textContent = t + '\uff08\u6e96\u5099\u4e2d\uff09';
        a.parentNode.replaceChild(sp, a);
      });
    });
  }

  /* \u30dc\u30bf\u30f3\u306b\u300c\u3069\u3053\u3078\u884c\u304f\u304b\u300d\u3092\u66f8\u304f\uff08\u4ee5\u524d\u306f\u300c\u623b\u308b\u300d\u304c \u8ab2\u30c8\u30c3\u30d7\uff0f\u554f\u984c\u4e00\u89a7\uff0f\u6587\u6cd5\u4e00\u89a7 \u306e 3 \u901a\u308a\u306e\u610f\u5473\u3060\u3063\u305f\uff09 */
  $all('a.ui-btn--back, a.ui-btn--prev, a.ui-btn--next').forEach(function (a) {
    var href = a.getAttribute('href') || '', label = '';
    if (a.classList.contains('ui-btn--back')) {
      if (/(^|\/)\d+k\.html$/.test(href)) label = lessonNum ? '\u7b2c' + lessonNum + '\u8ab2\u30c8\u30c3\u30d7' : '';
      else if (/-l\.html$/.test(href)) label = '\u554f\u984c\u4e00\u89a7';
      else if (/-p\.html$/.test(href)) label = '\u6587\u6cd5\u4e00\u89a7';
      else if (/(^|\/)(k1|d1)\.html$/.test(href)) label = '\u8ab2\u306e\u4e00\u89a7';
    } else {
      var isNext = a.classList.contains('ui-btn--next');
      if (isNext && /-l-o\.html$/.test(href)) label = '\u63d0\u51fa\u3078';
      else if (type === 'exercise') label = isNext ? '\u6b21\u306e\u554f\u984c' : '\u524d\u306e\u554f\u984c';
      else if (type === 'grammar') label = isNext ? '\u6b21\u306e\u6587\u6cd5' : '\u524d\u306e\u6587\u6cd5';
      else if (type === 'reader' || type === 'vocab') label = isNext ? '\u6b21\u306e\u30da\u30fc\u30b8' : '\u524d\u306e\u30da\u30fc\u30b8';
    }
    if (label) {
      a.setAttribute('data-orig-label', txt(a));
      a.textContent = label;
    }
  });

  /* \u672c\u6587\u30fb\u5358\u8a9e\u30fb\u6587\u6cd5\u306e\u30da\u30fc\u30b8\u9001\u308a\uff08\u4f8b\uff1a\u672c\u6587 1 2 3 4 \uff0f \u5358\u8a9e 1 2 3 \uff5c \u88dc\u5145 1 2\uff09 */
  function buildPager() {
    if (!MODPG || !lessonNum) return null;
    var groups = [];
    if (MODPG.kind === 't1' || MODPG.kind === 't2') {
      if (PAGES.t1) groups.push(['\u5358\u8a9e', 't1', PAGES.t1]);
      if (PAGES.t2) groups.push(['\u88dc\u5145\u5358\u8a9e', 't2', PAGES.t2]);
    } else if (MODPG.kind === 'h') groups.push(['\u672c\u6587', 'h', PAGES.h || []]);
    else if (MODPG.kind === 'p') groups.push(['\u6587\u6cd5', 'p', PAGES.p || []]);
    var count = 0;
    groups.forEach(function (g) { count += g[2].length; });
    if (count < 2) return null;
    var nav = d.createElement('nav');
    nav.className = 'kd-pager';
    nav.setAttribute('aria-label', '\u30da\u30fc\u30b8');
    groups.forEach(function (g) {
      var grp = d.createElement('span');
      grp.className = 'kd-pager-grp';
      var lab = d.createElement('span');
      lab.className = 'kd-pager-lbl';
      lab.textContent = g[0];
      grp.appendChild(lab);
      g[2].forEach(function (n) {
        var a = d.createElement('a');
        a.href = g[1] === 'p' ? lessonNum + 'k-' + n + 'p.html' : lessonNum + 'k-' + g[1] + '-' + n + '.html';
        a.textContent = n;
        a.setAttribute('aria-label', g[0] + ' ' + n);
        if (g[1] === MODPG.kind && n === MODPG.cur) {
          a.className = 'is-cur';
          a.setAttribute('aria-current', 'page');
        }
        grp.appendChild(a);
      });
      nav.appendChild(grp);
    });
    return nav;
  }

  /* \u30e2\u30b8\u30e5\u30fc\u30eb\u306e\u6700\u5f8c\u306e\u30da\u30fc\u30b8\u306b\u300c\u6b21\u306f \u3007\u3007\u3078 \u2192\u300d\uff08\u672c\u6587 \u2192 \u5358\u8a9e \u2192 \u6587\u6cd5 \u2192 \u5bbf\u984c \u306e\u9806\uff09 */
  function buildNextStep() {
    if (!MODPG || !lessonNum || !MODPG.list.length) return null;
    if (MODPG.cur !== MODPG.list[MODPG.list.length - 1]) return null;
    var to = null;
    if (MODPG.kind === 'h') to = [lessonNum + 'k-t1-1.html', '\u5358\u8a9e', '\u65b0\u51fa\u5358\u8a9e\u30fb\u30d4\u30f3\u30a4\u30f3\u30fb\u610f\u5473'];
    else if (MODPG.kind === 't1' || MODPG.kind === 't2') to = [lessonNum + 'k-p.html', '\u6587\u6cd5', '\u91cd\u8981\u6587\u6cd5\u306e\u30dd\u30a4\u30f3\u30c8'];
    else if (MODPG.kind === 'p') to = [lessonNum + 'k-l.html', '\u5bbf\u984c', '\u7df4\u7fd2\u554f\u984c\u3092\u89e3\u3044\u3066\u63d0\u51fa'];
    if (!to) return null;
    var a = d.createElement('a');
    a.className = 'kd-next-step';
    a.href = to[0];
    a.innerHTML = '<span class="kd-next-step-k">\u3053\u306e\u8ab2\u306e\u6b21\u306e\u30b9\u30c6\u30c3\u30d7</span><b></b><small></small>';
    a.querySelector('b').textContent = '\u6b21\u306f ' + to[1] + ' \u3078 \u2192';
    a.querySelector('small').textContent = to[2];
    return a;
  }

  if ((type === 'reader' && !isPoem) || type === 'vocab') {
    var pagerEl = buildPager();
    var consoleTbl = d.getElementById('title');
    if (pagerEl && consoleTbl && consoleTbl.parentNode) consoleTbl.parentNode.insertBefore(pagerEl, consoleTbl);
    if (pagerEl && type === 'vocab' && PAGES.t2) {
      /* \u88dc\u5145\u5358\u8a9e\u306f\u30da\u30fc\u30b8\u9001\u308a\u306b\u5165\u3063\u305f\u306e\u3067\u3001\u518d\u751f\u30b3\u30f3\u30bd\u30fc\u30eb\u306e\u300c\u88dc\u5145\u5358\u8a9e\u300d\u30ea\u30f3\u30af\u306f\u96a0\u3059 */
      $all('a', consoleTbl || d).forEach(function (a) {
        if (txt(a) !== '\u88dc\u5145\u5358\u8a9e') return;
        var td = a.closest('td');
        if (td) add(td, 'kd-hide-label');
      });
    }
    var nextStepEl = buildNextStep();
    if (nextStepEl) b.appendChild(nextStepEl);
  }

  /* ========================================================================
     2. 文法一覧（-p.html）・文法詳細（-Mp.html）
     ======================================================================== */
  if (type === 'grammar-list') {
    var gHead = d.createElement('header');
    gHead.className = 'kd-section-head';
    gHead.innerHTML =
      '<span class="ui-hero-wm" aria-hidden="true">文</span>' +
      '<div class="kd-kicker">文法ポイント</div>' +
      '<h2></h2>';
    gHead.querySelector('h2').textContent = lessonFullTitle ? lessonFullTitle + ' のポイント' : '文法ポイント';

    var gTable = d.querySelector('table');
    var legacyH1s = $all('body > h1');
    legacyH1s.forEach(function (h) {
      if (!h.querySelector('a')) add(h, 'ui-legacy-hidden');
    });
    var backRow = legacyH1s.filter(function (h) { return h.querySelector('a'); })[0];
    if (gTable) {
      gTable.parentNode.insertBefore(gHead, gTable);
      if (backRow) gTable.parentNode.insertBefore(backRow, gTable.nextSibling);
    }
  }

  if (type === 'grammar') {
    var sheet = d.createElement('article');
    sheet.className = 'kd-grammar-sheet';
    var pm = file.match(/-(\d+)p\.html$/);
    var banner = d.createElement('div');
    banner.className = 'kd-grammar-banner';
    banner.textContent = (lessonFullTitle ? lessonFullTitle + ' ・ ' : '') + '文法ポイント ' + (pm ? parseInt(pm[1], 10) : '');
    sheet.appendChild(banner);
    var gPager = buildPager();
    if (gPager) sheet.appendChild(gPager);

    Array.prototype.slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'AUDIO')) return;
      sheet.appendChild(n);
    });
    var gNext = buildNextStep();
    if (gNext) sheet.appendChild(gNext);
    b.insertBefore(sheet, b.firstChild);
  }

  /* ========================================================================
     3. 宿題メニュー（-l.html）・完了ページ（-l-o.html）
     ======================================================================== */
  if (type === 'hwmenu') {
    var lStat = lessonNum ? calcSiteProgress(SITE, lessonNum) : { done: 0, total: 0 };
    var lPct = lStat.total ? Math.round(100 * lStat.done / lStat.total) : 0;

    var hwHead = d.createElement('header');
    hwHead.className = 'kd-section-head';
    hwHead.innerHTML =
      '<span class="ui-hero-wm" aria-hidden="true">題</span>' +
      '<div class="kd-kicker">宿題（練習問題）</div>' +
      '<h2></h2>' +
      (lStat.total
        ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + lPct + '%"></i></span><span>' + lStat.done + ' / ' + lStat.total + ' 問 正解</span></div>'
        : '');
    hwHead.querySelector('h2').textContent = lessonFullTitle || '練習問題';

    var allHwTbls = $all('table');
    if (allHwTbls[0]) add(allHwTbls[0], 'ui-legacy-hidden');
    var menuTbl = allHwTbls[1] || allHwTbls[0];
    if (menuTbl) menuTbl.parentNode.insertBefore(hwHead, menuTbl);

    var idxCounter = 0;
    $all('a').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var m = href.match(/^(\d+k-l\d*)-1\.html$/);
      if (!m || a.classList.contains('ui-btn')) return;
      add(a, 'kd-hw-link');
      idxCounter += 1;
      /* 左のマーク：まだなら空の四角、全問正解で ✓（「問題1」と同じ番号を二重に出さない） */
      var badge = d.createElement('span');
      badge.className = 'kd-hw-idx kd-hw-idx--todo';
      badge.setAttribute('aria-hidden', 'true');
      /* 元の見出し（「問題1」）の下に問題の種類を小さく出す */
      var tt = d.createElement('span');
      tt.className = 'kd-hw-tt';
      while (a.firstChild) tt.appendChild(a.firstChild);
      a.appendChild(badge);
      a.appendChild(tt);

      /* 問題の種類（lessons.js の "kinds"。tools/gen_sets.py が各セット 1 ページ目の指示文から判定） */
      var KINDS = (UL && UL.kinds) || {};
      if (KINDS[m[1]]) {
        var kindEl = d.createElement('span');
        kindEl.className = 'kd-hw-kind';
        kindEl.textContent = KINDS[m[1]];
        tt.appendChild(kindEl);
      }
      if (SETS[m[1]]) {
        var total = SETS[m[1]][1];
        var done = Math.min(setDone(dirOf(href), m[1]), total);

        var sp = d.createElement('span');
        sp.className = 'kd-prog' + (done >= total ? ' kd-prog--done' : '');
        if (done >= total) { badge.textContent = '✓'; badge.className = 'kd-hw-idx kd-hw-idx--done'; }
        sp.textContent = done + ' / ' + total;
        sp.setAttribute('aria-label', '正解 ' + done + ' / ' + total);
        a.appendChild(sp);
      } else if (/^\d+k-l-1\.html$/.test(href)) {
        badge.textContent = '読';
        badge.className = 'kd-hw-idx';
        var rMeta = d.createElement('span');
        rMeta.className = 'kd-prog';
        rMeta.textContent = '朗読練習';
        a.appendChild(rMeta);
      }
    });

    /* 最後のステップ「提出」（以前は最後の問題の「次へ」からしか行けなかった） */
    if (lessonNum && menuTbl) {
      var subA = d.createElement('a');
      subA.className = 'kd-hw-link kd-hw-submit';
      subA.href = lessonNum + 'k-l-o.html#kd-submit';
      subA.innerHTML = '<span class="kd-hw-idx" aria-hidden="true">提</span>' +
        '<span class="kd-hw-tt"><span class="kd-hw-submit-t">提出（Excel）</span><span class="kd-hw-kind">手順とダウンロード</span></span>';
      var subWrap = d.createElement('div');
      subWrap.className = 'kd-hw-submit-row';
      subWrap.appendChild(subA);
      menuTbl.parentNode.insertBefore(subWrap, menuTbl.nextSibling);
    }
  }

  if (type === 'done') {
    var dStat = lessonNum ? calcSiteProgress(SITE, lessonNum) : { done: 0, total: 0 };
    var doneDir = decodeURIComponent(location.pathname.replace(/[^\/]*$/, ''));
    var doneProg = progress();
    /* 問題セットごとの残り（例：問題3 あと2問）と、まだ〇になっていない最初のページ */
    var leftSets = [];
    Object.keys(SETS).filter(function (k) { return lessonNum && k.indexOf(lessonNum + 'k-') === 0; })
      .sort(function (x, y) { return (parseInt(x.split('-l')[1], 10) || 0) - (parseInt(y.split('-l')[1], 10) || 0); })
      .forEach(function (k) {
        var tot = SETS[k][1], dn = Math.min(setDone(doneDir, k), tot);
        if (dn >= tot) return;
        var firstOpen = 1;
        for (var pi = 1; pi <= SETS[k][0]; pi++) {
          var pk = doneDir + k + '-' + pi + '.html';
          if (!(doneProg[pk] && doneProg[pk].length)) { firstOpen = pi; break; }
        }
        leftSets.push({ no: k.split('-l')[1], left: tot - dn, href: k + '-' + firstOpen + '.html' });
      });
    var allClear = dStat.total > 0 && dStat.done >= dStat.total;
    var doneTitle = allClear ? '練習問題 お疲れさまでした'
      : dStat.total ? 'あと ' + (dStat.total - dStat.done) + ' 問です'
      : '練習問題';
    var doneCard = d.createElement('section');
    doneCard.className = 'kd-done-card' + (allClear ? ' is-clear' : '');
    doneCard.innerHTML =
      (allClear ? '<div class="kd-done-seal" aria-hidden="true">完</div>' : '') +
      '<h2 class="kd-done-title"></h2>' +
      '<p class="kd-done-sub">' +
        (lessonFullTitle ? lessonFullTitle + '　' : '') +
        (dStat.total ? '正解 <b>' + dStat.done + ' / ' + dStat.total + '</b> 問' : '') +
      '</p>';
    doneCard.querySelector('.kd-done-title').textContent = doneTitle;
    if (leftSets.length && dStat.total) {
      var leftBox = d.createElement('nav');
      leftBox.className = 'kd-done-left';
      leftBox.setAttribute('aria-label', 'まだ終わっていない問題');
      leftSets.forEach(function (s) {
        var la = d.createElement('a');
        la.href = s.href;
        la.textContent = '問題' + s.no + '　あと ' + s.left + ' 問 →';
        leftBox.appendChild(la);
      });
      doneCard.appendChild(leftBox);
    }

    var allDoneTbls = $all('table');
    if (allDoneTbls[0]) add(allDoneTbls[0], 'ui-legacy-hidden');
    var contentTbl = allDoneTbls[1];
    if (contentTbl) {
      contentTbl.parentNode.insertBefore(doneCard, contentTbl);
      doneCard.appendChild(contentTbl);
      /* 「続けて練習したい場合は［戻る］を押してください」→ 独立したボタン */
      $all('a', contentTbl).forEach(function (a) {
        if (!/^\d+k-l\.html$/.test(a.getAttribute('href') || '')) return;
        var holder = a.closest('font') || a.parentNode;
        var row = d.createElement('div');
        row.className = 'kd-done-back';
        var nb = d.createElement('a');
        nb.className = 'ui-btn ui-btn--back';
        nb.href = a.getAttribute('href');
        nb.textContent = '問題一覧に戻る';
        row.appendChild(nb);
        holder.parentNode.replaceChild(row, holder);
      });
      /* 中身のない行（旧 HTML の空行）を消して余白を詰める */
      $all('tr', contentTbl).forEach(function (tr) {
        if (!trimTxt(tr) && !tr.querySelector('input,a,img,select')) tr.parentNode.removeChild(tr);
      });
    }
    $all('input[value="宿題提出"]').forEach(function (btn) {
      var raw = (btn.getAttribute('onclick') || '').trim();
      var match = raw.match(/^window\.open\(['"](\.\.\/\d+\.xlsx)['"]\);?$/);
      if (!match || !btn.parentNode) return;

      var link = d.createElement('a');
      link.href = match[1];
      link.setAttribute('download', '');
      link.className = 'kd-excel-download';
      link.textContent = '提出用Excelをダウンロード';

      var parent = btn.parentNode;
      var oldText = parent.textContent.replace(/[\s\u3000]+/g, '');
      var disclosedCS = oldText === '宿題を提出したい場合はパソコンでCSにて提出してください。';
      var genericOld = oldText === '宿題を提出したい場合はを押してください。';
      var canReplace = parent.tagName === 'FONT' && parent.children.length === 1 &&
        parent.firstElementChild === btn && (disclosedCS || genericOld);
      /* 提出の手順（番号つき）。会話の旧文言「パソコンで…CSにて提出」の情報を残す */
      var steps3 = d.createElement('ol');
      steps3.className = 'kd-submit-steps';
      [
        'パソコンで、下のボタンから提出用Excelをダウンロードする',
        '全部の問題の答えを入力して保存する（Excelの選択肢の記号〈①②…〉はサイト〈A・B…〉と違うことがあります。選択肢の中身を見て入力してください）',
        disclosedCS ? '授業で案内された提出先（CS）に提出する' : '授業で案内された提出先に提出する'
      ].forEach(function (s) {
        var li = d.createElement('li');
        li.textContent = s;
        steps3.appendChild(li);
      });
      var box = d.createElement('div');
      box.className = 'kd-done-submit-note';
      var p1 = d.createElement('p');
      p1.textContent = '※ ダウンロードだけでは提出は完了しません。';
      box.appendChild(p1);
      var p2 = d.createElement('p');
      p2.textContent = '※ このサイトの「正解 〇 / 〇 問」は、この端末のブラウザーの記録です。先生には届かないので、提出は必ず Excel で行ってください。';
      box.appendChild(p2);

      if (canReplace) {
        var wrapper = d.createElement('section');
        wrapper.className = 'kd-done-submit';
        wrapper.id = 'kd-submit';
        var heading = d.createElement('h3');
        heading.textContent = '宿題の提出手順';
        wrapper.appendChild(heading);
        wrapper.appendChild(steps3);
        wrapper.appendChild(link);
        wrapper.appendChild(box);
        parent.parentNode.replaceChild(wrapper, parent);
      } else {
        parent.replaceChild(link, btn);
        link.insertAdjacentElement('afterend', box);
      }
    });
    var doneGacha = d.createElement('div');
    doneGacha.style.marginTop = '16px';
    doneGacha.innerHTML =
      '<a class="ui-btn kd-btn--gacha" href="../../../../hanzi-gacha/index.html?site=' + SITE + (lessonNum ? '&lesson=' + lessonNum : '') + '">' +
      (allClear ? 'ご褒美に単語ガチャを回す' : '単語ガチャで復習する') + '（' + gachaSummary().coins + ' コイン）</a>';
    doneCard.appendChild(doneGacha);
  }

  /* ========================================================================
     4. 練習問題（854ページ）— 小問ステッパー＆キーキャップ選択肢＆文中空欄
     ======================================================================== */
  if (type === 'exercise') {
    var em = file.match(/^(\d+k-l(\d*))-(\d+)\.html$/);
    if (em && SETS[em[1]]) {
      var setKey = em[1], setNo = em[2], curStep = parseInt(em[3], 10);
      var pageTotal = SETS[setKey][0];

      var pill = d.createElement('div');
      pill.className = 'kd-pill';
      var lab = d.createElement('span');
      lab.className = 'kd-pill-title';
      lab.textContent = '問題 ' + setNo + '　(' + curStep + ' / ' + pageTotal + ')';
      var dot = d.createElement('span');
      dot.className = 'kd-pill-ok';
      dot.setAttribute('aria-hidden', 'true');

      /* 小問ダイレクトジャンプ (1 .. N) */
      var steps = d.createElement('div');
      steps.className = 'kd-steps';
      var stepLinks = [];
      for (var spIdx = 1; spIdx <= pageTotal; spIdx++) {
        var sa = d.createElement('a');
        sa.href = setKey + '-' + spIdx + '.html';
        sa.textContent = spIdx;
        if (spIdx === curStep) {
          add(sa, 'is-cur');
          sa.setAttribute('aria-current', 'step');
        }
        steps.appendChild(sa);
        stepLinks.push({ n: spIdx, el: sa });
      }

      var bar = d.createElement('span');
      bar.className = 'kd-bar';
      bar.innerHTML = '<i></i>';

      pill.appendChild(lab);
      pill.appendChild(dot);
      /* 「問題一覧」は上の進み具合バーへ（下の段は 前の問題／次の問題 だけにして押し間違いを減らす） */
      var menuBack = $all('a.ui-btn--back').filter(function (a) { return /-l\.html$/.test(a.getAttribute('href') || ''); })[0];
      if (menuBack) {
        var pm2 = d.createElement('a');
        pm2.className = 'kd-pill-menu';
        pm2.href = menuBack.getAttribute('href');
        pm2.textContent = '問題一覧';
        pill.appendChild(pm2);
        var mbRow = menuBack.parentNode;
        mbRow.removeChild(menuBack);
        if (mbRow && !mbRow.querySelector('a,input,button,span.ui-btn')) add(mbRow, 'kd-empty-navrow');
      }
      pill.appendChild(steps);
      pill.appendChild(bar);

      var upd = function () {
        var dir = decodeURIComponent(location.pathname.replace(/[^\/]*$/, ''));
        var tot = SETS[setKey][1], dn = Math.min(setDone(dir, setKey), tot);
        bar.firstChild.style.width = Math.round(100 * dn / tot) + '%';
        bar.title = '正解 ' + dn + ' / ' + tot;
        var allProg = progress();
        var mine = allProg[decodeURIComponent(location.pathname)] || [];
        dot.textContent = mine.length && mine.length >= $all('[onclick^="doRight("]').length ? '✓ 正解済み' : '';
        var missAll = {};
        try { missAll = JSON.parse(localStorage.getItem('kd-mistakes') || '{}') || {}; } catch (e) { }
        stepLinks.forEach(function (sl) {
          var pKey = dir + setKey + '-' + sl.n + '.html';
          var isDone = !!(allProg[pKey] && allProg[pKey].length);
          var isMiss = !isDone && !!(missAll[pKey] && Object.keys(missAll[pKey]).length);
          sl.el.classList.toggle('is-done', isDone);
          sl.el.classList.toggle('is-miss', isMiss);
          sl.el.setAttribute('aria-label', '問' + sl.n + (isDone ? '（正解済み）' : isMiss ? '（まちがえた問題）' : ''));
        });
      };
      upd();
      d.addEventListener('kd:progress', upd);
      d.addEventListener('kd:mistakes', upd);
      b.insertBefore(pill, b.firstChild);
    }

    var qTable = d.querySelector('table[border="1"]');
    var confirmBtn = d.querySelector('input[value="確認"]');
    var hasBigKanji = !!(qTable && qTable.querySelector('font[size="15"]'));

    $all('input[type="text"], input:not([type])', qTable || d).forEach(function (inp) {
      var st = inp.getAttribute('style') || '';
      var wm = st.match(/width\s*:\s*(\d+)px/i);
      var wpx = wm ? parseInt(wm[1], 10) : null;
      if (wpx !== null && wpx <= 220) {
        add(inp, 'kd-inline-input');
      } else if (wpx === null && hasBigKanji) {
        add(inp, 'kd-short-input');
      }
      if (confirmBtn) {
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            confirmBtn.click();
          }
        });
      }
    });

    /* 数字式ピンイン欄（例：ba4）にリアルタイム声調プレビュー（ha3o → hǎo）を表示 */
    var attachPinyinPreview = function () {
      if (!window.KDQuiz || !window.KDQuiz.pyMarks) return;
      $all('input[placeholder="例：ba4"]', qTable || d).forEach(function (inp) {
        if (inp.getAttribute('data-py-bound')) return;
        inp.setAttribute('data-py-bound', '1');
        var pv = d.createElement('span');
        pv.className = 'kd-py-preview';
        pv.setAttribute('aria-hidden', 'true');
        pv.hidden = true;
        inp.parentNode.insertBefore(pv, inp.nextSibling);
        var syncPv = function () {
          var raw = (inp.value || '').trim();
          if (!raw || !/[0-5]/.test(raw)) { pv.hidden = true; pv.textContent = ''; return; }
          var conv = window.KDQuiz.pyMarks(raw);
          if (!conv || conv === raw) { pv.hidden = true; pv.textContent = ''; return; }
          pv.textContent = '→ ' + conv;
          pv.hidden = false;
        };
        inp.addEventListener('input', syncPv);
        syncPv();
      });
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', attachPinyinPreview);
    else setTimeout(attachPinyinPreview, 0);

    /* 入力のしかたが分かりにくい欄に一行ヒント（並べ替え＝番号で答える／ピンイン＝声調は数字） */
    var addInputHint = function (inp, html) {
      if (!inp || inp.getAttribute('data-hint-bound')) return;
      inp.setAttribute('data-hint-bound', '1');
      var h = d.createElement('div');
      h.className = 'kd-input-hint';
      h.innerHTML = html;
      inp.parentNode.insertBefore(h, inp);
    };
    var attachInputHints = function () {
      if (!window.KDQuiz || !window.KDQuiz.findAnswer) return;
      $all('[onclick^="doRight("]').forEach(function (btn) {
        var mm = (btn.getAttribute('onclick') || '').match(/doRight\((\d+)\s*,\s*(\d+)\)/);
        if (!mm) return;
        var ans = window.KDQuiz.findAnswer(+mm[1], +mm[2]);
        var fld = d.getElementById(mm[1] + '_' + mm[2]);
        if (ans === null || !fld || fld.tagName !== 'INPUT') return;
        if (/^\d{4,}$/.test(String(ans).trim())) {
          /* 並べ替え：答えは語句の番号を並べた数字（143問）。例の 3 桁は実際の答え（4 桁以上）と重ならない */
          fld.setAttribute('inputmode', 'numeric');
          if (!fld.placeholder) fld.placeholder = '番号を順に入力';
          addInputHint(fld, '語句の<b>番号</b>を正しい順に続けて入力してください（例：3→1→2 なら <b>312</b>）');
        } else if (fld.placeholder === '例：ba4') {
          addInputHint(fld, '声調は<b>数字</b>で入力します（例：<b>ba4</b> → bà、<b>ma1ma</b> → māma）');
        }
      });
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', attachInputHints);
    else setTimeout(attachInputHints, 0);

    if (qTable) {
      $all('td', qTable).forEach(function (td) {
        if (td.querySelector('label[id$="_R"]') && !td.querySelector('input,select')) {
          add(td, 'kd-result-cell');
          Array.prototype.slice.call(td.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && !n.nodeValue.replace(/[\s\u3000\u00a0]/g, '')) td.removeChild(n);
          });
        } else if ((td.querySelector('input[value="確認"]') || td.querySelector('input[value="再生"]')) && !td.querySelector('input[type="text"],select')) {
          add(td, 'kd-action-cell');
          Array.prototype.slice.call(td.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && !n.nodeValue.replace(/[\s\u3000\u00a0]/g, '')) td.removeChild(n);
          });
        } else if (!td.querySelector('input,select,a,label') && trimTxt(td).length > 22) {
          add(td, 'kd-prose-cell');
        }
      });

      /* 長い本文（読解の短文など）は枠の中でスクロール → 問題が画面の下に押し出されない */
      $all('td.kd-prose-cell', qTable).forEach(function (td) {
        if (trimTxt(td).length < 150 || td.querySelector('.kd-passage')) return;
        var box = d.createElement('div');
        box.className = 'kd-passage';
        box.setAttribute('tabindex', '0');
        box.setAttribute('aria-label', '本文（スクロールできます）');
        while (td.firstChild) box.appendChild(td.firstChild);
        td.appendChild(box);
        mergeCjkSpaces(box);
      });

      /* 「A要 B想 C了…」「A. 可不是嘛。B. 不行…」の語群を 1 つずつのカードに分ける（字母と語が改行で離れない） */
      var splitOptions = function (raw) {
        var keys = 'ABCDEF', pos = [], from = 0;
        for (var i = 0; i < keys.length; i++) {
          var re = new RegExp('(^|[\\s\\u3000。．.、，,；;）)」・／/])' + keys[i] + '(?=[\\s\\u3000.．、:：]|[\\u3400-\\u9fff“"「])', 'g');
          re.lastIndex = from;
          var m = re.exec(raw);
          if (!m) break;
          var at = m.index + m[1].length;
          pos.push(at);
          from = at + 1;
        }
        if (pos.length < 2) return null;
        var items = [];
        for (var j = 0; j < pos.length; j++) {
          var seg = raw.slice(pos[j] + 1, j + 1 < pos.length ? pos[j + 1] : raw.length).replace(/^[\s　.．、:：]+/, '').trim();
          if (!seg) return null;
          items.push({ key: keys[j], text: seg });
        }
        return { prefix: raw.slice(0, pos[0]).trim(), items: items };
      };
      var qSelects = $all('select', qTable);
      qSelects.forEach(function (s, i) {
        if (!s.getAttribute('aria-label')) s.setAttribute('aria-label', qSelects.length > 1 ? '答えを選択（' + (i + 1) + '）' : '答えを選択');
      });
      var wbChips = [];
      $all('tr', qTable).forEach(function (tr) {
        var tds = $all('td', tr);
        if (tds.length !== 1 || tds[0].querySelector('input,select,a,label')) return;
        var t = trimTxt(tds[0]);
        if (!/^A[\s　.]*[^\s]+.*B[\s　.]*[^\s]+/.test(t)) return;
        add(tds[0], 'kd-wordbank');
        var parsed = splitOptions(t);
        if (!parsed) return;
        var isLong = parsed.items.some(function (it) { return it.text.length > 6; });
        var wrap = d.createElement('div');
        wrap.className = 'kd-wb ' + (isLong ? 'kd-wb--list' : 'kd-wb--chips');
        if (parsed.prefix) {
          var pre = d.createElement('div');
          pre.className = 'kd-wb-prefix';
          pre.textContent = parsed.prefix;
          wrap.appendChild(pre);
        }
        parsed.items.forEach(function (it) {
          var el = d.createElement(qSelects.length ? 'button' : 'span');
          if (qSelects.length) el.type = 'button';
          el.className = 'kd-wb-item';
          el.setAttribute('data-opt', it.key);
          el.innerHTML = '<b></b><span lang="zh-CN"></span>';
          el.querySelector('b').textContent = it.key;
          el.querySelector('span').textContent = it.text;
          wrap.appendChild(el);
          if (qSelects.length) wbChips.push(el);
        });
        tds[0].textContent = '';
        tds[0].appendChild(wrap);
      });

      /* 語群カードを押すと、いま選んでいる（なければ最初の空いている）下線の選択欄に入る */
      if (wbChips.length && qSelects.length) {
        var selTarget = null;
        var isEmptySel = function (s) { var v = (s.value || '').trim(); return !v || v === '0'; };
        var pickTarget = function () {
          if (selTarget && qSelects.indexOf(selTarget) > -1) return selTarget;
          return qSelects.filter(isEmptySel)[0] || qSelects[0];
        };
        var showTarget = function () {
          var tg = pickTarget();
          qSelects.forEach(function (s) { s.classList.toggle('kd-sel-target', s === tg && qSelects.length > 1); });
        };
        qSelects.forEach(function (s) {
          s.addEventListener('focus', function () { selTarget = s; showTarget(); });
          s.addEventListener('change', function () { showTarget(); });
        });
        wbChips.forEach(function (chip) {
          chip.addEventListener('click', function () {
            var tg = pickTarget(), k = chip.getAttribute('data-opt');
            var has = Array.prototype.some.call(tg.options, function (o) { return (o.value || '').trim() === k; });
            if (!has) return;
            tg.value = k;
            try { tg.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
            /* 次の空欄へ */
            var rest = qSelects.filter(isEmptySel);
            selTarget = rest[0] || tg;
            showTarget();
          });
        });
        showTarget();
      }

      /* 単一 <select> 選択問題：選択肢を大きいボタンに（下拉は値の受け渡し用に残して隠す） */
      var sels = qSelects;
      if (sels.length === 1) {
        var sel = sels[0];
        var validKeys = {};
        Array.prototype.slice.call(sel.options).forEach(function (o) {
          var v = (o.value || '').trim();
          if (/^[A-F]$/.test(v)) validKeys[v] = 1;
        });

        var optCells = [];
        var focusCells = [];
        $all('tr', qTable).forEach(function (tr) {
          if (tr.querySelector('select,input,a,label,button')) return;
          var tds = $all('td', tr);
          if (tds.length >= 2 && tds.length % 2 === 0 && validKeys[txt(tds[0])]) {
            var okPair = true;
            for (var p = 0; p < tds.length; p += 2) {
              if (!validKeys[txt(tds[p])]) okPair = false;
            }
            if (okPair) {
              for (var k = 0; k < tds.length; k += 2) {
                var key = txt(tds[k]);
                add(tds[k], 'kd-opt-key');
                add(tds[k + 1], 'kd-opt-val');
                tds[k].setAttribute('data-opt', key);
                tds[k + 1].setAttribute('data-opt', key);
                optCells.push(tds[k], tds[k + 1]);
                focusCells.push(tds[k + 1]);
              }
              return;
            }
          }
          if (tds.length >= 2) {
            var keysFound = [];
            for (var c = 0; c < tds.length; c++) {
              var mOpt = trimTxt(tds[c]).match(/^([A-F])(?:[\s　.．、]|$)/);
              if (mOpt && validKeys[mOpt[1]]) keysFound.push(mOpt[1]);
            }
            if (keysFound.length === tds.length) {
              tds.forEach(function (td, idx) {
                add(td, 'kd-opt-card');
                td.setAttribute('data-opt', keysFound[idx]);
                optCells.push(td);
                focusCells.push(td);
              });
            }
          }
        });

        var hideSelect = optCells.length > 0;
        if (!optCells.length && wbChips.length) {
          /* 語群カードがそのまま選択肢（下線の選択欄は文の中に見えたまま） */
          optCells = wbChips.slice();
        }
        if (!optCells.length) {
          /* 選択肢の表が見つからない問題 → A・B・C… の大きいボタンを作る */
          var keyList = Object.keys(validKeys).sort();
          if (keyList.length >= 2) {
            var pad = d.createElement('div');
            pad.className = 'kd-keypad';
            keyList.forEach(function (kk) {
              var bt = d.createElement('button');
              bt.type = 'button';
              bt.className = 'kd-key';
              bt.textContent = kk;
              bt.setAttribute('data-opt', kk);
              pad.appendChild(bt);
              optCells.push(bt);
            });
            var selTr = sel.closest('tr');
            if (selTr && onlyHolds(selTr, sel)) {
              sel.parentNode.insertBefore(pad, sel);
            } else {
              /* 文の中の下線（選択欄）はそのまま「（　）」で見せ、ボタンは文の下の行へ */
              makeBlank(sel);
              if (selTr) {
                var maxCols = 1;
                $all('tr', qTable).forEach(function (r0) {
                  var n0 = 0;
                  $all('td', r0).forEach(function (c0) { n0 += c0.colSpan || 1; });
                  if (n0 > maxCols) maxCols = n0;
                });
                var padTr = d.createElement('tr');
                var padTd = d.createElement('td');
                padTd.colSpan = maxCols;
                padTd.className = 'kd-keypad-cell';
                padTd.appendChild(pad);
                padTr.appendChild(padTd);
                selTr.parentNode.insertBefore(padTr, selTr.nextSibling);
              } else {
                sel.parentNode.insertBefore(pad, sel.nextSibling);
              }
            }
            hideSelect = true;
          }
        }

        if (optCells.length) {
          if (hideSelect) {
            add(sel, 'kd-select-hidden'); sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');
            /* 下拉だけが入っていた行は空白になるので詰める */
            var holdTr = sel.closest('tr');
            if (holdTr && onlyHolds(holdTr, sel)) add(holdTr, 'kd-empty-navrow');
            else makeBlank(sel);   // 文の中にあった下線は「（ B ）」の形で残す
          }
          /* スマホで選択肢の語が長いときは 1 行に 1 つ（「学习中文 / 呢。」のような途中改行を防ぐ） */
          var longest = 0;
          optCells.forEach(function (c) { if (/kd-opt-val/.test(c.className)) longest = Math.max(longest, txt(c).length); });
          if (longest > 4) optCells.forEach(function (c) { if (/kd-opt-(key|val)/.test(c.className)) add(c, 'kd-opt-wide'); });
          /* キーボード・読み上げ：選択肢をラジオボタンとして扱う */
          focusCells.forEach(function (cell) {
            cell.setAttribute('role', 'radio');
            cell.setAttribute('tabindex', '0');
            cell.addEventListener('keydown', function (e) {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell.click(); }
            });
          });
          var clearMarks = function () {
            optCells.forEach(function (c) { c.classList.remove('kd-opt-ok', 'kd-opt-ng'); });
          };
          var markKey = function (k, cls) {
            optCells.forEach(function (c) { if (c.getAttribute('data-opt') === k) c.classList.add(cls); });
          };
          var syncSelected = function () {
            var cur = (sel.value || '').trim();
            optCells.forEach(function (c) {
              var on = c.getAttribute('data-opt') === cur;
              c.classList.toggle('kd-opt-active', on);
              if (c.getAttribute('role') === 'radio' || c.tagName === 'BUTTON') c.setAttribute('aria-checked', on ? 'true' : 'false');
            });
          };
          optCells.forEach(function (cell) {
            if (cell.tagName === 'BUTTON' && !cell.getAttribute('role')) cell.setAttribute('role', 'radio');
            cell.addEventListener('click', function () {
              var k = cell.getAttribute('data-opt');
              if (!k || wbChips.indexOf(cell) > -1) { syncSelected(); return; }   // 語群カードは上で処理済み
              sel.value = k;
              try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
            });
            cell.addEventListener('mouseenter', function () {
              var k = cell.getAttribute('data-opt');
              optCells.forEach(function (c) {
                if (c.getAttribute('data-opt') === k) c.classList.add('kd-opt-hover');
              });
            });
            cell.addEventListener('mouseleave', function () {
              optCells.forEach(function (c) { c.classList.remove('kd-opt-hover'); });
            });
          });
          sel.addEventListener('change', function () { clearMarks(); syncSelected(); });
          syncSelected();

          /* 採点結果を選択肢にも表示：選んだものが × なら赤、正解が分かったら緑 */
          d.addEventListener('kd:result', function (e) {
            var det = e.detail || {};
            if (det.qid !== sel.id) return;
            clearMarks();
            var cur = (sel.value || '').trim();
            if (det.state === 'ok') markKey(cur, 'kd-opt-ok');
            else if (det.state === 'retry') markKey(cur, 'kd-opt-ng');
            else if (det.state === 'answer') {
              markKey(cur, 'kd-opt-ng');
              var ansKey = String(det.text || '').trim();
              if (/^[A-F]$/.test(ansKey)) markKey(ansKey, 'kd-opt-ok');
            }
          });
        }
      }

      /* 結果（〇・×）の行が「確認」より上にあるページは、確認の下へ（押した場所のすぐ下に結果） */
      $all('[onclick^="doRight("]', qTable).forEach(function (btn) {
        var mq = (btn.getAttribute('onclick') || '').match(/doRight\((\d+)\s*,\s*(\d+)\)/);
        if (!mq) return;
        var lab = d.getElementById(mq[1] + '_' + mq[2] + '_R');
        var trL = lab && lab.closest('tr'), trB = btn.closest('tr');
        if (!trL || !trB || trL === trB || trL.parentNode !== trB.parentNode) return;
        if (trL.querySelector('input,select,textarea,button,a')) return;
        if (trL.compareDocumentPosition(trB) & Node.DOCUMENT_POSITION_FOLLOWING) {
          trB.parentNode.insertBefore(trL, trB.nextSibling);
        }
      });
    }

    /* 聞き取りの「再生」の横に速度切替（先生の了承済み：0.75× で聞いてもよい） */
    if (window.KDPlayer && window.KDPlayer.opts) {
      $all('input[value="再生"]').forEach(function (pb) {
        if (pb.nextSibling && pb.nextSibling.className === 'kd-rate') return;
        var rb = d.createElement('button');
        rb.type = 'button';
        rb.className = 'kd-rate';
        rb.title = '再生速度（ゆっくり／普通）';
        var syncRate = function () { rb.textContent = '速度 ' + window.KDPlayer.opts().rate + '×'; rb.classList.toggle('is-on', window.KDPlayer.opts().rate !== 1); };
        rb.addEventListener('click', function () {
          /* 練習問題ではゆっくり（0.75×）と普通（1×）の切り替えだけ */
          window.KDPlayer.setOpts({ rate: window.KDPlayer.opts().rate === 1 ? 0.75 : 1 });
        });
        d.addEventListener('kd:playeropts', syncRate);
        syncRate();
        pb.parentNode.insertBefore(rb, pb.nextSibling);
      });
    }

    /* このページの小問が全部〇になったら、結果のすぐ下に「次の問題へ」（下のボタンまでスクロールしなくてよい） */
    var nextNav = d.querySelector('a.ui-btn--next');
    var showAfterOk = function () {
      if (!nextNav || d.getElementById('kdAfterOk')) return;
      var allQ = $all('[onclick^="doRight("]');
      var mine = progress()[decodeURIComponent(location.pathname)] || [];
      var qids = allQ.map(function (b) {
        var mq = (b.getAttribute('onclick') || '').match(/doRight\((\d+)\s*,\s*(\d+)\)/);
        return mq ? mq[1] + '_' + mq[2] : '';
      });
      if (!allQ.length || qids.some(function (q) { return !q || mine.indexOf(q) < 0; })) return;
      var go = d.createElement('a');
      go.id = 'kdAfterOk';
      go.className = 'ui-btn ui-btn--next kd-after-ok';
      go.href = nextNav.getAttribute('href');
      go.textContent = /-l-o\.html$/.test(go.getAttribute('href')) ? '提出へ' : '次の問題へ';
      var lastQ = allQ[allQ.length - 1];
      var lastLab = (function () {
        var mq = (lastQ.getAttribute('onclick') || '').match(/doRight\((\d+)\s*,\s*(\d+)\)/);
        return mq ? d.getElementById(mq[1] + '_' + mq[2] + '_R') : null;
      })();
      var anchor = lastLab && lastLab.closest('td') && lastLab.closest('tr') !== lastQ.closest('tr') ? lastLab : lastQ;
      add(nextNav, 'kd-next-ready');
      /* 元の「次の問題」がもう画面に見えていれば、それを目立たせるだけ */
      var nr = nextNav.getBoundingClientRect();
      if (nr.bottom > 0 && nr.top < (window.innerHeight || 800) - 24) return;
      anchor.insertAdjacentElement('afterend', go);
      try { go.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { }
    };
    d.addEventListener('kd:progress', showAfterOk);
  }

  /* ========================================================================
     5. 課ハブ（Nk.html）・コース一覧（k1.html / d1.html）
     ======================================================================== */
  var ICONS = {
    '本文': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"/><path d="M8 7h7M8 11h7M8 15h4"/></svg>',
    '単語': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M13 9h5M13 13h4"/></svg>',
    '文法': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h2M17 4h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-2"/><path d="M9 9h6M9 13h6M12 9v8"/></svg>',
    '宿題': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l2.5 2.5L17 8"/><rect x="3.5" y="3.5" width="17" height="17" rx="3"/></svg>'
  };

  var sealChar = SITE === 'dokai' ? '読' : '話';
  var courseName = SITE === 'dokai' ? '初級中国語読解' : '初級中国語会話';

  if (type === 'hub') {
    var h1 = d.querySelector('h1');
    var title = h1 ? h1.textContent.replace(/[\s\u3000\u00a0]+/g, ' ').trim() : d.title;
    var m = title.match(/^(第\s*\S+?課)\s*(.*)$/);
    var items = [
      ['本文', '-h-1.html', SITE === 'dokai' ? '本文を読み・音声を聞く' : '会話・本文を聞く'],
      ['単語', '-t1-1.html', '新出単語・ピンイン・語義'],
      ['文法', '-p.html', '重要文法のポイント解説'],
      ['宿題', '-l.html', '練習問題ドリル・提出']
    ];
    var cards = [];
    items.forEach(function (it) {
      var a = $all('a').filter(function (x) { return txt(x) === it[0]; })[0] ||
              $all('a').filter(function (x) { return (x.getAttribute('href') || '').indexOf(it[1]) > -1; })[0];
      if (!a) return;
      cards.push({ href: a.getAttribute('href'), t: it[0], s: it[2] });
    });
    if (cards.length >= 3) {
      var legacy = $all('body > table, body > h1, body > div');
      var backEl = d.querySelector('a[href$="k1.html"],a[href$="d1.html"]');
      var back = backEl ? backEl.getAttribute('href') : (SITE === 'dokai' ? '../d1.html' : '../k1.html');
      var hubStat = lessonNum ? calcSiteProgress(SITE, lessonNum) : { done: 0, total: 0 };
      var hubPct = hubStat.total ? Math.round(100 * hubStat.done / hubStat.total) : 0;

      var hero = d.createElement('header');
      hero.className = 'ui-hero';
      hero.innerHTML =
        '<div class="ui-eyebrow"></div>' +
        '<h1 class="ui-h" lang="zh-CN"></h1>' +
        '<div class="ui-sub">本文 → 単語 → 文法 → 宿題 の4ステップで定着させましょう。</div>' +
        (hubStat.total
          ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + hubPct + '%"></i></span><span>演習 ' + hubStat.done + ' / ' + hubStat.total + ' 問</span></div>'
          : '');
      hero.querySelector('.ui-eyebrow').textContent =
        (m ? m[1].replace(/\s+/g, '') : (lessonNum ? '第' + lessonNum + '課' : '')) + ' ・ ' + (SITE === 'dokai' ? '読解' : '会話');
      hero.querySelector('.ui-h').textContent = (m && m[2]) ? m[2] : title;

      var grid = d.createElement('nav');
      grid.className = 'ui-grid';
      grid.setAttribute('aria-label', '学習メニュー');
      /* ポータルと同じカード：右下に大きな漢字、色の帯は 本文＝翡翠／単語＝金／文法＝藍／宿題＝朱 */
      var HUBCARD = {
        '本文': { glyph: '文', zh: '课文', pc: 'var(--c-text-ink)' },
        '単語': { glyph: '词', zh: '生词', pc: 'var(--c-word-ink)' },
        '文法': { glyph: '法', zh: '语法', pc: 'var(--c-gram-ink)' },
        '宿題': { glyph: '练', zh: '作业', pc: 'var(--c-task-ink)' }
      };
      cards.forEach(function (c, i) {
        var hc = HUBCARD[c.t] || { glyph: '', zh: '', pc: 'var(--accent)' };
        var a = d.createElement('a');
        a.className = 'kd-pcard ui-card' + (c.t === '宿題' ? ' kd-card--featured' : '');
        a.style.setProperty('--pc', hc.pc);
        a.href = c.href;
        var progHtml = '';
        if (c.t === '宿題' && hubStat.total) {
          progHtml = hubStat.done >= hubStat.total
            ? '<span class="kd-pcard-meter"><span>✓ 全' + hubStat.total + '問 完了</span></span>'
            : '<span class="kd-pcard-meter"><span class="kd-bar"><i style="width:' + hubPct + '%"></i></span><span>' + hubStat.done + ' / ' + hubStat.total + ' 問</span></span>';
        }
        a.innerHTML =
          '<span class="kd-pcard-glyph" aria-hidden="true">' + hc.glyph + '</span>' +
          '<span class="kd-pcard-tag">ステップ ' + (i + 1) + '</span>' +
          '<span class="kd-pcard-title ui-card-t"></span>' +
          '<span class="kd-pcard-cn" lang="zh-CN">' + hc.zh + '</span>' +
          '<span class="kd-pcard-desc ui-card-s"></span>' +
          progHtml +
          '<span class="kd-pcard-go">開く ' + GO_SVG + '</span>';
        a.querySelector('.ui-card-t').textContent = c.t;
        a.querySelector('.ui-card-s').textContent = c.s;
        grid.appendChild(a);
      });

      var links = d.createElement('div');
      links.className = 'ui-links';
      links.innerHTML =
        (lessonNum ? '<a class="ui-btn kd-btn--submit" href="homework/' + SITE + '/' + lessonNum + 'k-l-o.html#kd-submit">提出（Excel）・提出手順</a>' : '') +
        '<a class="ui-btn ui-btn--back" href="' + back + '">全14課の一覧へ</a>' +
        '<a class="ui-btn kd-btn--gacha" href="../../hanzi-gacha/index.html?site=' + SITE + (lessonNum ? '&lesson=' + lessonNum : '') + '">この課の単語ガチャ（' + gachaSummary().coins + ' コイン）</a>';

      legacy.forEach(function (x) { add(x, 'ui-legacy-hidden'); });
      b.insertBefore(links, b.firstChild);
      b.insertBefore(grid, b.firstChild);
      b.insertBefore(hero, b.firstChild);
    }
  }

  if (type === 'index') {
    var as = $all('a').filter(function (a) { return /^\d+k\/\d+k\.html$/.test(a.getAttribute('href') || ''); });
    var seen = {}, list = [];
    as.forEach(function (a) { var h = a.getAttribute('href'); if (!seen[h]) { seen[h] = 1; list.push(h); } });
    list.sort(function (x, y) { return parseInt(x, 10) - parseInt(y, 10); });
    if (list.length) {
      var allStat = calcSiteProgress(SITE, 0);
      var allPct = allStat.total ? Math.round(100 * allStat.done / allStat.total) : 0;

      var hero2 = d.createElement('header');
      hero2.className = 'ui-hero';
      hero2.innerHTML =
        '<div class="ui-eyebrow">第1課〜第14課</div>' +
        '<h1 class="ui-h"></h1>' +
        '<div class="ui-sub">課を選んで、本文 → 単語 → 文法 → 宿題 の順に学習を進めましょう。</div>' +
        (allStat.total
          ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + allPct + '%"></i></span><span>総達成 ' + allStat.done + ' / ' + allStat.total + ' 問（' + allPct + '%）</span></div>'
          : '');
      hero2.querySelector('.ui-h').textContent = d.title;

      var g = d.createElement('nav');
      g.className = 'ui-grid ui-lessons';
      g.setAttribute('aria-label', '課の一覧');
      list.forEach(function (h) {
        var n = parseInt(h, 10), t = TITLES[n] || '';
        var ls = calcSiteProgress(SITE, n);
        var isComp = ls.total > 0 && ls.done >= ls.total;
        var zhT = t.replace(/^第\s*\S+?課\s*/, '');
        var a = d.createElement('a');
        a.className = 'kd-pcard ui-card ui-lesson' + (isComp ? ' is-complete' : '');
        a.href = h;
        var statBadge = '';
        if (ls.done > 0 && ls.total > 0) {
          statBadge = '<span class="kd-lesson-stat' + (isComp ? ' is-done' : '') + '">' +
            (isComp ? '✓ 完了' : ls.done + '/' + ls.total) +
          '</span>';
        }
        a.innerHTML =
          '<span class="kd-pcard-glyph" aria-hidden="true"></span>' +
          '<span class="kd-pcard-tag ui-num">第' + n + '課</span>' +
          '<span class="ui-lt"><b class="kd-pcard-title" lang="zh-CN"></b></span>' +
          statBadge;
        a.querySelector('b').textContent = zhT;
        a.querySelector('.kd-pcard-glyph').textContent = zhT.charAt(0);
        g.appendChild(a);
      });

      var links2 = d.createElement('div');
      links2.className = 'ui-links';
      var how = d.querySelector('a[href$="-m.html"]');
      links2.innerHTML =
        '<a class="ui-btn ui-btn--back" href="../index.html">トップへ</a>' +
        '<a class="ui-btn kd-btn--gacha" href="../hanzi-gacha/index.html?site=' + SITE + '">単語ガチャ＆図鑑（' + gachaSummary().coins + ' コイン）</a>';
      /* 「使い方」ページ（k1-m.html / d1-m.html）は現在ないので、実在するときだけボタンを出す */
      if (how) {
        var howHref = how.getAttribute('href');
        ifExists(howHref, function () {
          var hb = d.createElement('a');
          hb.className = 'ui-btn';
          hb.href = howHref;
          hb.textContent = '使い方';
          links2.appendChild(hb);
        });
      }

      $all('body > *').forEach(function (x) { if (x.tagName !== 'SCRIPT') add(x, 'ui-legacy-hidden'); });
      Array.prototype.slice.call(b.childNodes).forEach(function (n) { if (n.nodeType === 3) n.nodeValue = ''; });
      b.insertBefore(links2, b.firstChild);
      b.insertBefore(g, b.firstChild);
      b.insertBefore(hero2, b.firstChild);
    }
  }

  /* ========================================================================
     6. STUDIO APP SHELL (.kd-shell = 墨色左サイドレール + 和紙メインステージ)
     ======================================================================== */
  if (SITE) {
    var rootPrefix = '../';
    var portalHref = '../index.html';
    var courseHref = SITE === 'dokai' ? 'd1.html' : 'k1.html';
    var switchHref = SITE === 'dokai' ? '../kaiwa/k1.html' : '../dokai/d1.html';
    var lessonHrefFn = function (n) { return n + 'k/' + n + 'k.html'; };
    var modHrefFn = null;

    if (type === 'hub') {
      rootPrefix = '../../';
      portalHref = '../../index.html';
      courseHref = SITE === 'dokai' ? '../d1.html' : '../k1.html';
      switchHref = SITE === 'dokai' ? '../../kaiwa/k1.html' : '../../dokai/d1.html';
      lessonHrefFn = function (n) { return '../' + n + 'k/' + n + 'k.html'; };
      if (lessonNum) {
        modHrefFn = function (suf) { return 'homework/' + SITE + '/' + lessonNum + 'k' + suf; };
      }
    } else if (type !== 'index') {
      /* Depth 5: <site>/<N>k/homework/<site>/<file>.html */
      rootPrefix = '../../../../';
      portalHref = '../../../../index.html';
      courseHref = SITE === 'dokai' ? '../../../d1.html' : '../../../k1.html';
      switchHref = SITE === 'dokai' ? '../../../../kaiwa/k1.html' : '../../../../dokai/d1.html';
      lessonHrefFn = function (n) { return '../../../' + n + 'k/' + n + 'k.html'; };
      if (lessonNum) {
        modHrefFn = function (suf) { return lessonNum + 'k' + suf; };
      }
    }

    var gachaHref = rootPrefix + 'hanzi-gacha/index.html?site=' + SITE + (lessonNum ? '&lesson=' + lessonNum : '');

    var rail = d.createElement('aside');
    rail.className = 'kd-rail';
    rail.setAttribute('aria-label', 'スタジオナビゲーション');

    var rHead = d.createElement('div');
    rHead.className = 'kd-rail-head';
    rHead.innerHTML =
      '<a class="kd-rail-brand" href="' + courseHref + '">' +
        '<span class="kd-rail-seal" aria-hidden="true">' + sealChar + '</span>' +
        '<span class="kd-rail-names"><span class="kd-rail-course">' + courseName + '</span>' +
        (lessonNum ? '<span class="kd-rail-sub">第' + lessonNum + '課　<span lang="zh-CN"></span></span>' : '<span class="kd-rail-sub">第1課〜第14課</span>') +
        '</span>' +
      '</a>' +
      '<div class="kd-rail-actions">' +
        '<a class="kd-rail-pill kd-rail-pill--top" href="' + portalHref + '">トップ</a>' +
        '<a class="kd-rail-pill kd-rail-pill--switch" href="' + switchHref + '">' + (SITE === 'dokai' ? '⇄ 会話' : '⇄ 読解') + '</a>' +
        '<button type="button" class="kd-rail-pill kd-rail-toggle-lessons" aria-expanded="false" aria-label="メニュー"></button>' +
      '</div>';
    if (lessonNum) {
      var subZh = rHead.querySelector('.kd-rail-sub [lang]');
      if (subZh) subZh.textContent = lessonZhTitle || '';
    }
    rail.appendChild(rHead);
    /* 夜間モード */
    var railActions = rHead.querySelector('.kd-rail-actions');
    railActions.insertBefore(themeButton('kd-rail-pill'), railActions.querySelector('.kd-rail-toggle-lessons'));

    var toggleBtn = rHead.querySelector('.kd-rail-toggle-lessons');
    if (toggleBtn) {
      var syncToggle = function (open) {
        toggleBtn.innerHTML = open
          ? ico('close') + '<span class="kd-menu-lbl">閉じる</span>'
          : ico('menu') + '<span class="kd-menu-lbl">メニュー</span>';
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      syncToggle(false);
      toggleBtn.addEventListener('click', function () { syncToggle(rail.classList.toggle('is-open')); });
    }

    /* 現在学習中の課カード（デスクトップ左レール表示） */
    if (lessonNum) {
      var curBox = d.createElement('div');
      curBox.className = 'kd-rail-cur';
      var hubLink = type === 'hub' ? (lessonNum + 'k.html') : ('../../' + lessonNum + 'k.html');
      curBox.innerHTML =
        '<div class="kd-rail-cur-kicker">第' + lessonNum + '課</div>' +
        '<a class="kd-rail-cur-zh" lang="zh-CN" href="' + hubLink + '"></a>';
      curBox.querySelector('.kd-rail-cur-zh').textContent = lessonZhTitle || ('第' + lessonNum + '課');
      rail.appendChild(curBox);
    }

    /* 4モジュール切替（本文 / 単語 / 文法 / 宿題） */
    if (modHrefFn) {
      var activeMod = '';
      if (type === 'reader' && !isPoem) activeMod = 'reader';
      else if (type === 'vocab') activeMod = 'vocab';
      else if (type === 'grammar-list' || type === 'grammar') activeMod = 'grammar';
      else if (type === 'done') activeMod = 'submit';
      else if (type === 'hwmenu' || type === 'exercise' || isPoem) activeMod = 'hw';

      var mods = d.createElement('nav');
      mods.className = 'kd-rail-mods';
      mods.setAttribute('aria-label', '課内メニュー');
      [
        ['reader', '01', '本文', '-h-1.html'],
        ['vocab', '02', '単語', '-t1-1.html'],
        ['grammar', '03', '文法', '-p.html'],
        ['hw', '04', '宿題', '-l.html'],
        ['submit', '05', '提出', '-l-o.html']
      ].forEach(function (it) {
        var a = d.createElement('a');
        a.className = 'kd-mod--' + it[0];
        a.href = modHrefFn(it[3]);
        a.innerHTML = '<span class="kd-mod-num">' + it[1] + '</span><span>' + it[2] + '</span>';
        if (it[0] === activeMod) {
          add(a, 'is-active');
          a.setAttribute('aria-current', 'page');
        }
        mods.appendChild(a);
      });
      rail.appendChild(mods);
    }

    /* 単語ガチャ＆復習ノート バー（全ページ常設・コイン残高リアルタイム更新） */
    var toolsRow = d.createElement('div');
    toolsRow.className = 'kd-rail-tools';
    var gsNow = gachaSummary();
    var mCount = missCount(collectMistakes(rootPrefix));
    toolsRow.innerHTML =
      '<a class="kd-rail-gacha" href="' + gachaHref + '">' +
        '<span class="kd-rg-lbl">単語ガチャ</span>' +
        '<span class="kd-rg-coin" id="kdRailCoin">' + gsNow.coins + ' コイン</span>' +
      '</a>' +
      '<button type="button" class="kd-rail-miss" id="kdRailMiss"' + (mCount ? '' : ' hidden') + '>' +
        '<span>' + ico('note') + '<span class="kd-rm-lbl"> 復習</span></span><b id="kdRailMissCnt">' + mCount + '</b>' +
      '</button>';
    rail.appendChild(toolsRow);

    var missTrigger = toolsRow.querySelector('#kdRailMiss');
    if (missTrigger) {
      missTrigger.addEventListener('click', function () { openMistakeDrawer(rootPrefix); });
    }
    d.addEventListener('kd:gachacoin', function () {
      var cEl = d.getElementById('kdRailCoin');
      if (cEl) {
        cEl.textContent = gachaSummary().coins + ' コイン';
        cEl.classList.remove('is-bump');
        void cEl.offsetWidth;
        cEl.classList.add('is-bump');
      }
    });
    d.addEventListener('kd:mistakes', function () {
      var cnt = missCount(collectMistakes(rootPrefix));
      var mb = d.getElementById('kdRailMiss');
      var mc = d.getElementById('kdRailMissCnt');
      if (mb && mc) {
        mc.textContent = String(cnt);
        mb.hidden = !cnt;
      }
    });

    /* 全14課クイックマトリクス（どのページからでも1クリックで別の課へ） */
    var matWrap = d.createElement('div');
    matWrap.className = 'kd-rail-matrix-wrap';
    matWrap.innerHTML =
      '<div class="kd-rail-more">' +
        '<a class="kd-rail-pill" href="' + portalHref + '">トップ（コースを選ぶ）</a>' +
        '<a class="kd-rail-pill" href="' + switchHref + '">' + (SITE === 'dokai' ? '⇄ 会話へ' : '⇄ 読解へ') + '</a>' +
      '</div>' +
      '<div class="kd-rail-matrix-lbl"><span>課を選ぶ</span><span>第1〜14課</span></div>';
    var mat = d.createElement('div');
    mat.className = 'kd-rail-matrix';
    for (var ln = 1; ln <= 14; ln++) {
      var la = d.createElement('a');
      la.href = lessonHrefFn(ln);
      la.textContent = pad2(ln);
      la.title = TITLES[ln] || ('第' + ln + '課');
      if (ln === lessonNum) add(la, 'is-cur');
      var lst = calcSiteProgress(SITE, ln);
      if (lst.total > 0 && lst.done >= lst.total) add(la, 'is-done');
      mat.appendChild(la);
    }
    matWrap.appendChild(mat);
    rail.appendChild(matWrap);

    /* 既存の視覚要素を .kd-stage に格納（SCRIPT / STYLE / AUDIO は body 直下に維持） */
    var shell = d.createElement('div');
    shell.className = 'kd-shell';
    var stage = d.createElement('div');
    stage.className = 'kd-stage';

    Array.prototype.slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'AUDIO')) return;
      /* ブロックの間にある全角スペース・改行だけの文字（1 行分の空白になる）は捨てる */
      if (n.nodeType === 3 && !n.nodeValue.replace(/[\s\u3000\u00a0]+/g, '')) { b.removeChild(n); return; }
      stage.appendChild(n);
    });

    shell.appendChild(rail);
    shell.appendChild(stage);
    b.insertBefore(shell, b.firstChild);

    /* 横はみ出し保護（ステージ幅基準） */
    var wrapWide = function () {
      var maxW = stage.clientWidth || b.clientWidth;
      $all('table', stage).forEach(function (x) {
        if (x.id === 'title' || x.closest('.ui-scroll')) return;
        if (x.scrollWidth > maxW + 4) {
          var w = d.createElement('div');
          w.className = 'ui-scroll';
          x.parentNode.insertBefore(w, x);
          w.appendChild(x);
        }
      });
    };
    wrapWide();
    var wrapTimer = 0;
    var wrapLater = function () { clearTimeout(wrapTimer); wrapTimer = setTimeout(wrapWide, 150); };
    d.addEventListener('kd:viewchange', wrapLater);
    window.addEventListener('resize', wrapLater);
  }

  $all('.ui-hero img, .ui-card img').forEach(hideBroken);
})();
