/* 会話本文の口語練習。「まねして言う」（1文聞いて、1文言う）と「役割練習」（A・B に分かれて話す）。
   自分の声を録音して、お手本と聞き比べる。採点も自動の判定もしない。
   録音はこのページのメモリーの中だけに置き、保存も送信もしない。練習を選び直すか、本文に戻るか、ページを離れると消える。
   マイクが使えないときも、録音のほかは全部使える。 */
(function () {
  'use strict';
  const stage = document.querySelector('.kd-stage');
  const footer = document.querySelector('.dlg-audio');
  if (!stage || !window.KDPlayer || document.documentElement.dataset.site !== 'kaiwa') return;
  // 役名を確認中の場面は、ページ側の <script> に data-roles="none" と書く。「まねして言う」だけになる（いまは第14課の場面4）。
  const withRoles = document.currentScript.dataset.roles !== 'none';

  // 第2課の吹き出しと従来の表のどちらでも、役名・原音・ヒントを本文の ID から読む。
  // 同じ課でも場面が変われば役は変わり得る。音声番号の偶奇では判定しない。
  function readLine(el) {
    const id = el.id.replace(/_ch$/, '');
    const py = document.getElementById(id + '_py');
    const jp = document.getElementById(id + '_jp');
    const bubble = el.querySelector('.dlg-zh');
    const parts = el.textContent.trim().match(/^([AB])\s*[:：]\s*([\s\S]+)$/);
    const role = bubble ? el.dataset.role : parts && parts[1];
    const zh = bubble ? bubble.textContent : parts && parts[2];
    if (!/^[AB]$/.test(role) || !zh || !py || !jp || !/^\d+k-h-\d+$/.test(id)) return null;
    const clean = node => node.textContent.trim().replace(/\s+/g, ' ');
    return { id, role, zh: zh.trim(), py: clean(py), jp: clean(jp), file: id + '.mp3' };
  }
  const lines = Array.from(stage.querySelectorAll('.dlg-line, .ui-text [id$="_ch"]'), readLine);
  const scenes = stage.querySelector('.kd-pager-grp');
  if (!scenes || !scenes.querySelector('[aria-current]') || !lines.length ||
      lines.some(l => !l || !l.py || !l.jp) || new Set(lines.map(l => l.role)).size !== 2) return;
  const lesson = lines[0].file.split('k-')[0];
  document.body.classList.add('rp-reader');

  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'rp-open';
  open.dataset.name = '口語練習';           // 本文の画面では handbook/reader.js がこの名前で描き直す
  open.innerHTML = '<b>口語練習</b><span>録音して、お手本と聞き比べる</span><i aria-hidden="true">›</i>';
  stage.querySelector('.kd-pager').after(open);

  const practice = document.createElement('main');
  practice.className = 'rp-stage';
  practice.hidden = true;
  practice.setAttribute('aria-label', '口語練習');
  practice.innerHTML =
    '<nav class="rp-nav" aria-label="練習の場面"><button type="button" class="rp-back">‹ 本文に戻る</button></nav>' +
    '<div class="rp-content"></div><p class="rp-notice" role="status"></p>';
  const sceneLinks = scenes.cloneNode(true);
  const currentScene = sceneLinks.querySelector('[aria-current]');
  const topic = lesson === '2' ? (currentScene.textContent === '1' ? '日付と祝日' : '誕生日と年齢')
    : '第' + lesson + '課・場面 ' + currentScene.textContent;
  sceneLinks.querySelector('.kd-pager-lbl').textContent = '場面';
  sceneLinks.querySelectorAll('a').forEach(a => {
    a.setAttribute('href', a.getAttribute('href') + '#role');
    a.setAttribute('aria-label', '場面 ' + a.textContent + ' で口語練習');
  });
  // 同じ場面を選び直したときは、音声だけが止まって取り残されないようにする。
  currentScene.onclick = e => { e.preventDefault(); enter(); };
  practice.querySelector('nav').append(sceneLinks);
  const content = practice.querySelector('.rp-content');
  const notice = practice.querySelector('.rp-notice');
  const bar = document.createElement('footer');
  bar.className = 'rp-controls';
  bar.hidden = true;
  bar.innerHTML = '<button type="button" class="rp-swap"></button>' +
    '<button type="button" class="rp-next rp-primary">言えた！次へ</button>';
  const swap = bar.querySelector('.rp-swap');
  const next = bar.querySelector('.rp-next');
  (footer || stage).after(practice, bar);

  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const button = (cls, text, onclick) => {
    const el = make('button', cls, text);
    el.type = 'button';
    el.onclick = onclick;
    return el;
  };
  const icon = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const MIC_ICON = icon('<path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>');
  const STOP_ICON = icon('<path d="M7.5 7.5h9v9h-9z" fill="currentColor"/>');

  let mode, role, index, player, session = 0;
  const otherRole = () => role === 'A' ? 'B' : 'A';
  const atEnd = () => index === lines.length;
  const saying = () => mode === 'say';
  const myTurn = () => !atEnd() && (saying() || lines[index].role === role);

  /* ---- 1 音を鳴らす。ページに <audio> は 1 つだけ。録音した声も同じもので鳴らす ---- */
  let frame = 0;
  function stop() {
    session++;
    cancelAnimationFrame(frame);
    if (!player) return;
    player.onended = player.onerror = null;
    player.pause();
    player.removeAttribute('src');
    player.load();
    content.querySelectorAll('.rp-now, .is-now').forEach(el => el.classList.remove('rp-now', 'is-now'));
    const active = content.querySelector('.rp-playing');
    if (active) {
      active.classList.remove('rp-playing');
      active.textContent = active.dataset.label;
      active.style.minWidth = '';
      active.removeAttribute('aria-pressed');
    }
  }
  // お手本を聞いている間、読んでいる語に色をつける（位置は本文と同じデータ）
  function follow(audio, line) {
    const words = Array.from(content.querySelectorAll('[data-line="' + line.id + '"] .rd-w[data-at]'));
    if (!words.length) return;
    const end = window.KD_TEXT[line.id].slice(-1)[0];
    let lit = null;
    const step = () => {
      const now = audio.currentTime;
      const word = now < end ? words.filter(w => w.dataset.at <= now + .02).pop() || null : null;
      if (word !== lit) {
        if (lit) lit.classList.remove('is-now');
        if (word) word.classList.add('is-now');
        lit = word;
      }
      frame = requestAnimationFrame(step);
    };
    step();
  }
  /* steps を順に鳴らす。1つは { line, own, mark }：own は自分の声、mark は鳴っている間だけ目立たせる要素。
     鳴っている間にもう一度押すと止まる。最後まで鳴ったときだけ after を呼ぶ。 */
  function play(btn, steps, after) {
    const wasPlaying = btn.classList.contains('rp-playing');
    stop();
    notice.textContent = '';
    if (wasPlaying) {
      if (after) notice.textContent = '「もう一度聞く」で相手の声を再生します。';
      return;
    }
    const audio = player;
    const token = session;
    if (after) syncBar();
    btn.dataset.label = btn.textContent;
    btn.style.minWidth = btn.getBoundingClientRect().width + 'px';     // 「停止」に変わっても、となりのボタンを動かさない
    btn.classList.add('rp-playing');
    btn.textContent = '■ 停止';
    btn.setAttribute('aria-pressed', 'true');
    let n = -1;
    const failed = e => {
      if (session !== token || e && e.name === 'AbortError') return;
      stop();
      notice.textContent = e && e.name === 'NotAllowedError' ? 'ボタンをタップすると聞けます。'
        : '音声を再生できませんでした。もう一度お試しください。';
      if (after) {
        next.disabled = false;
        next.textContent = '音声なしで進む';
      }
    };
    const go = () => {
      cancelAnimationFrame(frame);
      content.querySelectorAll('.rp-now, .is-now').forEach(el => el.classList.remove('rp-now', 'is-now'));
      const step = steps[++n];
      if (!step) {
        stop();
        if (after) after();
        return;
      }
      if (step.mark) {
        step.mark.classList.add('rp-now');
        if (steps.length > 1) step.mark.scrollIntoView({ block: 'nearest' });
      }
      const take = step.own && takes.get(step.line);
      const rate = take ? 1 : window.KDPlayer.opts().rate;
      audio.src = take ? take.url : window.KDPlayer.soundUrl(step.line.file);
      audio.defaultPlaybackRate = audio.playbackRate = rate;
      const playing = audio.play();
      if (playing) playing.catch(failed);
      if (!take) follow(audio, step.line);
    };
    audio.onended = () => { if (session === token && audio.ended) go(); };
    audio.onerror = () => failed();
    go();
  }

  /* ---- 2 録音する ---- */
  const takes = new Map();                 // 文 → { url }。このページのメモリーの中だけ
  const mic = createMic();
  const rec = { phase: '', line: null, msg: '', token: 0 };   // phase: '' | 'wait' 準備 | 'rec' 録音中 | 'busy' まとめ
  function forget(line) {
    for (const [key, take] of takes) {
      if (line && key !== line) continue;
      URL.revokeObjectURL(take.url);
      takes.delete(key);
    }
  }
  function cancelRecord() {
    rec.token++;
    rec.phase = rec.msg = '';
    mic.cancel();
  }
  async function record(line) {
    if (rec.phase) return;
    stop();
    notice.textContent = '';
    const token = ++rec.token;
    Object.assign(rec, { phase: 'wait', line, msg: '' });
    drawTake(line);
    try {
      await mic.start(level => {
        const ring = content.querySelector('.rp-mic i');
        if (ring) ring.style.transform = 'scale(' + (1 + level * .5) + ')';
      }, finish);
    } catch (e) {
      if (token !== rec.token) return;
      mic.cancel();
      rec.phase = '';
      rec.msg = e.name === 'NotAllowedError' || e.name === 'SecurityError'
        ? 'マイクが許可されていません。ブラウザーの設定で許可してから、もう一度タップしてください。LINE などのアプリの中で開いているときは、Chrome・Edge・Safari で開き直してください。'
        : e.name === 'NotFoundError' ? 'マイクが見つかりません。つないでから、もう一度タップしてください。'
          : 'マイクを使えませんでした。ほかのアプリがマイクを使っていないか、確かめてください。';
      rec.msg += '録音しなくても、声に出して先へ進めます。';
      drawTake(line);
      return;
    }
    if (token !== rec.token) return;
    rec.phase = 'rec';
    drawTake(line);
  }
  async function finish() {
    if (rec.phase !== 'rec') return;
    const { token, line } = rec;
    rec.phase = 'busy';
    drawTake(line);
    const take = await mic.finish();
    if (token !== rec.token) return;
    rec.phase = '';
    if (!take || take.quiet) {
      rec.msg = '声が小さくて、録音できませんでした。マイクに近づいて、もう一度言ってみましょう。';
      drawTake(line);
      return;
    }
    forget(line);
    takes.set(line, take);
    // 役割練習では会話を止めずに相手の番へ。聞き比べは最後にまとめてする
    if (!saying() && !atEnd()) { move(); return; }
    drawTake(line);
    const both = content.querySelector('[data-take="' + line.id + '"] .rp-both');
    if (both) both.click();
  }

  // 録音ボタンと、録音したあとのボタン。場面の文が並ぶ最後の画面では、文ごとに小さく出す
  function drawTake(line) {
    const box = content.querySelector('[data-take="' + line.id + '"]');
    if (!box) return;
    const hadFocus = box.contains(document.activeElement);
    const mine = rec.line === line;
    const phase = mine ? rec.phase : '';
    const take = takes.get(line);
    const row = box.closest('[data-line]') || box.closest('.rp-self');
    box.replaceChildren();
    if (phase) {
      const live = button('rp-mic' + (phase === 'rec' ? ' is-live' : ''), '', finish);
      live.innerHTML = (phase === 'rec' ? '<i></i>' + STOP_ICON : MIC_ICON);
      live.setAttribute('aria-label', '録音を終わる');
      if (phase !== 'rec') live.setAttribute('aria-disabled', 'true');   // disabled にすると、キーボードの位置が失われる
      const cue = make('p', 'rp-cap', phase === 'rec' ? '録音中です。言い終わったら、もう一度タップ'
        : phase === 'busy' ? '録音をまとめています…' : 'マイクを準備しています…　許可を聞かれたら「許可」を選んでください');
      cue.setAttribute('role', 'status');
      box.append(live, cue);
    } else {
      if (mine && rec.msg) {
        const msg = make('p', 'rp-msg', rec.msg);
        msg.setAttribute('role', 'alert');
        box.append(msg);
      }
      const start = () => record(line);
      const model = { line, mark: atEnd() ? row : content.querySelector('.rp-partner') };
      const own = { line, own: true, mark: row };
      if (atEnd() || take) {
        const tools = make('div', 'rp-tools');
        if (atEnd()) tools.append(button('rp-model', 'お手本', e => play(e.currentTarget, [model])));
        if (take) {
          tools.append(button('rp-own', '自分の声', e => play(e.currentTarget, [own])),
            button('rp-both', '続けて聞き比べる', e => play(e.currentTarget, [model, own])));
        }
        if (mic.can() && (saying() || line.role === role)) tools.append(button('rp-redo', take ? '録音し直す' : '録音する', start));
        box.append(tools);
      } else if (mic.can()) {
        const go = button('rp-mic', '', start);
        go.innerHTML = MIC_ICON;
        go.setAttribute('aria-label', '録音する');
        box.append(go, make('p', 'rp-cap', saying() ? 'タップして録音' : 'タップして録音。最後に会話を通して聞けます'));
      } else if (saying()) {
        box.append(make('p', 'rp-cap', 'お手本のあとに、声に出して言ってみましょう。'));
      }
    }
    const through = content.querySelector('.rp-through');
    if (through) through.hidden = !takes.size;
    syncBar();
    if (hadFocus) (box.querySelector('.rp-mic, .rp-both, .rp-redo') || next).focus({ preventScroll: true });
    if (phase || rec.msg) box.scrollIntoView({ block: 'nearest' });
  }

  function focusTitle() {
    practice.scrollTop = 0;
    content.querySelector('h2').focus({ preventScroll: true });
  }
  // 練習を選ぶ画面
  function enter() {
    window.myrefresh();
    stop();
    cancelRecord();
    forget();
    stage.hidden = true;
    if (footer) footer.hidden = true;
    document.body.classList.add('rp-active');
    bar.hidden = true;
    practice.hidden = false;
    notice.textContent = '';
    content.innerHTML =
      '<div class="rp-intro"><p class="rp-kicker">口語練習　' + topic + '</p><h2 tabindex="-1">どの練習をしますか？</h2>' +
      '<p>声に出して言ってみよう。<br>自分の声を録音して、お手本と聞き比べられます。</p></div>' +
      '<div class="rp-choices"><button type="button" data-say><b class="rp-ear">' + MIC_ICON + '</b><span>まねして言う<small>1文ずつ聞いて、まねします（全 ' +
      lines.length + ' 文）</small></span>›</button></div>' +
      (withRoles ? '<h3 class="rp-sub">役割練習<small>相手の声を聞いて、自分の番に話します</small></h3><div class="rp-choices">' +
      ['A', 'B'].map(as => {
        const first = lines[0].role === as;
        const tip = first ? '自分から話し始めます' : '先に相手の声を聞きます';
        return '<button type="button" data-as="' + as + '"><b>' + as + '</b><span>' + as +
          ' 役で始める<small>' + tip + '</small></span>›</button>';
      }).join('') + '</div>' : '') +
      '<p class="rp-note">' + (mic.can()
        ? 'はじめて録音するときに、マイクを使ってよいか聞かれたら「許可」を選んでください。録音しないで練習することもできます。<br>' +
          '録音はこの端末の中だけで使い、どこにも送りません。練習を終えるか、画面を閉じると消えます。採点はありません。'
        : 'ここではマイクが使えないので、録音はできません。Chrome・Edge・Safari で開くと録音できます。<br>録音のほかは、このまま練習できます。採点はありません。') + '</p>';
    content.querySelector('[data-say]').onclick = () => begin('say');
    content.querySelectorAll('[data-as]').forEach(btn => {
      btn.onclick = () => begin('role', btn.dataset.as);
    });
    focusTitle();
  }
  function leave() {
    stop();
    cancelRecord();
    forget();
    content.replaceChildren();
    practice.hidden = bar.hidden = true;
    document.body.classList.remove('rp-active');
    stage.hidden = false;
    if (footer) footer.hidden = false;
    if (location.hash === '#role') {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { }
    }
    open.focus({ preventScroll: true });
    if (!footer) open.scrollIntoView({ block: 'nearest' });
  }
  function begin(kind, as) {
    // iPhone・iPad は、タップした時に一度触れた <audio> だけが、あとから自動で鳴らせる（録音のすぐあとに相手の番を流すため）
    if (!player) player = new Audio();
    stop();
    cancelRecord();
    forget();
    mode = kind;
    role = as;
    index = 0;
    show();
  }
  function move(step = 1) {
    stop();
    cancelRecord();
    index += step;
    show();
  }

  // 下の2つのボタン
  function syncBar() {
    const take = !atEnd() && takes.has(lines[index]);
    const busy = !!rec.phase;
    const label = atEnd() ? 'もう一度練習'
      : !myTurn() ? '相手の番です'
        : !saying() ? '言えた！次へ'
          : !take && mic.can() ? '録音しないで次へ'
            : !take ? '言えた！次へ' : index + 1 < lines.length ? '次の文へ' : '終わる';
    swap.textContent = !saying() ? otherRole() + ' 役でやり直す' : atEnd() ? '練習を選ぶ' : '前の文へ';
    swap.disabled = busy || saying() && !index;
    next.textContent = rec.phase === 'rec' ? '録音を終わる' : busy ? '少しお待ちください' : label;
    next.disabled = busy ? rec.phase !== 'rec' : !myTurn() && !atEnd();
    // 録音してほしいときは、先へ進むボタンを控えめにする
    next.classList.toggle('rp-primary', !(saying() && !atEnd() && !take && mic.can()) || rec.phase === 'rec');
  }

  // 本文と同じ、一字ごとのピンイン。データの字と本文の字が違えば、文の下に一行で出す
  function ruby(line) {
    const item = (window.KD_TEXT || {})[line.id];
    if (!item) return null;
    const squeeze = t => t.replace(/\s+/g, '');
    if (item.map(p => Array.isArray(p) ? p[1] : typeof p === 'string' ? p : '').join('') !== squeeze(line.zh)) return null;
    const zh = make('p', 'rp-zh rd-ruby');
    zh.lang = 'zh-CN';
    let group = null;
    let opening = '';
    for (const p of item) {
      if (typeof p === 'number') break;
      if (typeof p === 'string') {
        const [, close, start] = p.match(/^(.*?)([“‘（《]*)$/);
        if (group) group.append(close); else opening += close;
        opening += start;
        if (close) group = null;
        continue;
      }
      const [at, text, py] = p;
      group = make('span', 'rd-g', opening);
      opening = '';
      const word = make('span', 'rd-w');
      if (at !== null) word.dataset.at = at;
      const chars = /^[0-9０-９]+$/.test(text) ? [text] : Array.from(text);
      const reads = chars.length === 1 ? [py] : py.split(' ');
      chars.forEach((c, i) => {
        const cell = make('span', 'rd-c');
        const read = make('span', 'rd-r', reads[i]);
        read.lang = 'zh-Latn';
        cell.append(read, c);
        word.append(cell);
      });
      group.append(word);
      zh.append(group);
    }
    return zh;
  }
  function addText(container, line, keys) {
    const zh = keys.includes('zh') && ruby(line);
    if (zh) container.append(zh);
    for (const key of keys) {
      if (zh && key !== 'jp') continue;
      const text = make('p', 'rp-' + key, line[key]);
      if (key === 'zh') text.lang = 'zh-CN';
      container.append(text);
    }
  }
  const takeBox = line => {
    const box = make('div', 'rp-take');
    box.dataset.take = line.id;
    return box;
  };

  function show() {
    const done = atEnd();
    notice.textContent = '';
    bar.hidden = false;
    content.innerHTML =
      '<div class="rp-heading"><h2 tabindex="-1"></h2><span class="rp-counter"></span></div>' +
      '<div class="rp-meter" aria-hidden="true"></div>';
    const cue = done ? '練習終了' : myTurn() ? 'あなたの番です' : '相手の番です';
    content.querySelector('h2').textContent = !saying() ? (done ? role : lines[index].role) + ' 役　' + cue
      : done ? 'まねして言う　練習終了' : 'お手本を聞いて、まねしよう';
    const n = Math.min(index + 1, lines.length);
    content.querySelector('.rp-counter').textContent = n + ' / ' + lines.length + ' 文';
    content.querySelector('.rp-meter').style.setProperty('--position', (100 * n / lines.length) + '%');
    syncBar();

    if (done) showReview();
    else if (saying()) showModel(lines[index]);
    else {
      const mine = myTurn();
      const partner = mine ? lines.slice(0, index).reverse().find(l => l.role !== role) : lines[index];
      if (partner) {
        const replay = showCard(partner, '相手のせりふ');
        const steps = [{ line: partner }];
        replay.onclick = () => play(replay, steps, mine ? null : move1);
        if (!mine) play(replay, steps, move1);
      }
      if (mine) showPrompt(lines[index]);
    }
    focusTitle();
  }
  const move1 = () => move();

  // 相手のせりふ、または「まねして言う」のお手本
  function showCard(line, title) {
    const card = make('section', 'rp-partner');
    card.dataset.speaker = line.role;
    card.dataset.line = line.id;
    card.innerHTML = '<div class="rp-row"><strong><b></b><span></span></strong>' +
      '<button type="button" class="rp-listen">もう一度聞く</button></div>';
    card.querySelector('b').textContent = line.role;
    card.querySelector('strong span').textContent = title;
    addText(card, line, ['zh', 'py', 'jp']);
    content.append(card);
    return card.querySelector('button');
  }

  // まねして言う：お手本を1回流し、録音したら続けて聞き比べる
  function showModel(line) {
    const listen = showCard(line, 'お手本');
    listen.onclick = () => play(listen, [{ line }]);
    const card = make('section', 'rp-self');
    card.innerHTML = '<div class="rp-row"><strong>あなたの声</strong></div>';
    card.append(takeBox(line));
    content.append(card);
    drawTake(line);
    if (!takes.has(line)) play(listen, [{ line }]);
  }

  // 自分の台詞は表示する段階になるまで DOM に入れない（読み上げでも答えを伏せる）。
  function showPrompt(line) {
    const card = make('section', 'rp-self');
    card.dataset.speaker = line.role;
    card.dataset.line = line.id;
    card.innerHTML =
      '<div class="rp-row"><strong><b></b>あなたのせりふ</strong>' +
      '<button type="button" class="rp-hide" hidden>隠す</button></div>' +
      '<div class="rp-answer" aria-live="polite"></div>' +
      '<button type="button" class="rp-hint">日本語のヒント</button>';
    card.querySelector('b').textContent = line.role;
    const answer = card.querySelector('.rp-answer');
    const hint = card.querySelector('.rp-hint');
    const hide = card.querySelector('.rp-hide');
    let level = 0;
    function reset() {
      level = 0;
      hide.hidden = true;
      answer.textContent = index === 0 && lesson === '2' ? '日付を聞いてみましょう。' : '声に出してみましょう。';
      hint.textContent = '日本語のヒント';
    }
    reset();
    hide.onclick = () => { if (rec.phase) return; stop(); reset(); hint.focus(); };
    hint.onclick = () => {
      if (level === 2) { if (!rec.phase) play(hint, [{ line }]); return; }
      stop();
      if (!level) {
        hide.hidden = false;
        answer.replaceChildren();
        addText(answer, line, ['jp']);
        hint.textContent = '中国語とピンインを見る';
      } else {
        addText(answer, line, ['zh', 'py']);
        hint.textContent = 'お手本を聞く';
      }
      level++;
      hint.scrollIntoView({ block: 'nearest' });
    };
    card.append(takeBox(line));
    content.append(card);
    drawTake(line);
  }

  // 終わりの画面：場面の文を並べ、録音した声を一文ずつ、または会話を通して聞く
  function showReview() {
    const end = make('p', 'rp-finish');
    end.textContent = saying() ? 'おつかれさまでした！お手本と自分の声を、もう一度聞き比べてみましょう。'
      : 'この場面はここまでです。役を交代して練習できます。';
    content.append(end);
    const list = make('div', 'rp-review');
    for (const line of lines) {
      const row = make('section', 'rp-line' + (!saying() && line.role === role ? ' is-mine' : ''));
      row.dataset.speaker = line.role;
      row.dataset.line = line.id;
      const text = make('div', 'rp-text');
      addText(text, line, ['zh', 'py', 'jp']);
      text.append(takeBox(line));
      row.append(make('b', '', line.role), text);
      list.append(row);
    }
    if (!saying()) {
      const all = button('rp-all', '会話を通して聞く', () => play(all, lines.map((line, i) => (
        { line, own: takes.has(line), mark: list.children[i] }))));
      const through = make('div', 'rp-through');
      through.append(all, make('p', 'rp-cap', '相手の番はお手本、あなたの番は録音した自分の声で流れます'));
      content.append(through);
    }
    content.append(list);
    lines.forEach(drawTake);
    if (!saying()) content.append(button('rp-menu', '練習を選び直す', enter));
  }

  open.onclick = enter;
  practice.querySelector('.rp-back').onclick = leave;
  // 録音中は、ほかの音や画面の切り替えで録音が途切れないように、録音のボタンだけを受け付ける
  content.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (rec.phase && btn && !btn.matches('.rp-mic, .rp-hint, .rp-hide')) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  swap.onclick = () => saying() ? (atEnd() ? enter() : move(-1)) : begin('role', otherRole());
  next.onclick = () => rec.phase ? finish() : atEnd() ? begin(mode, role) : move();
  document.addEventListener('keydown', e => {
    if (practice.hidden || e.key !== 'Escape') return;
    const menu = document.querySelector('.kd-rail.is-open .kd-rail-toggle-lessons');
    if (menu) {
      menu.click();
      menu.focus();
    } else leave();
  });
  document.addEventListener('click', e => {
    if (!practice.hidden && e.target.closest('a[href]')) stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || rec.phase !== 'rec') return;      // 許可の確認で隠れることがあるので、準備中は止めない
    const line = rec.line;
    cancelRecord();
    rec.msg = '画面を離れたので、録音を止めました。もう一度タップしてください。';
    drawTake(line);
  });
  // ページを離れたら録音は残さない。「戻る」で同じ画面が復元されたら、練習を選ぶところから
  window.addEventListener('pagehide', () => {
    stop();
    cancelRecord();
    forget();
  });
  window.addEventListener('pageshow', e => { if (e.persisted && !practice.hidden) enter(); });
  if (location.hash === '#role') enter();

  /* ---- 3 マイク ---- */
  function createMic() {
    const LIMIT = 30000;
    let stream = null, recorder = null, ctx = null, tick = 0, timer = 0, job = 0;
    const can = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    const route = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) { } };
    // マイクは1回ごとに切る（つないだままだと、iPhone でお手本の音が小さくなることがある）
    const release = () => {
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null;
      route('auto');
    };
    function quiet() {
      cancelAnimationFrame(tick);
      clearTimeout(timer);
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    }
    // 声の大きさの表示。動かなくても録音はできる
    function meter(show) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const node = ctx.createAnalyser();
        node.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(node);
        const data = new Uint8Array(node.fftSize);
        const step = () => {
          node.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += (v - 128) * (v - 128);
          show(Math.min(1, Math.sqrt(sum / data.length) / 128 * 6));
          tick = requestAnimationFrame(step);
        };
        step();
      } catch (_) { }
    }
    async function start(show, over) {
      const my = ++job;
      quiet();
      route('play-and-record');
      const got = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true }
      });
      if (my !== job) {                     // 許可を待つ間に、学生が別の画面へ移った
        got.getTracks().forEach(t => t.stop());
        throw new DOMException('', 'AbortError');
      }
      stream = got;
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']
        .find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
      const r = recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const parts = [];
      r.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
      r.result = new Promise(ok => {
        r.onstop = () => ok(new Blob(parts, { type: r.mimeType || type || 'audio/webm' }));
        r.onerror = () => ok(new Blob([]));
      });
      r.start();
      meter(show);
      timer = setTimeout(over, LIMIT);
    }
    async function end() {
      const r = recorder;
      const my = job;
      recorder = null;
      quiet();
      if (!r) return null;
      if (r.state !== 'inactive') r.stop();
      const blob = await r.result;
      if (my !== job) return null;
      release();
      const take = blob.size ? await tidy(blob) : { url: '', quiet: true };
      if (my !== job) {
        if (take.url) URL.revokeObjectURL(take.url);
        return null;
      }
      return take;
    }
    function cancel() {
      job++;
      quiet();
      const r = recorder;
      recorder = null;
      if (r) {
        r.ondataavailable = null;
        try { if (r.state !== 'inactive') r.stop(); } catch (_) { }
      }
      release();
    }
    // 前後の無音を切り、大きさをお手本に近づけて、どのブラウザーでも鳴る WAV にする
    async function tidy(blob) {
      try {
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const raw = await blob.arrayBuffer();
        const c = new Offline(1, 1, 44100);
        const sound = await new Promise((ok, ng) => {
          const p = c.decodeAudioData(raw, ok, ng);
          if (p && p.catch) p.catch(ng);
        });
        return cut(sound.getChannelData(0), sound.sampleRate);
      } catch (_) {
        return { url: URL.createObjectURL(blob), quiet: false };
      }
    }
    function cut(data, hz) {
      const width = Math.round(hz * .02);
      const level = [];
      for (let i = 0; i + width <= data.length; i += width) {
        let sum = 0;
        for (let k = i; k < i + width; k++) sum += data[k] * data[k];
        level.push(Math.sqrt(sum / width));
      }
      const top = level.reduce((a, b) => Math.max(a, b), 0);
      if (top < .006) return { url: '', quiet: true };
      const voice = Math.max(top * .08, .003);
      const first = level.findIndex(v => v > voice);
      let last = level.length - 1;
      while (last > first && level[last] <= voice) last--;
      const from = Math.max(0, first * width - Math.round(hz * .15));
      const to = Math.min(data.length, (last + 1) * width + Math.round(hz * .25));
      let peak = 0;
      for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
      const gain = Math.min(10, .8 / peak);
      const n = to - from;
      const out = new DataView(new ArrayBuffer(44 + n * 2));
      const word = (at, text) => { for (let i = 0; i < text.length; i++) out.setUint8(at + i, text.charCodeAt(i)); };
      word(0, 'RIFF');
      out.setUint32(4, 36 + n * 2, true);
      word(8, 'WAVEfmt ');
      out.setUint32(16, 16, true);
      out.setUint16(20, 1, true);
      out.setUint16(22, 1, true);
      out.setUint32(24, hz, true);
      out.setUint32(28, hz * 2, true);
      out.setUint16(32, 2, true);
      out.setUint16(34, 16, true);
      word(36, 'data');
      out.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[from + i] * gain)) * 32767, true);
      return { url: URL.createObjectURL(new Blob([out.buffer], { type: 'audio/wav' })), quiet: false };
    }
    return { can, start, finish: end, cancel };
  }
})();
