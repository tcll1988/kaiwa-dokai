/* ==========================================================================
   ui.js — 共通UIデザインシステム補助スクリプト（プログレッシブ・エンハンスメント）
   再生（assets/js/player.js）・採点（assets/js/quiz.js）のロジックには一切触れず、
   全1,315ページに一貫した東アジア語学書エディトリアルUIを適用する。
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

  function $all(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function txt(el) { return (el ? (el.textContent || '') : '').replace(/[\s\u3000\u00a0]+/g, ''); }
  function trimTxt(el) { return (el ? (el.textContent || '') : '').replace(/[\s\u3000\u00a0]+/g, ' ').trim(); }
  function add(el, c) { if (el) el.classList.add(c); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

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

  /* ---- 学習履歴・進捗集計（localStorage） ---- */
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

  /* サイト横断・課別の進捗集計（URL階層に依存しない末尾マッチ） */
  var TOTAL_SITE_Q = { kaiwa: 462, dokai: 392 };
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
    } else if (!targetLesson) {
      tot = TOTAL_SITE_Q[targetSite] || 0;
    }
    return { done: tot ? Math.min(done, tot) : done, total: tot };
  }

  /* 最近開いた課を記録（トップポータルの「前回の続き」用） */
  if (SITE && lessonNum >= 1 && lessonNum <= 14) {
    try {
      localStorage.setItem('kd-last', JSON.stringify({
        site: SITE,
        lesson: lessonNum,
        zh: lessonZhTitle
      }));
    } catch (e) { }
  }

  /* ========================================================================
     0. トップポータル（index.html）のエンハンス
     ======================================================================== */
  if (type === 'portal') {
    var mainEl = d.querySelector('main');
    var h1El = mainEl && mainEl.querySelector('h1');
    var kLink = mainEl && mainEl.querySelector('a[href*="kaiwa/k1.html"]');
    var dLink = mainEl && mainEl.querySelector('a[href*="dokai/d1.html"]');
    if (mainEl && h1El && kLink && dLink) {
      var head = d.createElement('header');
      head.className = 'kd-portal-head';
      var kicker = d.createElement('div');
      kicker.className = 'kd-portal-kicker';
      kicker.innerHTML = '<span class="kd-seal-dot" aria-hidden="true">語</span><span>愛知淑徳大学 ・ 中国語学習ポータル</span>';
      var lead = d.createElement('p');
      lead.className = 'kd-portal-lead';
      lead.textContent = '音声つきの本文・新出単語・文法解説から自動採点の練習問題まで、課ごとに体系よく学べます。';
      head.appendChild(kicker);
      head.appendChild(h1El);
      head.appendChild(lead);

      var resumeEl = null;
      try {
        var last = JSON.parse(localStorage.getItem('kd-last') || 'null');
        if (last && (last.site === 'kaiwa' || last.site === 'dokai') && last.lesson >= 1 && last.lesson <= 14) {
          resumeEl = d.createElement('a');
          resumeEl.className = 'kd-resume';
          resumeEl.href = last.site + '/' + last.lesson + 'k/' + last.lesson + 'k.html';
          var sLabel = last.site === 'dokai' ? '中国語読解' : '初級中国語会話';
          resumeEl.innerHTML =
            '<span class="kd-resume-meta">' +
              '<span class="kd-resume-tag">前回の続きから学習</span>' +
              '<span class="kd-resume-title"></span>' +
            '</span>' +
            '<span class="kd-resume-cta">再開する ›</span>';
          resumeEl.querySelector('.kd-resume-title').textContent =
            sLabel + '　第' + last.lesson + '課' + (last.zh ? '「' + last.zh + '」' : '');
        }
      } catch (e) { }

      var grid = d.createElement('div');
      grid.className = 'kd-folio-grid';

      [
        { el: kLink, key: 'kaiwa', kanji: '話', badge: 'SPOKEN CHINESE ・ 会話篇', go: '会話の課一覧へ →' },
        { el: dLink, key: 'dokai', kanji: '読', badge: 'READING & GRAMMAR ・ 読解篇', go: '読解の課一覧へ →' }
      ].forEach(function (cfg) {
        var a = cfg.el;
        var sp = a.querySelector('span');
        var subText = sp ? trimTxt(sp) : '';
        if (sp) sp.remove();
        var mainTitle = trimTxt(a);
        a.textContent = '';
        add(a, 'kd-folio');
        add(a, 'kd-folio--' + cfg.key);

        var st = calcSiteProgress(cfg.key, 0);
        var pct = st.total ? Math.round(100 * st.done / st.total) : 0;

        a.innerHTML =
          '<span class="kd-folio-kanji" aria-hidden="true">' + cfg.kanji + '</span>' +
          '<div>' +
            '<span class="kd-folio-badge">' + cfg.badge + '</span>' +
            '<div class="kd-folio-title"></div>' +
            '<span class="kd-folio-sub"></span>' +
          '</div>' +
          '<div class="kd-folio-foot">' +
            '<span class="kd-folio-prog">' +
              '<span class="kd-folio-prog-txt">演習達成 ' + st.done + ' / ' + st.total + ' 問（' + pct + '%）</span>' +
              '<span class="kd-folio-bar"><i style="width:' + pct + '%"></i></span>' +
            '</span>' +
            '<span class="kd-folio-go">' + cfg.go + '</span>' +
          '</div>';
        a.querySelector('.kd-folio-title').textContent = mainTitle;
        a.querySelector('.kd-folio-sub').textContent = subText;
        grid.appendChild(a);
      });

      var foot = d.createElement('footer');
      foot.className = 'kd-portal-foot';
      foot.textContent = '学習の進捗はお使いのブラウザに自動保存されます。';

      mainEl.insertBefore(head, mainEl.firstChild);
      if (resumeEl) mainEl.appendChild(resumeEl);
      mainEl.appendChild(grid);
      mainEl.appendChild(foot);
    }
    return;
  }

  /* ========================================================================
     1. 共通コンテキスト・マストヘッド（パンくず＋セクション切替タブ）
     ======================================================================== */
  var courseName = SITE === 'dokai' ? '中国語読解' : '初級中国語会話';
  var courseShort = SITE === 'dokai' ? '読解' : '会話';
  var sealChar = SITE === 'dokai' ? '読' : '話';

  function buildTopbar() {
    if (!SITE) return null;
    var bar = d.createElement('nav');
    bar.className = 'kd-topbar';
    bar.setAttribute('aria-label', 'サイトナビゲーション');

    var crumbs = d.createElement('div');
    crumbs.className = 'kd-crumbs';

    var dot = d.createElement('span');
    dot.className = 'kd-seal-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.textContent = sealChar;
    crumbs.appendChild(dot);

    function appendCrumbLink(label, href) {
      var a = d.createElement('a');
      a.href = href;
      a.textContent = label;
      crumbs.appendChild(a);
    }
    function appendSep() {
      var s = d.createElement('span');
      s.className = 'kd-crumb-sep';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = '/';
      crumbs.appendChild(s);
    }
    function appendCur(label, zh) {
      var c = d.createElement('span');
      c.className = 'kd-crumb-cur';
      if (zh) c.setAttribute('lang', 'zh-CN');
      c.textContent = label;
      crumbs.appendChild(c);
    }

    bar.appendChild(crumbs);

    if (type === 'index') {
      appendCrumbLink('トップ', '../index.html');
      appendSep();
      appendCur(courseName, false);
      var sw = d.createElement('a');
      sw.className = 'kd-switch-link';
      sw.href = SITE === 'dokai' ? '../kaiwa/k1.html' : '../dokai/d1.html';
      sw.textContent = (SITE === 'dokai' ? '会話篇へ' : '読解篇へ') + ' ⇄';
      bar.appendChild(sw);
    } else if (type === 'hub' && lessonNum) {
      appendCrumbLink('トップ', '../../index.html');
      appendSep();
      appendCrumbLink(courseShort, SITE === 'dokai' ? '../d1.html' : '../k1.html');
      appendSep();
      appendCur('第' + lessonNum + '課', false);

      var adj = d.createElement('div');
      adj.className = 'kd-tabs';
      if (lessonNum > 1) {
        var pv = d.createElement('a');
        pv.href = '../' + (lessonNum - 1) + 'k/' + (lessonNum - 1) + 'k.html';
        pv.textContent = '‹ 第' + (lessonNum - 1) + '課';
        adj.appendChild(pv);
      }
      if (lessonNum < 14) {
        var nx = d.createElement('a');
        nx.href = '../' + (lessonNum + 1) + 'k/' + (lessonNum + 1) + 'k.html';
        nx.textContent = '第' + (lessonNum + 1) + '課 ›';
        adj.appendChild(nx);
      }
      bar.appendChild(adj);
    } else if (lessonNum) {
      /* Depth 5: <site>/<N>k/homework/<site>/<file>.html */
      appendCrumbLink(courseShort, SITE === 'dokai' ? '../../../d1.html' : '../../../k1.html');
      appendSep();
      appendCrumbLink('第' + lessonNum + '課' + (lessonZhTitle ? ' ' + lessonZhTitle : ''), '../../' + lessonNum + 'k.html');

      var activeTab = 'hw';
      if (type === 'reader' && !isPoem) activeTab = 'reader';
      else if (type === 'vocab') activeTab = 'vocab';
      else if (type === 'grammar-list' || type === 'grammar') activeTab = 'grammar';

      var tabs = d.createElement('div');
      tabs.className = 'kd-tabs';
      [
        ['reader', '本文', lessonNum + 'k-h-1.html'],
        ['vocab', '単語', lessonNum + 'k-t1-1.html'],
        ['grammar', '文法', lessonNum + 'k-p.html'],
        ['hw', '宿題', lessonNum + 'k-l.html']
      ].forEach(function (t) {
        var a = d.createElement('a');
        a.href = t[2];
        a.textContent = t[1];
        if (t[0] === activeTab) {
          add(a, 'is-active');
          a.setAttribute('aria-current', 'page');
        }
        tabs.appendChild(a);
      });
      bar.appendChild(tabs);
    }
    return bar;
  }

  /* ---- 中国語の行に lang=zh（端末の中国語フォントで表示） ---- */
  $all('lable[id$="_ch"], lable[id$="_py"]').forEach(function (el) {
    el.setAttribute('lang', /_py$/.test(el.id) ? 'zh-Latn' : 'zh-CN');
  });
  $all('table[border="1"] td').forEach(function (td) {
    if (/[\u4e00-\u9fff]/.test(td.textContent) && !/[\u3040-\u30ff]/.test(td.textContent)) {
      td.setAttribute('lang', 'zh-CN');
    }
  });

  /* ---- タップで再生できる行をキーボードでも操作可能に ---- */
  $all('lable[onclick]').forEach(function (el) {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    });
  });

  /* ---- 本文・単語の表をカード化＆連携 ---- */
  if (type === 'reader' || type === 'vocab') {
    var titleTbl = d.getElementById('title');
    var tables = $all('table').filter(function (x) { return x !== titleTbl && x.querySelector('lable[onclick]'); });
    tables.forEach(function (x) { add(x, 'ui-text'); });

    /* 同一プレフィックス行（中・ピンイン・日）のクロスホバー ＋ 行頭・行末の不要な全角空白を整形 */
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
      /* 会話パート番号（単独の 1 / 2 等）をバッジ化 */
      $all('td', tables[0]).forEach(function (td) {
        if (!td.children.length && /^[1-9]$/.test(txt(td))) {
          var num = txt(td);
          add(td, 'kd-scene-badge');
          td.innerHTML = '<span>SCENE ' + pad2(parseInt(num, 10)) + '</span>';
        }
      });
      var hint = d.createElement('div');
      hint.className = 'kd-reader-hint';
      hint.textContent = '♪ 文をタップするとその文の音声を再生します';
      tables[0].parentNode.insertBefore(hint, tables[0]);
    }

    if (type === 'vocab' && tables[0]) {
      var rowCh = d.getElementById('ch_1') || tables[0].querySelector('tr');
      if (rowCh && !tables[0].querySelector('.kd-vocab-head')) {
        var theadTr = d.createElement('tr');
        theadTr.className = 'kd-vocab-head';
        theadTr.innerHTML =
          '<th data-col="ch">中国語</th>' +
          '<th data-col="py">ピンイン</th>' +
          '<th data-col="jp">日本語・意味</th>';
        rowCh.parentNode.insertBefore(theadTr, rowCh);

        var syncVocabHead = function () {
          ['ch', 'py', 'jp'].forEach(function (col) {
            var td = d.getElementById('td_' + col);
            var th = theadTr.querySelector('th[data-col="' + col + '"]');
            if (td && th) th.style.display = td.style.display;
          });
        };
        syncVocabHead();
        d.addEventListener('kd:viewchange', syncVocabHead);
        if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', syncVocabHead);
        else setTimeout(syncVocabHead, 0);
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
    /* 完了ページ（-l-o.html）の文中の「戻る」は段落全体を壊さない */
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

  /* ---- 横にはみ出す表はスクロール枠へ ---- */
  function wrapWide() {
    $all('table').forEach(function (x) {
      if (x.id === 'title' || x.closest('.ui-scroll')) return;
      if (x.scrollWidth > b.clientWidth + 4) {
        var w = d.createElement('div');
        w.className = 'ui-scroll';
        x.parentNode.insertBefore(w, x);
        w.appendChild(x);
      }
    });
  }
  wrapWide();
  var wrapTimer = 0;
  function wrapLater() { clearTimeout(wrapTimer); wrapTimer = setTimeout(wrapWide, 150); }
  d.addEventListener('kd:viewchange', wrapLater);
  window.addEventListener('resize', wrapLater);

  /* ========================================================================
     2. 文法一覧（-p.html）・文法詳細（-Mp.html）の整形
     ======================================================================== */
  if (type === 'grammar-list') {
    var gHead = d.createElement('header');
    gHead.className = 'kd-section-head';
    gHead.innerHTML = '<div class="kd-kicker">GRAMMAR POINTS ・ 文法ポイント</div><h2></h2>';
    gHead.querySelector('h2').textContent = lessonFullTitle ? lessonFullTitle + ' のポイント' : '文法ポイント';

    var gTable = d.querySelector('table');
    var legacyH1s = $all('body > h1');
    legacyH1s.forEach(function (h) {
      if (!h.querySelector('a')) add(h, 'ui-legacy-hidden');
    });
    /* 上部に置かれていた「戻る」を下部ナビへ移動（要素はそのまま保持） */
    var backRow = legacyH1s.filter(function (h) { return h.querySelector('a'); })[0];
    if (gTable) {
      gTable.parentNode.insertBefore(gHead, gTable);
      if (backRow) gTable.parentNode.insertBefore(backRow, gTable.nextSibling);
    }
  }

  if (type === 'grammar') {
    var sheet = d.createElement('main');
    sheet.className = 'kd-grammar-sheet';
    var pm = file.match(/-(\d+)p\.html$/);
    if (pm) {
      var gk = d.createElement('div');
      gk.style.cssText = 'font-size:.78rem;font-weight:700;letter-spacing:.08em;color:var(--accent);margin-bottom:4px';
      gk.textContent = (lessonFullTitle ? lessonFullTitle + ' ・ ' : '') + '文法解説 POINT ' + pad2(parseInt(pm[1], 10));
      sheet.appendChild(gk);
    }
    Array.prototype.slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && (n.tagName === 'SCRIPT' || n.tagName === 'STYLE')) return;
      sheet.appendChild(n);
    });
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
      '<div class="kd-kicker">EXERCISES ・ 宿題メニュー</div>' +
      '<h2></h2>' +
      (lStat.total
        ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + lPct + '%"></i></span><span>' + lStat.done + ' / ' + lStat.total + ' 問 正解</span></div>'
        : '');
    hwHead.querySelector('h2').textContent = (lessonFullTitle || '練習問題') + '　問題一覧';

    var menuTbl = $all('table')[1] || d.querySelector('table');
    if (menuTbl) menuTbl.parentNode.insertBefore(hwHead, menuTbl);

    var idxCounter = 0;
    $all('a').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var m = href.match(/^(\d+k-l\d*)-1\.html$/);
      if (!m || a.classList.contains('ui-btn')) return;
      idxCounter += 1;
      var badge = d.createElement('span');
      badge.className = 'kd-hw-idx';
      badge.textContent = pad2(idxCounter);
      a.insertBefore(badge, a.firstChild);

      if (SETS[m[1]]) {
        var total = SETS[m[1]][1];
        var done = Math.min(setDone(dirOf(href), m[1]), total);
        var meta = d.createElement('span');
        meta.className = 'kd-hw-meta';
        meta.textContent = '全' + total + '問';
        a.appendChild(meta);

        var sp = d.createElement('span');
        sp.className = 'kd-prog' + (done >= total ? ' kd-prog--done' : '');
        sp.textContent = done + ' / ' + total;
        sp.setAttribute('aria-label', '正解 ' + done + ' / ' + total);
        a.appendChild(sp);
      } else if (/^\d+k-l-1\.html$/.test(href)) {
        var rMeta = d.createElement('span');
        rMeta.className = 'kd-prog';
        rMeta.textContent = '朗読練習';
        a.appendChild(rMeta);
      }
    });
  }

  if (type === 'done') {
    var dStat = lessonNum ? calcSiteProgress(SITE, lessonNum) : { done: 0, total: 0 };
    var doneCard = d.createElement('main');
    doneCard.className = 'kd-done-card';
    doneCard.innerHTML =
      '<div class="kd-done-seal" aria-hidden="true">完</div>' +
      '<h2 class="kd-done-title">練習問題 お疲れさまでした</h2>' +
      '<p class="kd-done-sub">' +
        (lessonFullTitle ? lessonFullTitle + '　' : '') +
        (dStat.total ? '現在の正解数： ' + dStat.done + ' / ' + dStat.total + ' 問' : '') +
      '</p>';

    var allDoneTbls = $all('table');
    if (allDoneTbls[0]) add(allDoneTbls[0], 'ui-legacy-hidden');
    var contentTbl = allDoneTbls[1];
    if (contentTbl) {
      contentTbl.parentNode.insertBefore(doneCard, contentTbl);
      doneCard.appendChild(contentTbl);
    }
    $all('input[value="宿題提出"]').forEach(function (x) {
      var n = d.createElement('div');
      n.className = 'kd-mobile-note';
      n.textContent = '※ 提出用のExcelファイルはパソコンで開いてください';
      var host = x.closest('td,p,div') || x.parentNode;
      host.appendChild(n);
    });
  }

  /* ========================================================================
     4. 練習問題（854ページ）のスタジオUI・選択肢1タップ連動・インライン空欄対応
     ======================================================================== */
  if (type === 'exercise') {
    /* 進捗ピル */
    var em = file.match(/^(\d+k-l(\d*))-(\d+)\.html$/);
    if (em && SETS[em[1]]) {
      var pill = d.createElement('div');
      pill.className = 'kd-pill';
      var lab = d.createElement('span');
      lab.textContent = '問題' + em[2] + '（' + em[3] + ' / ' + SETS[em[1]][0] + '）';
      var dot = d.createElement('span');
      dot.className = 'kd-pill-ok';
      dot.setAttribute('aria-hidden', 'true');
      pill.appendChild(lab);
      pill.appendChild(dot);
      var bar = d.createElement('span');
      bar.className = 'kd-bar';
      bar.innerHTML = '<i></i>';
      pill.appendChild(bar);
      var upd = function () {
        var dir = location.pathname.replace(/[^\/]*$/, '');
        var tot = SETS[em[1]][1], dn = Math.min(setDone(decodeURIComponent(dir), em[1]), tot);
        bar.firstChild.style.width = Math.round(100 * dn / tot) + '%';
        bar.title = '正解 ' + dn + ' / ' + tot;
        var mine = progress()[decodeURIComponent(location.pathname)] || [];
        dot.textContent = mine.length && mine.length >= $all('[onclick^="doRight("]').length ? '✓ 正解済' : '';
      };
      upd();
      d.addEventListener('kd:progress', upd);
      b.insertBefore(pill, b.firstChild);
    }

    var qTable = d.querySelector('table[border="1"]');
    var confirmBtn = d.querySelector('input[value="確認"]');
    var hasBigKanji = !!(qTable && qTable.querySelector('font[size="15"]'));

    /* テキスト入力欄：文中インライン空欄 vs 発音短欄 vs 全幅欄の判別 + Enter送信 */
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

    /* ボタンセル・結果表示セル・長文読解セルの整形 */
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

      /* 語群（ワードバンク）行の装飾 */
      $all('tr', qTable).forEach(function (tr) {
        var tds = $all('td', tr);
        if (tds.length === 1 && !tds[0].querySelector('input,select,a,label')) {
          var t = trimTxt(tds[0]);
          if (/^A[\s\u3000.]*[^\s]+.*B[\s\u3000.]*[^\s]+/.test(t)) add(tds[0], 'kd-wordbank');
        }
      });

      /* 単一 <select> 選択問題：選択肢セルをタップしても選択できるように連動 */
      var sels = $all('select', qTable);
      if (sels.length === 1) {
        var sel = sels[0];
        var validKeys = {};
        Array.prototype.slice.call(sel.options).forEach(function (o) {
          var v = (o.value || '').trim();
          if (/^[A-F]$/.test(v)) validKeys[v] = 1;
        });

        var optCells = [];
        $all('tr', qTable).forEach(function (tr) {
          if (tr.querySelector('select,input,a,label')) return;
          var tds = $all('td', tr);
          /* パターン1: <td>A</td><td>内容</td>... */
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
              }
              return;
            }
          }
          /* パターン2: <td>A　kuài</td><td>B　huài</td> */
          if (tds.length >= 2) {
            var keysFound = [];
            for (var c = 0; c < tds.length; c++) {
              var mOpt = trimTxt(tds[c]).match(/^([A-F])(?:[\s\u3000.．、]|$)/);
              if (mOpt && validKeys[mOpt[1]]) keysFound.push(mOpt[1]);
            }
            if (keysFound.length === tds.length) {
              tds.forEach(function (td, idx) {
                add(td, 'kd-opt-card');
                td.setAttribute('data-opt', keysFound[idx]);
                optCells.push(td);
              });
            }
          }
        });

        if (optCells.length) {
          var syncSelected = function () {
            var cur = (sel.value || '').trim();
            optCells.forEach(function (c) {
              c.classList.toggle('kd-opt-active', c.getAttribute('data-opt') === cur);
            });
          };
          optCells.forEach(function (cell) {
            cell.addEventListener('click', function () {
              var k = cell.getAttribute('data-opt');
              if (!k) return;
              sel.value = k;
              try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
              syncSelected();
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
          sel.addEventListener('change', syncSelected);
          syncSelected();
        }
      }
    }
  }

  /* ========================================================================
     5. 課ハブ（Nk.html）・コース一覧（k1.html / d1.html）の生成
     ======================================================================== */
  var ICONS = {
    '本文': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"/><path d="M8 7h7M8 11h7M8 15h4"/></svg>',
    '単語': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M13 9h5M13 13h4"/></svg>',
    '文法': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h2M17 4h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-2"/><path d="M9 9h6M9 13h6M12 9v8"/></svg>',
    '宿題': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l2.5 2.5L17 8"/><rect x="3.5" y="3.5" width="17" height="17" rx="3"/></svg>'
  };

  if (type === 'hub') {
    var h1 = d.querySelector('h1');
    var title = h1 ? h1.textContent.replace(/[\s\u3000\u00a0]+/g, ' ').trim() : d.title;
    var m = title.match(/^(第\s*\S+?課)\s*(.*)$/);
    var items = [
      ['本文', '-h-1.html', SITE === 'dokai' ? '本文を読み・音声を聞く' : '会話・本文を聞く'],
      ['単語', '-t1-1.html', '新出単語・ピンイン・意味'],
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

      var hero = d.createElement('header');
      hero.className = 'ui-hero';
      hero.innerHTML =
        '<span class="ui-hero-wm" aria-hidden="true">' + (lessonNum ? pad2(lessonNum) : '') + '</span>' +
        '<div class="ui-eyebrow"></div>' +
        '<h1 class="ui-h" lang="zh-CN"></h1>' +
        '<div class="ui-sub">本文 → 単語 → 文法 → 宿題 の順にステップアップしましょう。</div>';
      hero.querySelector('.ui-eyebrow').textContent =
        (m ? m[1] : '') + (SITE === 'dokai' ? ' ・ 初級中国語 読解' : SITE === 'kaiwa' ? ' ・ 初級中国語 会話' : '');
      hero.querySelector('.ui-h').textContent = (m && m[2]) ? m[2] : title;

      var grid = d.createElement('nav');
      grid.className = 'ui-grid';
      grid.setAttribute('aria-label', '学習メニュー');
      cards.forEach(function (c, i) {
        var a = d.createElement('a');
        a.className = 'ui-card';
        a.href = c.href;
        var progHtml = '';
        if (c.t === '宿題' && hubStat.total) {
          progHtml = '<span class="kd-card-prog">' +
            (hubStat.done >= hubStat.total ? '✓ 全' + hubStat.total + '問 完了' : '進捗 ' + hubStat.done + ' / ' + hubStat.total + ' 問') +
          '</span>';
        }
        a.innerHTML =
          '<span class="kd-card-top">' +
            '<span class="kd-card-icon">' + (ICONS[c.t] || '') + '</span>' +
            '<span class="kd-card-step">STEP 0' + (i + 1) + '</span>' +
          '</span>' +
          '<span class="ui-card-t"></span>' +
          '<span class="ui-card-s"></span>' +
          progHtml;
        a.querySelector('.ui-card-t').textContent = c.t;
        a.querySelector('.ui-card-s').textContent = c.s;
        grid.appendChild(a);
      });

      var links = d.createElement('div');
      links.className = 'ui-links';
      links.innerHTML = '<a class="ui-btn ui-btn--back" href="' + back + '">課の一覧へ戻る</a>';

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
        '<span class="ui-hero-wm" aria-hidden="true">' + sealChar + '</span>' +
        '<div class="ui-eyebrow">愛知淑徳大学 ・ 全14課カリキュラム</div>' +
        '<h1 class="ui-h"></h1>' +
        '<div class="ui-sub">課を選んで、本文 → 単語 → 文法 → 宿題 の順に進めましょう。</div>' +
        (allStat.total
          ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + allPct + '%"></i></span><span>演習達成 ' + allStat.done + ' / ' + allStat.total + ' 問</span></div>'
          : '');
      hero2.querySelector('.ui-h').textContent = d.title;

      var g = d.createElement('nav');
      g.className = 'ui-grid ui-lessons';
      g.setAttribute('aria-label', '課の一覧');
      list.forEach(function (h) {
        var n = parseInt(h, 10), t = TITLES[n] || '';
        var ls = calcSiteProgress(SITE, n);
        var isComp = ls.total > 0 && ls.done >= ls.total;
        var a = d.createElement('a');
        a.className = 'ui-card ui-lesson' + (isComp ? ' is-complete' : '');
        a.href = h;
        var statBadge = '';
        if (ls.done > 0 && ls.total > 0) {
          statBadge = '<span class="kd-lesson-stat' + (isComp ? ' is-done' : '') + '">' +
            (isComp ? '✓ 完了' : ls.done + '/' + ls.total) +
          '</span>';
        }
        a.innerHTML =
          '<span class="ui-num">' + pad2(n) + '</span>' +
          '<span class="ui-lt"><small>第' + n + '課</small><b lang="zh-CN"></b></span>' +
          statBadge;
        a.querySelector('b').textContent = t.replace(/^第\s*\S+?課\s*/, '');
        g.appendChild(a);
      });

      var links2 = d.createElement('div');
      links2.className = 'ui-links';
      var how = d.querySelector('a[href$="-m.html"]');
      links2.innerHTML = '<a class="ui-btn ui-btn--back" href="../index.html">トップポータルへ</a>';
      if (how) links2.innerHTML += '<a class="ui-btn" href="' + how.getAttribute('href') + '">使い方</a>';

      $all('body > *').forEach(function (x) { if (x.tagName !== 'SCRIPT') add(x, 'ui-legacy-hidden'); });
      Array.prototype.slice.call(b.childNodes).forEach(function (n) { if (n.nodeType === 3) n.nodeValue = ''; });
      b.insertBefore(links2, b.firstChild);
      b.insertBefore(g, b.firstChild);
      b.insertBefore(hero2, b.firstChild);
    }
  }

  /* ---- 共通トップバーを最上部に挿入 ---- */
  var topbar = buildTopbar();
  if (topbar) b.insertBefore(topbar, b.firstChild);

  $all('.ui-hero img, .ui-card img').forEach(hideBroken);
})();
