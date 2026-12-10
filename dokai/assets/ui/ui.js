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

  function $all(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function txt(el) { return (el ? (el.textContent || '') : '').replace(/[\s\u3000\u00a0]+/g, ''); }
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
    } else {
      tot = targetSite === 'dokai' ? 28 : (targetLesson <= 7 ? 35 : 31);
    }
    return { done: tot ? Math.min(done, tot) : done, total: tot };
  }

  if (SITE && lessonNum >= 1 && lessonNum <= 14) {
    try {
      localStorage.setItem('kd-last', JSON.stringify({
        site: SITE,
        lesson: lessonNum,
        zh: lessonZhTitle
      }));
    } catch (e) { }
  }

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
        '<div><span class="kd-kicker">復習ノート</span><h3>間違えた問題（' + list.length + ' ページ）</h3></div>' +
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
        a.querySelector('b').textContent = it.title;
        a.querySelector('small').textContent = it.snippet || 'タップして問題を開く';
        ul.appendChild(a);
      });
    }

    overlay.appendChild(box);
    b.appendChild(overlay);
    box.querySelector('.kd-modal-close').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
  }

  /* ========================================================================
     0. ROOT PORTAL (index.html — 非対称モノグラフ＋布装ハードカバー二巻組)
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

      var mono = d.createElement('div');
      mono.className = 'kd-monograph';

      /* Left Editorial Column */
      var left = d.createElement('section');
      left.className = 'kd-mono-left';

      var top = d.createElement('div');
      top.className = 'kd-mono-top';
      top.innerHTML =
        '<div style="display:flex;align-items:center;gap:12px">' +
          '<span class="kd-hanko" aria-hidden="true">語</span>' +
          '<div class="kd-mono-univ">愛知淑徳大学<br>初級中国語</div>' +
        '</div>' +
        '<div class="kd-mono-tategaki" aria-hidden="true">初級会話・読解 全二十八課</div>';

      var heroBox = d.createElement('div');
      heroBox.className = 'kd-mono-hero';
      var lead = d.createElement('p');
      lead.className = 'kd-mono-lead';
      lead.textContent = '音声点読つきの会話・読解本文、新出語彙帳、文法解説から全854問のインタラクティブ演習までを一冊の手帖のように統合。';
      heroBox.appendChild(h1El);
      heroBox.appendChild(lead);

      var ledger = d.createElement('div');
      ledger.className = 'kd-ledger';
      ledger.innerHTML =
        '<div class="kd-ledger-row">' +
          '<span class="kd-ledger-lbl">総合達成度</span>' +
          '<span class="kd-ledger-num">' + totalDone + ' <small>/ ' + totalAll + ' 問 (' + totalPct + '%)</small></span>' +
        '</div>' +
        '<span class="kd-bar" style="background:var(--surface-subtle);height:6px"><i style="width:' + totalPct + '%;background:var(--ink)"></i></span>';

      try {
        var last = JSON.parse(localStorage.getItem('kd-last') || 'null');
        if (last && (last.site === 'kaiwa' || last.site === 'dokai') && last.lesson >= 1 && last.lesson <= 14) {
          var resumeEl = d.createElement('a');
          resumeEl.className = 'kd-resume';
          resumeEl.href = last.site + '/' + last.lesson + 'k/' + last.lesson + 'k.html';
          var sLabel = last.site === 'dokai' ? '初級中国語読解' : '初級中国語会話';
          resumeEl.innerHTML =
            '<span>' +
              '<span class="kd-resume-tag">前回の続き</span>' +
              '<span class="kd-resume-title"></span>' +
            '</span>' +
            '<span class="kd-resume-cta">再開 →</span>';
          resumeEl.querySelector('.kd-resume-title').textContent =
            sLabel + '　第' + last.lesson + '課' + (last.zh ? '「' + last.zh + '」' : '');
          ledger.appendChild(resumeEl);
        }
      } catch (e) { }

      /* 単語ガチャ・スタジオチケット */
      var gs = gachaSummary();
      var gachaCard = d.createElement('a');
      gachaCard.className = 'kd-gacha-ticket';
      gachaCard.href = 'hanzi-gacha/index.html';
      gachaCard.innerHTML =
        '<span class="kd-gt-seal" aria-hidden="true">扭</span>' +
        '<span class="kd-gt-body">' +
          '<span class="kd-gt-kicker">単語ガチャ＆図鑑</span>' +
          '<span class="kd-gt-title">漢字カプセル堂・全' + gs.total + '語</span>' +
          '<span class="kd-gt-meta">🪙 <b>' + gs.coins + '</b> コイン ・ 図鑑 <b>' + gs.owned + '</b>/' + gs.total + '</span>' +
        '</span>' +
        '<span class="kd-gt-cta">回す →</span>';
      ledger.appendChild(gachaCard);

      var portalMistakes = collectMistakes('');
      if (portalMistakes.length) {
        var mBtn = d.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'kd-mistake-trigger';
        mBtn.innerHTML = '<span>📌 復習ノート（間違えた問題 ' + portalMistakes.length + ' 件）</span><span>一覧を開く →</span>';
        mBtn.addEventListener('click', function () { openMistakeDrawer(''); });
        ledger.appendChild(mBtn);
      }

      left.appendChild(top);
      left.appendChild(heroBox);

      /* Right Hardcover Volumes */
      var vols = d.createElement('div');
      vols.className = 'kd-volumes';

      [
        { el: kLink, key: 'kaiwa', st: kSt, tag: '会話', stamp: '全14課', glyph: '話' },
        { el: dLink, key: 'dokai', st: dSt, tag: '読解', stamp: '全14課', glyph: '読' }
      ].forEach(function (cfg) {
        var a = cfg.el;
        var sp = a.querySelector('span');
        var subText = sp ? trimTxt(sp) : '';
        if (sp) sp.remove();
        var mainTitle = trimTxt(a);
        a.textContent = '';
        add(a, 'kd-vol');
        add(a, 'kd-vol--' + cfg.key);
        var pct = cfg.st.total ? Math.round(100 * cfg.st.done / cfg.st.total) : 0;

        a.innerHTML =
          '<span class="kd-vol-glyph" aria-hidden="true">' + cfg.glyph + '</span>' +
          '<div class="kd-vol-top">' +
            '<span class="kd-vol-tag">' + cfg.tag + '</span>' +
            '<span class="kd-vol-stamp">' + cfg.stamp + '</span>' +
          '</div>' +
          '<div class="kd-vol-mid">' +
            '<div class="kd-vol-title"></div>' +
            '<span class="kd-vol-sub"></span>' +
          '</div>' +
          '<div class="kd-vol-foot">' +
            '<span class="kd-vol-meter">' +
              '<span class="kd-vol-meter-txt">進捗 ' + cfg.st.done + ' / ' + cfg.st.total + ' 問（' + pct + '%）</span>' +
              '<span class="kd-vol-track"><i style="width:' + pct + '%"></i></span>' +
            '</span>' +
            '<span class="kd-vol-enter">開く →</span>' +
          '</div>';
        a.querySelector('.kd-vol-title').textContent = mainTitle;
        a.querySelector('.kd-vol-sub').textContent = subText;
        vols.appendChild(a);
      });

      mono.appendChild(left);
      mono.appendChild(vols);
      // Handbook preview: the course choices precede the existing ledger in DOM order.
      mono.appendChild(ledger);
      if (lead) lead.textContent = 'まずはコースと課を選んでください。';
      [
        [kLink, '会話'],
        [dLink, '読解']
      ].forEach(function (item) {
        var tag = item[0].querySelector('.kd-vol-tag');
        var stamp = item[0].querySelector('.kd-vol-stamp');
        if (tag) tag.textContent = item[1];
        if (stamp) stamp.textContent = '全14課';
      });
      var reviewKicker = gachaCard.querySelector('.kd-gt-kicker');
      var reviewTitle = gachaCard.querySelector('.kd-gt-title');
      if (reviewKicker) reviewKicker.textContent = '授業のあとの復習';
      if (reviewTitle) reviewTitle.textContent = '単語ガチャで復習する';
      mainEl.appendChild(mono);
    }
    return;
  }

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
          '<button type="button" class="kd-popt" data-popt="loop" aria-pressed="false" title="1文または全文を繰り返し再生">🔁 リピート</button>' +
          '<button type="button" class="kd-popt" data-popt="shadow" aria-pressed="false" title="1文ごとに発音練習の間を空ける">🗣 シャドー</button>' +
          (type === 'vocab' ? '<button type="button" class="kd-popt kd-popt--deck" id="kdDeckToggle" aria-pressed="false">🃏 暗記カード</button>' : '');
        subTr.appendChild(subTd);
        (titleTbl.querySelector('tbody') || titleTbl).appendChild(subTr);

        var rateBtn = subTd.querySelector('[data-popt="rate"]');
        var loopBtn = subTd.querySelector('[data-popt="loop"]');
        var shadBtn = subTd.querySelector('[data-popt="shadow"]');
        var syncPOpts = function () {
          var o = window.KDPlayer.opts();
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
      var hint = d.createElement('div');
      hint.className = 'kd-reader-hint';
      hint.textContent = '▶ 各行をタップするとネイティブ音声を再生します';
      tables[0].parentNode.insertBefore(hint, tables[0]);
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
            '<span class="kd-fc-front"><b lang="zh-CN"></b><small>タップでピンイン・意味を表示 🔊</small></span>' +
            '<span class="kd-fc-back" hidden><b lang="zh-CN"></b><i lang="zh-Latn"></i><em></em></span>' +
          '</button>' +
          '<div class="kd-fc-controls">' +
            '<button type="button" class="kd-fc-btn" data-fc="prev">← 前</button>' +
            '<button type="button" class="kd-fc-btn" data-fc="sound">🔊 音声</button>' +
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
          deckToggle.textContent = on ? '📋 一覧表に戻す' : '🃏 暗記カード';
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

    Array.prototype.slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'AUDIO')) return;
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
      '<span class="ui-hero-wm" aria-hidden="true">題</span>' +
      '<div class="kd-kicker">宿題（練習問題）</div>' +
      '<h2></h2>' +
      (lStat.total
        ? '<div class="kd-hero-meter"><span class="kd-bar"><i style="width:' + lPct + '%"></i></span><span>' + lStat.done + ' / ' + lStat.total + ' 問 正解</span></div>'
        : '');
    hwHead.querySelector('h2').textContent = (lessonFullTitle || '練習問題') + '　演習セット';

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
      (allClear ? '🎰 ご褒美に単語ガチャを回す' : '🎰 単語ガチャで復習する') + '（🪙 ' + gachaSummary().coins + '）</a>';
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
        stepLinks.forEach(function (sl) {
          var pKey = dir + setKey + '-' + sl.n + '.html';
          sl.el.classList.toggle('is-done', !!(allProg[pKey] && allProg[pKey].length));
        });
      };
      upd();
      d.addEventListener('kd:progress', upd);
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

      $all('tr', qTable).forEach(function (tr) {
        var tds = $all('td', tr);
        if (tds.length === 1 && !tds[0].querySelector('input,select,a,label')) {
          var t = trimTxt(tds[0]);
          if (/^A[\s\u3000.]*[^\s]+.*B[\s\u3000.]*[^\s]+/.test(t)) add(tds[0], 'kd-wordbank');
        }
      });

      /* 単一 <select> 選択問題：選択肢セル1タップ連動 */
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
        '<span class="ui-hero-wm" aria-hidden="true">' + (lessonNum ? pad2(lessonNum) : '') + '</span>' +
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
      cards.forEach(function (c, i) {
        var a = d.createElement('a');
        a.className = 'ui-card' + (c.t === '宿題' ? ' kd-card--featured' : '');
        a.href = c.href;
        var progHtml = '';
        if (c.t === '宿題' && hubStat.total) {
          progHtml = '<span class="kd-card-prog">' +
            (hubStat.done >= hubStat.total ? '✓ 全' + hubStat.total + '問 完了' : '進捗 ' + hubStat.done + ' / ' + hubStat.total + ' 問 →') +
          '</span>';
        }
        a.innerHTML =
          '<span class="kd-card-top">' +
            '<span class="kd-card-icon">' + (ICONS[c.t] || '') + '</span>' +
            '<span class="kd-card-step">0' + (i + 1) + '</span>' +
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
      links.innerHTML =
        '<a class="ui-btn ui-btn--back" href="' + back + '">全14課の一覧へ</a>' +
        '<a class="ui-btn kd-btn--gacha" href="../../hanzi-gacha/index.html?site=' + SITE + (lessonNum ? '&lesson=' + lessonNum : '') + '">🎰 この課の単語ガチャ（🪙 ' + gachaSummary().coins + '）</a>';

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
      links2.innerHTML =
        '<a class="ui-btn ui-btn--back" href="../index.html">トップへ</a>' +
        '<a class="ui-btn kd-btn--gacha" href="../hanzi-gacha/index.html?site=' + SITE + '">🎰 単語ガチャ＆図鑑（🪙 ' + gachaSummary().coins + '）</a>';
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
        '<span class="kd-rail-course">' + courseName + '</span>' +
      '</a>' +
      '<div class="kd-rail-actions">' +
        '<a class="kd-rail-pill" href="' + portalHref + '">トップ</a>' +
        '<a class="kd-rail-pill" href="' + switchHref + '">' + (SITE === 'dokai' ? '⇄ 会話' : '⇄ 読解') + '</a>' +
        '<button type="button" class="kd-rail-pill kd-rail-toggle-lessons" aria-expanded="false">全14課 ▾</button>' +
      '</div>';
    rail.appendChild(rHead);

    var toggleBtn = rHead.querySelector('.kd-rail-toggle-lessons');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var open = rail.classList.toggle('is-open');
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggleBtn.textContent = open ? '閉じる ▴' : '全14課 ▾';
      });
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
      else if (type === 'hwmenu' || type === 'exercise' || type === 'done' || isPoem) activeMod = 'hw';

      var mods = d.createElement('nav');
      mods.className = 'kd-rail-mods';
      mods.setAttribute('aria-label', '課内メニュー');
      [
        ['reader', '01', '本文', '-h-1.html'],
        ['vocab', '02', '単語', '-t1-1.html'],
        ['grammar', '03', '文法', '-p.html'],
        ['hw', '04', '宿題', '-l.html']
      ].forEach(function (it) {
        var a = d.createElement('a');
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
    var mCount = collectMistakes(rootPrefix).length;
    toolsRow.innerHTML =
      '<a class="kd-rail-gacha" href="' + gachaHref + '">' +
        '<span class="kd-rg-lbl">🎰 単語ガチャ</span>' +
        '<span class="kd-rg-coin" id="kdRailCoin">🪙 ' + gsNow.coins + '</span>' +
      '</a>' +
      '<button type="button" class="kd-rail-miss" id="kdRailMiss"' + (mCount ? '' : ' hidden') + '>' +
        '<span>📌 復習</span><b id="kdRailMissCnt">' + mCount + '</b>' +
      '</button>';
    rail.appendChild(toolsRow);

    var missTrigger = toolsRow.querySelector('#kdRailMiss');
    if (missTrigger) {
      missTrigger.addEventListener('click', function () { openMistakeDrawer(rootPrefix); });
    }
    d.addEventListener('kd:gachacoin', function () {
      var cEl = d.getElementById('kdRailCoin');
      if (cEl) {
        cEl.textContent = '🪙 ' + gachaSummary().coins;
        cEl.classList.remove('is-bump');
        void cEl.offsetWidth;
        cEl.classList.add('is-bump');
      }
    });
    d.addEventListener('kd:mistakes', function () {
      var cnt = collectMistakes(rootPrefix).length;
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
    matWrap.innerHTML = '<div class="kd-rail-matrix-lbl"><span>課を選ぶ</span><span>第1〜14課</span></div>';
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
