/*!
 * player.js — 共通音声プレーヤー（本文・単語・聞き取り問題）
 * 中国語宿題サイト（会話・読解）共通。kaiwa/assets/js と dokai/assets/js は同じファイル。
 * 編集したら `python3 tools/sync_assets.py` で両サイトにコピーしてください。
 *
 * 各ページの HTML はそのまま（onclick="fileStart(this.id)" など）で動きます。
 *   fileStart(id)        … 1文だけ再生。id="9k-h-3_ch" → sound/9k-h-3.mp3
 *   playAllRadioList()   … ページ内の文を上から順に全部再生（行数は自動で数える）
 *   myrefresh()          … 停止
 *   setViewItem(lang)    … 表示切替 chinese / japanese / pinyin / everything
 *   doFilePlay(file)     … 聞き取り問題の「再生」ボタン。sound/<file> を再生
 *
 * 旧コードの不具合（再生のたびに ended イベントが増えて文が飛ぶ、
 * 1〜8行目決め打ちでエラー、単語ページで文ごとに new Audio() して iOS で止まる）を直した版です。
 *  - <audio> はページに 1 つだけ。ended / error は 1 回だけ登録
 *  - 再生のたびに token を進め、古い全文朗読の続き（遅れて届いた ended）は無視
 *  - 再生ボタンの状態: 読み込み中 .kd-wait / 再生中 .kd-on + aria-pressed、
 *    全文朗読ボタンは再生中「停止」表示になり、もう一度押すと止まる
 *  - 音声が読み込めないときは「音声を読み込めませんでした」と表示して次の文へ
 *
 * 再生オプション（ui.js のコンソールから操作。端末に記憶。既定はすべてオフ＝従来どおり）
 *   rate   … 再生速度 0.75 / 1 / 1.25
 *   loop   … リピート：1文タップならその文を繰り返し、全文朗読なら最後まで行ったら最初から。
 *            リピート中に同じ文（聞き取りの「再生」ボタン）をもう一度押すと停止
 *   shadow … シャドーイング：1文ごとに「音声の長さ＋α」だけ間を空けて、後について読む時間を作る
 *   KDPlayer.opts() / KDPlayer.setOpts({ rate, loop, shadow }) → 'kd:playeropts' イベント
 *   KDPlayer.playWord(url, from, el) … 本文の単語を 1 回だけ読む（速度は同じ、リピート・シャドーイングはしない）。
 *            <audio> は文と同じ 1 つなので、続けてタップしても音は重ならない
 */
