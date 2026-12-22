/* ==========================================================================
   hanzi-gacha/gacha.js — 単語ガチャ · HANZI GACHA ATELIER
   会話・読解（全28課・832語）実音声＆例文連動カプセルコレクション＆クイズ
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.KD_GACHA_DATA || { titles: {}, cards: [] };
  var CARDS = DATA.cards || [];
  var TITLES = DATA.titles || { kaiwa: {}, dokai: {} };
  var byId = {};
  CARDS.forEach(function (c) { byId[c.id] = c; });

  var STORAGE_KEY = 'kd-gacha-v1';
  var PROG_KEY = 'kd-progress';
  var COST = 3;
  var MULTI_COUNT = 5;
  var PITY = 10;
  var PAGE_SIZE = 48;

  var RARITY = {
    N:   { code: 'N',   name: '普通・青磁', color: 'var(--r-n)',   hex: 'var(--r-n)', prob: 60, rank: 1 },
    R:   { code: 'R',   name: '希少・藍染', color: 'var(--r-r)',   hex: 'var(--r-r)', prob: 27, rank: 2 },
    SR:  { code: 'SR',  name: '特選・朱漆', color: 'var(--r-sr)',  hex: 'var(--r-sr)', prob: 10, rank: 3 },
    SSR: { code: 'SSR', name: '極上・金泥', color: 'var(--r-ssr)', hex: 'var(--r-ssr)', prob: 3,  rank: 4 }
  };
  var RARITY_ORDER = ['SSR', 'SR', 'R', 'N'];

  /* ---- 状態管理 & 宿題正解ボーナスの自動同期 ---- */
  function defaultState() {
    return {
      coins: 9,
      owned: {},
      right: {},
      pulls: 0,
      pity: 0,
      best: 0,
      recent: [],
      muted: false,
      hwCredited: {},
      rewardDay: '',
      rewarded: []
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        if (typeof raw.coins === 'number' && isFinite(raw.coins) && raw.coins >= 0) base.coins = Math.floor(raw.coins);
        if (raw.owned && typeof raw.owned === 'object') base.owned = raw.owned;
        if (raw.right && typeof raw.right === 'object') base.right = raw.right;
        if (typeof raw.pulls === 'number' && raw.pulls >= 0) base.pulls = Math.floor(raw.pulls);
        if (typeof raw.pity === 'number' && raw.pity >= 0) base.pity = Math.min(PITY - 1, Math.floor(raw.pity));
        if (typeof raw.best === 'number' && raw.best >= 0) base.best = Math.floor(raw.best);
        if (Array.isArray(raw.recent)) base.recent = raw.recent.slice(0, 12);
        base.muted = !!raw.muted;
        if (raw.hwCredited && typeof raw.hwCredited === 'object') base.hwCredited = raw.hwCredited;
        if (typeof raw.rewardDay === 'string') base.rewardDay = raw.rewardDay;
        if (Array.isArray(raw.rewarded)) base.rewarded = raw.rewarded;
      }
    } catch (_) { }
    return base;
  }

  var S = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (_) { }
  }

  function syncHomeworkCoins() {
    var bonus = 0;
    try {
      var prog = JSON.parse(localStorage.getItem(PROG_KEY) || 'null');
      if (prog && typeof prog === 'object') {
        Object.keys(prog).forEach(function (pageKey) {
          var arr = prog[pageKey];
          if (!Array.isArray(arr)) return;
          arr.forEach(function (qid) {
            var k = pageKey + '#' + qid;
            if (!S.hwCredited[k]) {
              S.hwCredited[k] = 1;
              bonus += 1;
            }
          });
        });
      }
    } catch (_) { }
    if (bonus > 0) {
      S.coins += bonus;
      saveState();
    }
    return bonus;
  }

  /* ---- DOM ヘルパー ---- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function normSearch(s) {
    var v = String(s == null ? '' : s).toLowerCase();
    if (v.normalize) v = v.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return v.replace(/[\s\u3000'’….]+/g, '');
  }

  /* ---- 声調判定 & ルビ描画 ---- */
  var TONES = ['āēīōūǖĀĒĪŌŪ', 'áéíóúǘÁÉÍÓÚ', 'ǎěǐǒǔǚǍĚǏǑǓ', 'àèìòùǜÀÈÌÒÙ'];
  function getTone(syl) {
    var s = String(syl || '');
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      for (var t = 0; t < 4; t++) {
        if (TONES[t].indexOf(ch) >= 0) return t + 1;
      }
    }
    return 5;
  }
  function renderRuby(card) {
    var pairs = card.ruby && card.ruby.length ? card.ruby : [[card.hanzi, card.pinyin]];
    return pairs.map(function (pair) {
      var hz = pair[0], py = pair[1] || '';
      var tone = getTone(py);
      return '<span class="ga-rb t' + tone + '"><b lang="zh-CN">' + esc(hz) + '</b><i>' + esc(py) + '</i></span>';
    }).join('');
  }
  function renderArt(card) {
    if (card.emoji) return '<span>' + esc(card.emoji) + '</span>';
    var ch = card.site === 'dokai' ? '読' : '話';
    return '<span class="ga-stamp" aria-hidden="true">' + ch + '</span>';
  }
  function masteryStars(card) {
    var xp = (S.owned[card.id] || 1) - 1 + (S.right[card.id] || 0);
    return xp >= 6 ? 3 : xp >= 2 ? 2 : 1;
  }
  function courseLabel(site) {
    return site === 'dokai' ? '中国語読解' : '初級会話';
  }
  function lessonTitleShort(site, n) {
    var full = (TITLES[site] && TITLES[site][String(n)]) || ('第' + n + '課');
    return full;
  }

  /* ---- トースト & 紙吹雪 ---- */
  var toastTimer = 0;
  function toast(msg) {
    var el = $('#gaToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'gaToast';
      el.className = 'ga-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function confetti(count) {
    var colors = ['#ff7a4d', '#ffc42e', '#37b6f1', '#2b62f0', '#7747ee', '#cf1f86'];
    for (var i = 0; i < count; i++) {
      (function () {
        var el = document.createElement('i');
        el.className = 'ga-confetti';
        el.style.left = (Math.random() * 100) + 'vw';
        el.style.background = rand(colors);
        el.style.setProperty('--x', rnd(-130, 130) + 'px');
        el.style.setProperty('--r', rnd(360, 1080) + 'deg');
        el.style.animationDuration = rnd(1.8, 3.1) + 's';
        el.style.animationDelay = rnd(0, 0.35) + 's';
        document.body.appendChild(el);
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3800);
      })();
    }
  }

  /* ---- 実録音 MP3 プレーヤー + WebAudio 効果音 ---- */
  var SOUND_VER = '?v=20261222b';   // mp3 を同じ名前で差し替えたら player.js と同じ値に
  var audioEl = null;
  function getAudio() {
    if (!audioEl) {
      audioEl = document.getElementById('gaAudio') || document.createElement('audio');
      audioEl.id = 'gaAudio';
      if (!audioEl.parentNode) document.body.appendChild(audioEl);
    }
    return audioEl;
  }
  // iPhone・iPad の Safari は、タップした瞬間に触れた audio だけ後から鳴らせる。
  // カプセルは演出のあと（タップから約 0.8 秒後）に発音するので、最初のタップで準備しておく
  document.addEventListener('click', function () { try { getAudio().load(); } catch (_) { } }, { capture: true, once: true });
  function playMp3(src, fallbackZh) {
    if (!src) return;
    getAudio();
    try { audioEl.pause(); } catch (_) { }
    audioEl.src = src + SOUND_VER;
    var p = audioEl.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
        if (fallbackZh && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            var u = new SpeechSynthesisUtterance(fallbackZh);
            u.lang = 'zh-CN';
            u.rate = 0.85;
            window.speechSynthesis.speak(u);
          } catch (_) { }
        }
      });
    }
  }

  var AC = null;
  function beep(freq, dur, type, vol, delay) {
    if (S.muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      // 電話やタブ切り替えのあと（特に iPhone・iPad）は止まったままなので起こす
      if (AC.state !== 'running' && AC.resume) { var r = AC.resume(); if (r && r.catch) r.catch(function () { }); }
      var t = AC.currentTime + (delay || 0);
      var o = AC.createOscillator();
      var g = AC.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (dur || 0.12));
      o.connect(g);
      g.connect(AC.destination);
      o.start(t);
      o.stop(t + (dur || 0.12) + 0.02);
    } catch (_) { }
  }
  var sfx = {
    crank: function () { for (var i = 0; i < 8; i++) beep(i % 2 ? 370 : 295, 0.045, 'square', 0.045, i * 0.1); },
    drop:  function () { beep(510, 0.09, 'triangle', 0.16, 0); beep(380, 0.09, 'triangle', 0.14, 0.13); beep(290, 0.11, 'triangle', 0.12, 0.25); },
    pop:   function () { beep(880, 0.07, 'sine', 0.16, 0); beep(1320, 0.09, 'sine', 0.13, 0.05); },
    reveal: function (rar) {
      var notes = [523, 659, 784, 1047, 1319, 1568];
      var n = (RARITY[rar] ? RARITY[rar].rank : 1) + 2;
      for (var i = 0; i < n; i++) beep(notes[i], 0.16, 'triangle', 0.13, i * 0.085);
      if (rar === 'SSR') beep(2093, 0.55, 'sine', 0.11, n * 0.085);
    },
    right: function () { beep(660, 0.09, 'sine', 0.15, 0); beep(990, 0.15, 'sine', 0.15, 0.09); },
    wrong: function () { beep(215, 0.22, 'sawtooth', 0.07, 0); },
    coin:  function () { beep(1200, 0.055, 'square', 0.05, 0); beep(1600, 0.09, 'square', 0.05, 0.055); }
  };

  /* ---- URL パラメータ（課ページからのディープリンク対応） ---- */
  var params = new URLSearchParams(location.search || '');
  var initSite = params.get('site');
  if (initSite !== 'kaiwa' && initSite !== 'dokai') initSite = 'all';
  var initLesson = parseInt(params.get('lesson') || '0', 10);
  if (!(initLesson >= 1 && initLesson <= 14)) initLesson = 0;
  var initTab = params.get('tab');

  var poolFilter = { site: initSite, lesson: initLesson };
  var bookView = { site: initSite, lesson: initLesson, own: 'all', rarity: 'all', q: '', page: 0 };

  function updateWalletUI(animate) {
    var w = $('#gaWallet');
    if (!w) return;
    w.textContent = '🪙 ' + S.coins + ' コイン';
    if (animate) {
      w.classList.remove('bump');
      void w.offsetWidth;
      w.classList.add('bump');
    }
  }

  /* ---- ガチャドーム内のカプセル生成 ---- */
  function buildDome() {
    var dome = $('#gaDome');
    if (!dome) return;
    var palette = ['#37b6f1', '#2b62f0', '#ff7a4d', '#ffc42e', '#7747ee', '#cf1f86', '#6fcaf5', '#ffd564'];
    var R = 126, cr = 25, row = 0;
    for (var y = 218; y > 64; y -= 38, row++) {
      for (var x = 22 + (row % 2 ? 22 : 0); x < 238; x += 45) {
        var jx = x + rnd(-4, 4), jy = y + rnd(-4, 4);
        if (Math.hypot(jx - R, jy - R) > R - cr - 2) continue;
        var cap = document.createElement('div');
        cap.className = 'ga-cap';
        cap.style.left = (jx - cr) + 'px';
        cap.style.top = (jy - cr) + 'px';
        cap.style.setProperty('--c', rand(palette));
        cap.style.setProperty('--rot', rnd(0, 360) + 'deg');
        cap.style.setProperty('--dx', rnd(-8, 8) + 'px');
        cap.style.setProperty('--dy', rnd(-13, 2) + 'px');
        cap.style.setProperty('--d', (-rnd(0, 0.28)) + 's');
        dome.insertBefore(cap, dome.firstChild);
      }
    }
  }

  /* ---- 排出プール計算 & 抽選ロジック ---- */
  function activePool() {
    return CARDS.filter(function (c) {
      if (poolFilter.site !== 'all' && c.site !== poolFilter.site) return false;
      if (poolFilter.lesson > 0 && c.lesson !== poolFilter.lesson) return false;
      return true;
    });
  }

  function rollOneFromPool(pool) {
    var rar;
    if (S.pity >= PITY - 1) {
      rar = Math.random() < 0.25 ? 'SSR' : 'SR';
    } else {
      var x = Math.random() * 100;
      rar = x < 3 ? 'SSR' : x < 13 ? 'SR' : x < 40 ? 'R' : 'N';
    }
    var tier = pool.filter(function (c) { return c.rarity === rar; });
    var sub = tier.length ? tier : pool;
    var fresh = sub.filter(function (c) { return !S.owned[c.id]; });
    var pick = (fresh.length && Math.random() < 0.7) ? rand(fresh) : rand(sub);
    var isNew = !S.owned[pick.id];
    S.owned[pick.id] = (S.owned[pick.id] || 0) + 1;
    S.pity = (pick.rarity === 'SR' || pick.rarity === 'SSR') ? 0 : Math.min(PITY - 1, S.pity + 1);
    return { card: pick, isNew: isNew, refund: isNew ? 0 : 1 };
  }

  var busy = false;
  var pending = null;
  var knobDeg = 0;

  function renderMachineDeck() {
    var pool = activePool();
    var ownedInPool = pool.filter(function (c) { return !!S.owned[c.id]; }).length;
    var statEl = $('#gaPoolStat');
    if (statEl) {
      statEl.innerHTML =
        '<span>対象語彙：<b>' + pool.length + '</b> 語</span>' +
        '<span>獲得済み：<b>' + ownedInPool + ' / ' + pool.length + '</b>（' + (pool.length ? Math.round(100 * ownedInPool / pool.length) : 0) + '%）</span>';
    }

    var pullBtn = $('#gaPullBtn');
    if (pullBtn) {
      pullBtn.className = 'ga-pull-btn';
      pullBtn.disabled = false;
      if (pending && !busy) {
        pullBtn.classList.add('is-open');
        pullBtn.innerHTML = '🎁 カプセルを開ける！<small>タップして中身を確認</small>';
      } else {
        pullBtn.innerHTML = '🎰 ガチャを回す<small>1回 ・ ' + COST + ' 🪙</small>';
        if (S.coins < COST || !pool.length) pullBtn.classList.add('is-poor');
      }
    }

    var multiBtn = $('#gaMultiBtn');
    if (multiBtn) {
      var mCost = COST * MULTI_COUNT;
      multiBtn.disabled = busy || !!pending || S.coins < mCost || !pool.length;
      multiBtn.innerHTML = '✨ ' + MULTI_COUNT + '連ガチャ<small>まとめて ' + mCost + ' 🪙</small>';
    }

    var left = PITY - S.pity;
    var pityTxt = $('#gaPityTxt');
    if (pityTxt) pityTxt.textContent = 'あと ' + left + ' 回以内で SR 以上確定';
    var pityBar = $('#gaPityBar');
    if (pityBar) pityBar.style.width = Math.round(S.pity / PITY * 100) + '%';

    var rec = $('#gaRecent');
    if (rec) {
      var validRecent = S.recent.map(function (id) { return byId[id]; }).filter(Boolean);
      if (!validRecent.length) {
        rec.innerHTML = '<span style="font-size:0.8rem;color:var(--muted)">まだ履歴がありません。最初のカプセルを回してみましょう！</span>';
      } else {
        rec.innerHTML = validRecent.map(function (c) {
          var R = RARITY[c.rarity] || RARITY.N;
          return '<button type="button" class="ga-chip" style="--rc:' + R.hex + '" data-cid="' + c.id + '">' +
            '<i>' + R.code + '</i><span lang="zh-CN">' + esc(c.hanzi) + '</span></button>';
        }).join('');
        $all('.ga-chip', rec).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var c = byId[parseInt(btn.getAttribute('data-cid'), 10)];
            if (c) showWordCard(c, null);
          });
        });
      }
    }
  }

  function doSinglePull() {
    if (pending && !busy) { openCapsuleModal(); return; }
    if (busy) return;
    var pool = activePool();
    if (!pool.length) return;
    if (S.coins < COST) {
      toast('🪙 コインが足りません！クイズや宿題で集めよう');
      sfx.wrong();
      return;
    }
    busy = true;
    S.coins -= COST;
    S.pulls += 1;
    var res = rollOneFromPool(pool);
    saveState();
    updateWalletUI(true);
    pending = res;

    knobDeg += 360;
    var kb = $('#gaKnobBar');
    if (kb) kb.style.transform = 'rotate(' + knobDeg + 'deg)';
    var dome = $('#gaDome');
    if (dome) dome.classList.add('is-shaking');
    sfx.crank();
    renderMachineDeck();

    setTimeout(function () {
      if (dome) dome.classList.remove('is-shaking');
      var drop = $('#gaDrop');
      if (drop) {
        drop.style.setProperty('--c', (RARITY[res.card.rarity] || RARITY.N).hex);
        drop.className = 'ga-drop';
        void drop.offsetWidth;
        drop.classList.add('is-in');
      }
      sfx.drop();
      setTimeout(function () {
        if (drop) drop.className = 'ga-drop is-ready';
        busy = false;
        renderMachineDeck();
        openCapsuleModal();
      }, 620);
    }, 950);
  }

  function openCapsuleModal() {
    if (!pending || busy) return;
    var res = pending;
    var R = RARITY[res.card.rarity] || RARITY.N;
    var modal = $('#gaModal');
    var high = (res.card.rarity === 'SR' || res.card.rarity === 'SSR');
    modal.innerHTML =
      (high ? '<div class="ga-rays"></div>' : '') +
      '<div class="ga-pop-stage">' +
        '<div class="ga-bigcap' + (res.card.rarity === 'SSR' ? ' is-ssr' : '') + '" id="gaBigCap" style="--c:' + R.hex + '" role="button" tabindex="0" aria-label="カプセルを開ける">' +
          '<div class="ga-half top"></div>' +
          '<div class="ga-half bot"></div>' +
        '</div>' +
        '<div class="ga-tap-hint">カプセルをタップして開ける！</div>' +
      '</div>';
    modal.classList.add('is-show');

    var bigCap = $('#gaBigCap');
    var crack = function () {
      if (!bigCap || bigCap.classList.contains('is-open')) return;
      bigCap.classList.add('is-open');
      var hint = $('.ga-tap-hint', modal);
      if (hint) hint.style.visibility = 'hidden';
      sfx.pop();
      setTimeout(function () {
        pending = null;
        var drop = $('#gaDrop');
        if (drop) drop.className = 'ga-drop';
        if (res.refund) {
          S.coins += res.refund;
          sfx.coin();
          updateWalletUI(true);
        }
        S.recent = [res.card.id].concat(S.recent.filter(function (x) { return x !== res.card.id; })).slice(0, 12);
        saveState();
        renderMachineDeck();
        showWordCard(res.card, { reveal: true, isNew: res.isNew, refund: res.refund });
      }, 420);
    };
    var stageEl = $('.ga-pop-stage', modal);
    if (stageEl) stageEl.addEventListener('click', crack);
    bigCap.addEventListener('click', crack);
    bigCap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); crack(); }
    });
    bigCap.focus();
  }

  function doMultiPull() {
    var mCost = COST * MULTI_COUNT;
    if (busy || pending) return;
    var pool = activePool();
    if (!pool.length || S.coins < mCost) {
      toast('🪙 ' + mCost + 'コイン必要です！');
      sfx.wrong();
      return;
    }
    busy = true;
    S.coins -= mCost;
    S.pulls += MULTI_COUNT;

    var results = [];
    var totalRefund = 0;
    var bestRank = 1;
    for (var i = 0; i < MULTI_COUNT; i++) {
      var r = rollOneFromPool(pool);
      results.push(r);
      totalRefund += r.refund;
      var rk = (RARITY[r.card.rarity] || RARITY.N).rank;
      if (rk > bestRank) bestRank = rk;
      S.recent = [r.card.id].concat(S.recent.filter(function (x) { return x !== r.card.id; })).slice(0, 12);
    }
    if (totalRefund > 0) S.coins += totalRefund;
    saveState();
    updateWalletUI(true);

    knobDeg += 720;
    var kb = $('#gaKnobBar');
    if (kb) kb.style.transform = 'rotate(' + knobDeg + 'deg)';
    var dome = $('#gaDome');
    if (dome) dome.classList.add('is-shaking');
    sfx.crank();
    renderMachineDeck();

    setTimeout(function () {
      if (dome) dome.classList.remove('is-shaking');
      busy = false;
      renderMachineDeck();
      showMultiResults(results, totalRefund, bestRank);
    }, 950);
  }

  function showMultiResults(results, totalRefund, bestRank) {
    var modal = $('#gaModal');
    var high = bestRank >= 3;
    modal.innerHTML =
      (high ? '<div class="ga-rays"></div>' : '') +
      '<div class="ga-multi-stage">' +
        '<h3>✨ ' + MULTI_COUNT + '連ガチャ結果</h3>' +
        '<p class="ga-multi-sub">' +
          (totalRefund ? '重複分 +' + totalRefund + ' 🪙 が返却されました ・ ' : '') +
          'カードをタップすると発音と詳細を確認できます' +
        '</p>' +
        '<div class="ga-multi-grid">' +
          results.map(function (r, idx) {
            var c = r.card, R = RARITY[c.rarity] || RARITY.N;
            return '<button type="button" class="ga-tile" style="--rc:' + R.hex + '" data-midx="' + idx + '">' +
              '<span class="ga-tile-top">' +
                '<span class="ga-tile-rar">' + R.code + '</span>' +
                '<span class="ga-tile-cnt" style="color:' + (r.isNew ? 'var(--r-sr)' : 'var(--muted)') + '">' + (r.isNew ? 'NEW!' : '+1🪙') + '</span>' +
              '</span>' +
              '<span class="ga-tile-art">' + renderArt(c) + '</span>' +
              '<strong class="ga-tile-hz" lang="zh-CN">' + esc(c.hanzi) + '</strong>' +
              '<span class="ga-tile-py">' + esc(c.pinyin) + '</span>' +
              '<span class="ga-tile-jp">' + esc(c.gloss) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="ga-btn-pri" id="gaCloseMulti" style="min-width:180px">まとめて受け取る</button>' +
      '</div>';
    modal.classList.add('is-show');

    if (bestRank >= 3) {
      sfx.reveal(bestRank === 4 ? 'SSR' : 'SR');
      confetti(bestRank === 4 ? 110 : 55);
    } else {
      sfx.reveal('R');
    }

    $all('[data-midx]', modal).forEach(function (tile) {
      tile.addEventListener('click', function () {
        var item = results[parseInt(tile.getAttribute('data-midx'), 10)];
        if (item) showWordCard(item.card, { backToMulti: function () { showMultiResults(results, totalRefund, bestRank); } });
      });
    });
    $('#gaCloseMulti').addEventListener('click', closeModal);
  }

  /* ---- 単語カード詳細モーダル ---- */
  function showWordCard(card, opts) {
    opts = opts || {};
    var R = RARITY[card.rarity] || RARITY.N;
    var st = masteryStars(card);
    var modal = $('#gaModal');
    var high = opts.reveal && (card.rarity === 'SR' || card.rarity === 'SSR');

    var exHtml = '';
    if (card.ex && card.ex[0]) {
      exHtml =
        '<div class="ga-wcard-ex">' +
          '<div class="ga-wcard-ex-zh">' +
            '<span lang="zh-CN">' + esc(card.ex[0]) + '</span>' +
            '<button type="button" class="ga-audio-mini" data-mp3="' + esc(card.ex[2]) + '" data-zh="' + esc(card.ex[0]) + '" title="例文の音声を再生" aria-label="例文の音声を再生">🔊</button>' +
          '</div>' +
          (card.ex[1] ? '<div class="ga-wcard-ex-jp">' + esc(card.ex[1]) + '</div>' : '') +
        '</div>';
    }

    modal.innerHTML =
      (high ? '<div class="ga-rays"></div>' : '') +
      '<div class="ga-wcard' + (card.rarity === 'SSR' ? ' is-ssr' : '') + '" style="--rc:' + R.hex + '">' +
        '<div class="ga-wcard-badge">' + R.code + ' ・ ' + R.name + '</div>' +
        (opts.reveal
          ? (opts.isNew
              ? '<div class="ga-wcard-tag">NEW!</div>'
              : '<div class="ga-wcard-tag is-dup">重複 +' + opts.refund + '🪙</div>')
          : '') +
        '<div class="ga-wcard-art">' + renderArt(card) + '</div>' +
        '<div class="ga-ruby">' + renderRuby(card) + '</div>' +
        '<div class="ga-wcard-gloss">' + esc(card.gloss) + '</div>' +
        '<div class="ga-wcard-meta">' + esc(courseLabel(card.site) + ' ・ ' + lessonTitleShort(card.site, card.lesson)) + '</div>' +
        exHtml +
        '<div class="ga-stars">' +
          '★'.repeat(st) + '<span class="off">' + '★'.repeat(3 - st) + '</span>' +
          '<small>習熟度 ・ 所持 ' + (S.owned[card.id] || 0) + ' 枚 ・ クイズ正解 ' + (S.right[card.id] || 0) + ' 回</small>' +
        '</div>' +
        '<div class="ga-wcard-actions">' +
          '<button type="button" class="ga-btn-audio" data-mp3="' + esc(card.mp3) + '" data-zh="' + esc(card.hanzi) + '">🔊 発音を聞く</button>' +
          '<button type="button" class="ga-btn-pri" id="gaCloseCard">' + (opts.backToMulti ? '一覧に戻る' : (opts.reveal ? '受け取る' : '閉じる')) + '</button>' +
        '</div>' +
        '<a class="ga-wcard-lesson-link" href="' + esc(card.page) + '">📖 ' + esc(courseLabel(card.site)) + ' 第' + card.lesson + '課の単語ページを開く →</a>' +
      '</div>';

    modal.classList.add('is-show');

    $all('[data-mp3]', modal).forEach(function (btn) {
      btn.addEventListener('click', function () {
        playMp3(btn.getAttribute('data-mp3'), btn.getAttribute('data-zh'));
      });
    });

    $('#gaCloseCard').addEventListener('click', function () {
      if (opts.backToMulti) opts.backToMulti();
      else closeModal();
    });

    if (opts.reveal) {
      sfx.reveal(card.rarity);
      if (card.rarity === 'SR' || card.rarity === 'SSR') {
        confetti(card.rarity === 'SSR' ? 115 : 55);
      }
      setTimeout(function () { playMp3(card.mp3, card.hanzi); }, 340);
    } else {
      playMp3(card.mp3, card.hanzi);
    }
  }

  function closeModal() {
    var modal = $('#gaModal');
    if (!modal) return;
    modal.classList.remove('is-show');
    modal.innerHTML = '';
    if ($('#pane-book').classList.contains('is-active')) renderBook();
  }

  /* ---- コレクション図鑑 ---- */
  var searchIndex = CARDS.map(function (c) {
    return {
      card: c,
      q: normSearch(c.hanzi + ' ' + c.pinyin + ' ' + c.gloss)
    };
  });

  function renderBook() {
    var totalOwned = CARDS.filter(function (c) { return !!S.owned[c.id]; });
    $('#gaBookProgTxt').textContent = totalOwned.length + ' / ' + CARDS.length + ' 種（' + Math.round(100 * totalOwned.length / (CARDS.length || 1)) + '%）';
    $('#gaBookProgBar').style.width = Math.round(100 * totalOwned.length / (CARDS.length || 1)) + '%';

    $('#gaRarityCounts').innerHTML = RARITY_ORDER.map(function (rk) {
      var R = RARITY[rk];
      var tot = CARDS.filter(function (c) { return c.rarity === rk; }).length;
      var got = totalOwned.filter(function (c) { return c.rarity === rk; }).length;
      return '<span style="--rc:' + R.hex + '">' + R.code + ' ' + got + '/' + tot + '</span>';
    }).join('');

    var needle = normSearch(bookView.q);
    var filtered = searchIndex.filter(function (it) {
      var c = it.card;
      var owned = !!S.owned[c.id];
      if (bookView.site !== 'all' && c.site !== bookView.site) return false;
      if (bookView.lesson > 0 && c.lesson !== bookView.lesson) return false;
      if (bookView.own === 'owned' && !owned) return false;
      if (bookView.own === 'missing' && owned) return false;
      if (bookView.rarity !== 'all' && c.rarity !== bookView.rarity) return false;
      if (needle && it.q.indexOf(needle) < 0) return false;
      return true;
    }).map(function (it) { return it.card; });

    filtered.sort(function (a, b) {
      var oa = S.owned[a.id] ? 1 : 0, ob = S.owned[b.id] ? 1 : 0;
      if (ob !== oa) return ob - oa;
      var ra = RARITY[a.rarity].rank, rb = RARITY[b.rarity].rank;
      if (rb !== ra) return rb - ra;
      return a.id - b.id;
    });

    var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    bookView.page = Math.min(Math.max(0, bookView.page), totalPages - 1);
    var start = bookView.page * PAGE_SIZE;
    var slice = filtered.slice(start, start + PAGE_SIZE);

    $('#gaBookResultMeta').textContent =
      '該当 ' + filtered.length + ' 語' +
      (filtered.length ? '（' + (start + 1) + '〜' + (start + slice.length) + ' 件を表示）' : '');

    var grid = $('#gaBookGrid');
    if (!slice.length) {
      grid.innerHTML =
        '<div class="ga-card-box" style="grid-column:1/-1;text-align:center;padding:28px">' +
          '<p style="margin:0 0 10px;font-weight:800">条件に一致するカードがありません</p>' +
          '<button type="button" class="ga-btn-sec" id="gaClearFilters">絞り込みを解除する</button>' +
        '</div>';
      var clr = $('#gaClearFilters');
      if (clr) clr.addEventListener('click', function () {
        bookView = { site: 'all', lesson: 0, own: 'all', rarity: 'all', q: '', page: 0 };
        syncBookFilterControls();
        renderBook();
      });
    } else {
      grid.innerHTML = slice.map(function (c) {
        var n = S.owned[c.id] || 0;
        var R = RARITY[c.rarity] || RARITY.N;
        if (n > 0) {
          return '<button type="button" class="ga-tile" style="--rc:' + R.hex + '" data-cid="' + c.id + '">' +
            '<span class="ga-tile-top"><span class="ga-tile-rar">' + R.code + '</span><span class="ga-tile-cnt">×' + n + '</span></span>' +
            '<span class="ga-tile-art">' + renderArt(c) + '</span>' +
            '<strong class="ga-tile-hz" lang="zh-CN">' + esc(c.hanzi) + '</strong>' +
            '<span class="ga-tile-py">' + esc(c.pinyin) + '</span>' +
            '<span class="ga-tile-jp">' + esc(c.gloss) + '</span>' +
          '</button>';
        }
        return '<div class="ga-tile is-locked" style="--rc:' + R.hex + '">' +
          '<span class="ga-tile-top"><span class="ga-tile-rar">' + R.code + '</span><span class="ga-tile-cnt">' + (c.site === 'dokai' ? '読' : '話') + c.lesson + '課</span></span>' +
          '<span class="ga-tile-art" style="opacity:0.35">？</span>' +
          '<strong class="ga-tile-hz">' + '？'.repeat(Math.min(4, c.hanzi.length)) + '</strong>' +
          '<span class="ga-tile-py">未獲得</span>' +
          '<span class="ga-tile-jp">ガチャで解放</span>' +
        '</div>';
      }).join('');

      $all('button.ga-tile[data-cid]', grid).forEach(function (tile) {
        tile.addEventListener('click', function () {
          var c = byId[parseInt(tile.getAttribute('data-cid'), 10)];
          if (c) showWordCard(c, null);
        });
      });
    }

    var pager = $('#gaBookPager');
    pager.hidden = filtered.length <= PAGE_SIZE;
    $('#gaPrevPage').disabled = bookView.page <= 0;
    $('#gaNextPage').disabled = bookView.page >= totalPages - 1;
    $('#gaPageInfo').textContent = (bookView.page + 1) + ' / ' + totalPages + ' ページ';
  }

  function syncBookFilterControls() {
    $('#fSite').value = bookView.site;
    $('#fLesson').value = String(bookView.lesson);
    $('#fOwn').value = bookView.own;
    $('#fRarity').value = bookView.rarity;
    $('#fSearch').value = bookView.q;
  }

  /* ---- コイン獲得スピードクイズ ---- */
  var Q = null;
  var streak = 0;
  var QTYPES = {
    h2j:    { name: '漢字 → 意味', prompt: 'この中国語の意味を選んでください' },
    j2h:    { name: '意味 → 漢字', prompt: 'この日本語にあたる中国語を選んでください' },
    listen: { name: 'リスニング → 漢字', prompt: '音声を聞いて、読まれた単語を選んでください' },
    h2p:    { name: '漢字 → ピンイン', prompt: '正しいピンイン表記を選んでください' }
  };

  function labelForQ(card, qtype) {
    if (qtype === 'h2j') return card.gloss;
    if (qtype === 'h2p') return card.pinyin;
    return card.hanzi;
  }

  function nextQuestion() {
    if (Q && Q.timer) clearTimeout(Q.timer);
    var pool = activePool();
    if (pool.length < 4) pool = CARDS;
    var ownedPool = pool.filter(function (c) { return !!S.owned[c.id]; });
    var target = (ownedPool.length && Math.random() < 0.78) ? rand(ownedPool) : rand(pool);
    var qtype = rand(['h2j', 'j2h', 'listen', 'h2p']);
    var targetLbl = labelForQ(target, qtype);

    var sameLesson = shuffle(pool.filter(function (c) { return c.id !== target.id && c.lesson === target.lesson; }));
    var others = shuffle(CARDS.filter(function (c) { return c.id !== target.id; }));
    var cands = sameLesson.concat(others);
    var usedLabels = {};
    usedLabels[targetLbl] = 1;
    var distracts = [];
    for (var i = 0; i < cands.length && distracts.length < 3; i++) {
      var lbl = labelForQ(cands[i], qtype);
      if (!lbl || usedLabels[lbl]) continue;
      usedLabels[lbl] = 1;
      distracts.push(cands[i]);
    }

    Q = {
      target: target,
      type: qtype,
      options: shuffle([target].concat(distracts)),
      done: false,
      timer: 0
    };
    renderQuiz();
  }

  function renderQuiz() {
    var t = Q.target, tp = Q.type;
    var mainHtml = '';
    if (tp === 'h2j') {
      mainHtml = '<div class="ga-qmain-hz"><span lang="zh-CN">' + esc(t.hanzi) + '</span>' +
        '<button type="button" class="ga-audio-mini" id="gaQPlay" title="音声を再生" aria-label="音声を再生">🔊</button></div>';
    } else if (tp === 'j2h') {
      mainHtml = '<div class="ga-qmain-jp">' + esc(t.gloss) + '</div>';
    } else if (tp === 'listen') {
      mainHtml = '<button type="button" class="ga-audio-big" id="gaQPlay" aria-label="音声を聞く">🔊</button>';
    } else {
      mainHtml = '<div class="ga-qmain-hz"><span lang="zh-CN">' + esc(t.hanzi) + '</span></div>' +
        '<div style="font-size:0.86rem;color:var(--muted)">意味：' + esc(t.gloss) + '</div>';
    }

    $('#gaQCard').innerHTML =
      '<span class="ga-qbadge">' + QTYPES[tp].name + ' ・ ' + esc(courseLabel(t.site)) + ' 第' + t.lesson + '課</span>' +
      '<div class="ga-qprompt">' + QTYPES[tp].prompt + '</div>' +
      mainHtml;

    var playBtn = $('#gaQPlay');
    if (playBtn) playBtn.addEventListener('click', function () { playMp3(t.mp3, t.hanzi); });

    var isHzOpt = (tp === 'j2h' || tp === 'listen');
    $('#gaQOpts').innerHTML = Q.options.map(function (opt, idx) {
      return '<button type="button" class="ga-qopt' + (isHzOpt ? ' is-hz' : '') + '" data-qidx="' + idx + '"' + (isHzOpt ? ' lang="zh-CN"' : '') + '>' +
        '<kbd>' + (idx + 1) + '</kbd>' + esc(labelForQ(opt, tp)) +
      '</button>';
    }).join('');

    $all('.ga-qopt', $('#gaQOpts')).forEach(function (b) {
      b.addEventListener('click', function () { answerQuiz(parseInt(b.getAttribute('data-qidx'), 10)); });
    });

    $('#gaQFeedback').innerHTML = '';
    $('#gaStreakTxt').textContent = '🔥 連続正解 ' + streak;
    $('#gaBestTxt').textContent = '🏆 最高記録 ' + S.best;

    if (tp === 'listen') {
      setTimeout(function () { if (Q && Q.target === t && !Q.done) playMp3(t.mp3, t.hanzi); }, 220);
    }
  }

  function answerQuiz(idx) {
    if (!Q || Q.done || idx < 0 || idx >= Q.options.length) return;
    Q.done = true;
    var t = Q.target;
    var ok = Q.options[idx].id === t.id;
    var btns = $all('.ga-qopt', $('#gaQOpts'));
    btns.forEach(function (b) { b.disabled = true; });
    var rightIdx = Q.options.indexOf(t);
    if (btns[rightIdx]) btns[rightIdx].classList.add('is-right');

    if (ok) {
      streak += 1;
      if (streak > S.best) S.best = streak;
      S.right[t.id] = (S.right[t.id] || 0) + 1;
      var gain = 1 + (streak % 5 === 0 ? 2 : 0);
      S.coins += gain;
      saveState();
      updateWalletUI(true);
      sfx.right();
      $('#gaQFeedback').innerHTML =
        '<div class="ga-qfb-ok">〇 正解！ +' + gain + ' 🪙' + (streak % 5 === 0 ? '（🔥 ' + streak + '連続ボーナス！）' : '') + '</div>' +
        '<div class="ga-qfb-word"><b lang="zh-CN">' + esc(t.hanzi) + '</b>（' + esc(t.pinyin) + '）— ' + esc(t.gloss) + '</div>';
      playMp3(t.mp3, t.hanzi);
      Q.timer = setTimeout(nextQuestion, 1550);
    } else {
      streak = 0;
      sfx.wrong();
      if (btns[idx]) btns[idx].classList.add('is-wrong');
      $('#gaQFeedback').innerHTML =
        '<div class="ga-qfb-ng">× 正解は：</div>' +
        '<div class="ga-qfb-word"><b lang="zh-CN">' + esc(t.hanzi) + '</b>（' + esc(t.pinyin) + '）— ' + esc(t.gloss) + '</div>' +
        '<button type="button" class="ga-btn-pri" id="gaNextQBtn" style="min-height:38px;padding:0 20px">次の問題へ →</button>';
      $('#gaNextQBtn').addEventListener('click', nextQuestion);
      playMp3(t.mp3, t.hanzi);
    }
    $('#gaStreakTxt').textContent = '🔥 連続正解 ' + streak;
    $('#gaBestTxt').textContent = '🏆 最高記録 ' + S.best;
  }

  /* ---- タブ切替 & イベント配線 ---- */
  function switchTab(name) {
    $all('.ga-tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $all('.ga-pane').forEach(function (p) {
      p.classList.toggle('is-active', p.id === 'pane-' + name);
    });
    if (name === 'gacha') renderMachineDeck();
    if (name === 'book') renderBook();
    if (name === 'quiz') {
      if (!Q || Q.done) nextQuestion();
    }
  }

  function populateLessonSelects() {
    var html = '<option value="0">全14課（すべて）</option>';
    for (var n = 1; n <= 14; n++) {
      html += '<option value="' + n + '">第' + n + '課</option>';
    }
    $('#poolLesson').innerHTML = html;
    $('#fLesson').innerHTML = html;
    $('#poolSite').value = poolFilter.site;
    $('#poolLesson').value = String(poolFilter.lesson);
    syncBookFilterControls();
  }

  function setupReturnLink() {
    var retEl = $('#gaLessonReturn');
    if (retEl && initSite !== 'all' && initLesson >= 1) {
      retEl.href = '../' + initSite + '/' + initLesson + 'k/' + initLesson + 'k.html';
      retEl.textContent = '← ' + courseLabel(initSite) + ' 第' + initLesson + '課へ';
      retEl.hidden = false;
    }
  }

  function init() {
    var hwBonus = syncHomeworkCoins();
    populateLessonSelects();
    setupReturnLink();
    updateWalletUI(false);
    buildDome();

    $('#gaOddsRow').innerHTML = ['N', 'R', 'SR', 'SSR'].map(function (rk) {
      var R = RARITY[rk];
      return '<div class="ga-odd-pill" style="background:' + R.hex + '">' + R.code + ' ' + R.prob + '%<small>' + R.name.split('・')[1] + '</small></div>';
    }).join('');

    /* 夜間モード（中国語学習ポータル・宿題サイトと同じ localStorage "theme"） */
    var muteBtn = $('#gaMuteBtn');
    var themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'ga-theme-btn';
    var syncTheme = function () {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      themeBtn.innerHTML = '<span aria-hidden="true">' + (dark ? '☀' : '☾') + '</span>' + (dark ? '昼' : '夜');
      themeBtn.setAttribute('aria-label', dark ? '明るい表示にする' : '夜間モードにする');
    };
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) { }
      syncTheme();
    });
    syncTheme();
    muteBtn.parentNode.insertBefore(themeBtn, muteBtn);

    muteBtn.textContent = S.muted ? '🔇' : '🔊';
    muteBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      saveState();
      muteBtn.textContent = S.muted ? '🔇' : '🔊';
    });

    $all('.ga-tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    $all('[data-goto]').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-goto')); });
    });

    $('#poolSite').addEventListener('change', function () {
      poolFilter.site = $('#poolSite').value;
      renderMachineDeck();
      if (Q) { Q = null; }
    });
    $('#poolLesson').addEventListener('change', function () {
      poolFilter.lesson = parseInt($('#poolLesson').value, 10) || 0;
      renderMachineDeck();
      if (Q) { Q = null; }
    });

    $('#gaPullBtn').addEventListener('click', doSinglePull);
    $('#gaKnob').addEventListener('click', doSinglePull);
    $('#gaDrop').addEventListener('click', openCapsuleModal);
    $('#gaMultiBtn').addEventListener('click', doMultiPull);

    /* 図鑑フィルタ */
    $('#fSite').addEventListener('change', function () { bookView.site = $('#fSite').value; bookView.page = 0; renderBook(); });
    $('#fLesson').addEventListener('change', function () { bookView.lesson = parseInt($('#fLesson').value, 10) || 0; bookView.page = 0; renderBook(); });
    $('#fOwn').addEventListener('change', function () { bookView.own = $('#fOwn').value; bookView.page = 0; renderBook(); });
    $('#fRarity').addEventListener('change', function () { bookView.rarity = $('#fRarity').value; bookView.page = 0; renderBook(); });
    $('#fSearch').addEventListener('input', function () { bookView.q = $('#fSearch').value; bookView.page = 0; renderBook(); });
    $('#gaPrevPage').addEventListener('click', function () { bookView.page -= 1; renderBook(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    $('#gaNextPage').addEventListener('click', function () { bookView.page += 1; renderBook(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

    $('#gaResetBtn').addEventListener('click', function () {
      if (!window.confirm('ガチャの収集記録とコインを初期状態（9コイン）に戻しますか？\n（※宿題の正解記録は消えません）')) return;
      var keepCredited = S.hwCredited;
      S = defaultState();
      S.hwCredited = keepCredited;
      saveState();
      pending = null;
      streak = 0;
      Q = null;
      $('#gaDrop').className = 'ga-drop';
      updateWalletUI(true);
      renderMachineDeck();
      renderBook();
      toast('ガチャ記録をリセットしました');
    });

    $('#gaModal').addEventListener('click', function (e) {
      if (e.target.id === 'gaModal' && !$('#gaBigCap')) closeModal();
    });

    document.addEventListener('keydown', function (e) {
      var modalOpen = $('#gaModal').classList.contains('is-show');
      if (modalOpen) {
        if (e.key === 'Escape' && !$('#gaBigCap')) closeModal();
        return;
      }
      if ($('#pane-quiz').classList.contains('is-active')) {
        if (['1', '2', '3', '4'].indexOf(e.key) >= 0) answerQuiz(parseInt(e.key, 10) - 1);
        else if (e.key === 'Enter' && Q && Q.done) nextQuestion();
        else if ((e.key === 'r' || e.key === 'R') && Q && Q.target) playMp3(Q.target.mp3, Q.target.hanzi);
      }
    });

    renderMachineDeck();
    if (initTab === 'book' || initTab === 'quiz') switchTab(initTab);

    if (hwBonus > 0) {
      setTimeout(function () { toast('🎉 宿題の正解ボーナス +' + hwBonus + ' 🪙 を受け取りました！'); }, 420);
    } else if (S.pulls === 0) {
      setTimeout(function () { toast('🎁 初回プレゼント 9 🪙！まずは 3 回まわしてみよう'); }, 450);
    }
  }

  init();
})();