(function (w, d) {
  'use strict';

  var SOUND_DIR = 'sound/';
  var SOUND_VER = '?v=20261222b';           // mp3 を同じ名前で差し替えたら新しい値に（端末に残った古い音声を使わせない）
  var PREF_KEY = 'kd-view-mode';          // 表示切替をページ間で覚える（本文）
  var PREF_KEY_VOCAB = 'kd-view-mode-vocab';  // 単語ページは別に覚える（初めては「全部」）
  function prefKey() { return d.getElementById('td_ch') ? PREF_KEY_VOCAB : PREF_KEY; }
  var MODES = { chinese: [1, 0, 0], japanese: [1, 1, 0], pinyin: [1, 0, 1], everything: [1, 1, 1] };
  var OPT_KEY = 'kd-player';
  var RATES = [0.75, 1, 1.25];
  var opts = { rate: 1, loop: false, shadow: false };
  try {
    var savedOpts = JSON.parse(w.localStorage.getItem(OPT_KEY) || 'null');
    if (savedOpts) {
      if (RATES.indexOf(+savedOpts.rate) >= 0) opts.rate = +savedOpts.rate;
      opts.loop = !!savedOpts.loop;
      opts.shadow = !!savedOpts.shadow;
    }
  } catch (_) { }
  var single = null, startAt = 0;          // 単語だけ読んでいるときの、その語の要素と、声が始まる秒
  var lastFile = null;                     // いま audio に入れた音声ファイル名（リピート用）
  var gapTimer = 0, gapPrefix = null;      // シャドーイングの間（ま）


  var audio = null;
  var queue = [];      // 全文朗読の順番（id の接頭辞）
  var pos = -1;        // queue の現在位置。-1 = 全文朗読していない
  var current = null;  // ハイライト中の id 接頭辞
  var token = 0;       // 再生のたびに +1。古い再生の ended を無視するため
  var srcToken = 0;    // いま audio に入っている音声の token
  var activeBtn = null, allBtn = null, allLabel = null;
  var STOP_LABEL = '停止';
  var loading = false;

  function getAudio() {
    if (audio) return audio;
    audio = d.getElementById('audiolocal');
    if (!audio) {
      audio = d.createElement('audio');
      audio.id = 'audiolocal';
      (d.body || d.documentElement).appendChild(audio);
    }
    audio.preload = 'none';
    // イベントは 1 回だけ登録する（旧コードはここが毎回増えていた）
    audio.addEventListener('ended', function () { if (srcToken === token) afterEnd(); });
    audio.addEventListener('error', function () {
      if (!audio.getAttribute('src') || srcToken !== token) return;
      if (w.console) console.warn('[player] 音声を読み込めません:', audio.getAttribute('src'));
      toast('音声を読み込めませんでした');
      next();
    });
    // 単語の録音の先頭にある無音を飛ばす（飛ばせない端末では先頭から鳴るだけ）
    audio.addEventListener('loadedmetadata', function () {
      if (startAt && srcToken === token) { try { audio.currentTime = startAt; } catch (_) { } }
      startAt = 0;
    });
    audio.addEventListener('playing', function () { loading = false; btnState('on'); });
    audio.addEventListener('waiting', function () { btnState('wait'); });
    // 音声の切り替え中に出る pause は無視。端末側（ロック画面など）で止めたときだけボタンを戻す
    audio.addEventListener('pause', function () { if (!loading && !audio.ended && pos < 0) btnState(null); });
    return audio;
  }

  /* ---- 画面下の短いお知らせ ---- */
  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = d.createElement('div');
      toastEl.className = 'kd-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      (d.body || d.documentElement).appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('kd-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('kd-show'); }, 3000);
  }

  /* ---- ボタンの状態表示 ---- */
  function eventButton() {
    var e = w.event, t = e && e.target;
    return t && t.closest ? t.closest('input[type=button],button') : null;
  }
  function btnState(st) {
    var b = activeBtn;
    if (!b) return;
    b.classList.toggle('kd-wait', st === 'wait');
    b.classList.toggle('kd-on', st === 'on' || st === 'wait');
    b.setAttribute('aria-pressed', st ? 'true' : 'false');
    if (b === allBtn) {
      if (st) b.value = STOP_LABEL; else if (allLabel) b.value = allLabel;
    }
    if (!st) activeBtn = null;
  }
  function setActive(b, isAll) {
    if (activeBtn && activeBtn !== b) btnState(null);
    activeBtn = b || null;
    if (isAll && b) { allBtn = b; if (allLabel === null || b.value !== STOP_LABEL) allLabel = b.value; }
    if (activeBtn) btnState('wait');
  }

  function mark(prefix, on) {
    if (!prefix) return;
    ['_ch', '_py', '_jp'].forEach(function (suf) {
      var el = d.getElementById(prefix + suf);
      if (!el) return;
      if (on) { el.classList.add('kd-playing'); el.setAttribute('aria-current', 'true'); }
      else { el.classList.remove('kd-playing'); el.removeAttribute('aria-current'); }
    });
  }

  function soundUrl(file) { return SOUND_DIR + file + SOUND_VER; }

  function load(prefix, file, word) {
    var a = getAudio();
    clearGap();
    mark(current, false);
    current = prefix;
    mark(current, true);
    token += 1; srcToken = token; loading = true;
    lastFile = word ? null : file;
    single = word ? word.el : null;
    startAt = word ? word.from : 0;
    a.src = word ? file + SOUND_VER : soundUrl(file);
    applyRate(a);
    var my = token, p = a.play();
    if (p && p.catch) p.catch(function (e) {
      // 次の音声に切り替えた時の AbortError は正常
      if (!e || e.name === 'AbortError') return;
      if (w.console) console.warn('[player]', e.name, file);
      if (e.name === 'NotAllowedError' && my === token) { loading = false; finish(); }   // 自動再生ブロック等
    });
    if (current && pos >= 0) {
      var el = d.getElementById(current + '_ch');
      if (el && el.scrollIntoView) {
        try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) { }
      }
    }
  }

  // src を入れ替えると playbackRate が defaultPlaybackRate に戻るので、両方そろえる
  function applyRate(a) {
    if (!a) return;
    try { a.defaultPlaybackRate = opts.rate; a.playbackRate = opts.rate; } catch (_) { }
  }

  // error 時に呼ばれる。全文朗読中なら次の文へ、そうでなければ停止（リピートしない＝読めない音声で無限ループしない）
  function next() {
    if (pos >= 0 && pos + 1 < queue.length) {
      pos += 1;
      load(queue[pos], queue[pos] + '.mp3');
    } else {
      finish();
    }
  }

  // ended 時に呼ばれる。シャドーイングなら間を空けてから、リピートなら同じ文（全文なら先頭）へ
  function afterEnd() {
    var goOn = pos >= 0 || (opts.loop && lastFile);
    if (!goOn) { finish(); return; }
    if (opts.shadow) {
      var my = token;
      var dur = audio && isFinite(audio.duration) ? audio.duration : 0;
      var gap = Math.round(Math.min(9000, Math.max(1600, dur * 1000 / opts.rate * 1.15 + 500)));
      clearGap();
      gapPrefix = current;
      shadowMark(gapPrefix, gap);
      gapTimer = setTimeout(function () {
        gapTimer = 0;
        shadowMark(gapPrefix, 0);
        gapPrefix = null;
        if (my === token) advance();
      }, gap);
      return;
    }
    advance();
  }
  function advance() {
    if (pos >= 0) {
      if (pos + 1 < queue.length) { pos += 1; load(queue[pos], queue[pos] + '.mp3'); }
      else if (opts.loop && queue.length) { pos = 0; load(queue[0], queue[0] + '.mp3'); }
      else finish();
    } else if (opts.loop && lastFile) {
      load(current, lastFile);
    } else {
      finish();
    }
  }
  // シャドーイングの「あなたの番」表示（行の下に間の長さだけ伸びるバー）
  function shadowMark(prefix, ms) {
    if (!prefix) {
      if (activeBtn) activeBtn.classList.toggle('kd-shadow', !!ms);
      return;
    }
    ['_ch', '_py', '_jp'].forEach(function (suf) {
      var el = d.getElementById(prefix + suf);
      if (!el) return;
      if (ms) { el.style.setProperty('--kd-gap', ms + 'ms'); el.classList.remove('kd-shadow'); void el.offsetWidth; el.classList.add('kd-shadow'); }
      else el.classList.remove('kd-shadow');
    });
  }
  function clearGap() {
    if (gapTimer) { clearTimeout(gapTimer); gapTimer = 0; }
    if (gapPrefix !== null || activeBtn) shadowMark(gapPrefix, 0);
    gapPrefix = null;
  }

  function finish() {
    clearGap();
    mark(current, false);
    current = null; pos = -1; queue = []; single = null; startAt = 0;
    btnState(null);
  }

  /** ページ内の再生可能な文を上から順に集める（id 末尾 _ch、重複なし） */
  function collect() {
    var list = [], seen = {};
    var nodes = d.querySelectorAll('[onclick*="fileStart"][id$="_ch"]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].id.split('_')[0];
      if (!seen[k]) { seen[k] = 1; list.push(k); }
    }
    return list;
  }

  w.fileStart = function (id) {
    var prefix = String(id).split('_')[0];
    // リピート中に同じ文をもう一度タップ → 停止
    if (opts.loop && pos < 0 && current === prefix) { w.myrefresh(); return; }
    queue = []; pos = -1;
    setActive(null);
    load(prefix, prefix + '.mp3');
  };

  /* 全文朗読。順番を変えたいときはボタンに data-playlist="9k-h-1 9k-h-3 …" を付ける */
  w.playAllRadioList = function () {
    var b = eventButton();
    // 再生中にもう一度押したら停止（ボタンは「停止」表示になっている）
    if (b && pos >= 0 && b === allBtn) { w.myrefresh(); return; }
    var btn = d.querySelector('[data-playlist]');
    queue = btn ? btn.getAttribute('data-playlist').split(/[\s,]+/).filter(Boolean) : collect();
    if (!queue.length) return;
    pos = 0;
    setActive(b, true);
    load(queue[0], queue[0] + '.mp3');
  };

  w.myrefresh = function () {
    token += 1;   // 再生中の ended が届いても続きを再生しない
    if (audio) { audio.pause(); try { audio.currentTime = 0; } catch (_) { } }
    finish();
  };

  w.doFilePlay = function (file) {
    if (!file) return;
    var b = eventButton();
    // リピート中に同じ「再生」ボタンをもう一度押す → 停止
    if (opts.loop && b && b === activeBtn && pos < 0) { w.myrefresh(); return; }
    queue = []; pos = -1;
    setActive(b);
    load(null, file);
  };
  // 本文の単語を 1 回だけ読む
  function playWord(url, from, el) {
    queue = []; pos = -1;
    setActive(null);
    load(null, url, { from: from || 0, el: el || null });
  }
  // 旧 wordRadioFile.js 互換
  w.setRadioFile = w.doFilePlay;

  w.setViewItem = function (lang) {
    var m = MODES[lang];
    if (!m) return;
    // 本文は <tr id="td_ch_1">、単語は <td id="td_ch"> … どちらも id が td_ で始まる
    var cells = d.querySelectorAll('[id^="td_ch"],[id^="td_jp"],[id^="td_py"]');
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], k = c.id.slice(3, 5);
      var show = k === 'ch' ? m[0] : k === 'jp' ? m[1] : m[2];
      c.style.display = show ? '' : 'none';
    }
    try { w.localStorage.setItem(prefKey(), lang); } catch (_) { }
    // 表示が変わったことを ui.js に知らせる（横はみ出しの再チェック）
    try { d.dispatchEvent(new CustomEvent('kd:viewchange', { detail: lang })); } catch (_) { }
  };

  // 前回選んだ表示モードを復元
  function restore() {
    var sel = d.getElementById('language_1');
    if (!sel) return;
    var v = null, key = prefKey();
    try { v = w.localStorage.getItem(key); } catch (_) { }
    // 単語ページは、まだ選んだことがなければ「単語・ピンイン・意味」を全部見せる
    if (!v && key === PREF_KEY_VOCAB) v = 'everything';
    if (v && MODES[v] && v !== sel.value) { sel.value = v; w.setViewItem(v); }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', restore); else restore();

  // 再生オプション（速度・リピート・シャドーイング）
  function getOpts() { return { rate: opts.rate, loop: opts.loop, shadow: opts.shadow, rates: RATES.slice() }; }
  function setOpts(o) {
    if (!o) return getOpts();
    if (o.rate !== undefined && RATES.indexOf(+o.rate) >= 0) { opts.rate = +o.rate; applyRate(audio); }
    if (o.loop !== undefined) opts.loop = !!o.loop;
    if (o.shadow !== undefined) {
      opts.shadow = !!o.shadow;
      // 間の途中でシャドーイングを切ったら、すぐ次へ進める
      if (!opts.shadow && gapTimer) { var my = token; clearGap(); if (my === token) advance(); }
    }
    try { w.localStorage.setItem(OPT_KEY, JSON.stringify({ rate: opts.rate, loop: opts.loop, shadow: opts.shadow })); } catch (_) { }
    try { d.dispatchEvent(new CustomEvent('kd:playeropts', { detail: getOpts() })); } catch (_) { }
    return getOpts();
  }

  // ページを離れたら止める。「戻る」で同じ画面が復元されたとき（Safari・Firefox・Chrome）に再生中の表示が残らない
  w.addEventListener('pagehide', function () { if (audio) w.myrefresh(); });

  // ほかの部品（役割練習など）とテスト用
  w.KDPlayer = {
    collect: collect, toast: toast, opts: getOpts, setOpts: setOpts, soundUrl: soundUrl, playWord: playWord,
    state: function () { return { queue: queue.slice(), pos: pos, current: current, token: token, word: single }; }
  };
})(window, document);
