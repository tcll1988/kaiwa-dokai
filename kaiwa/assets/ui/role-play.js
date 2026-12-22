/* 会話本文の役割練習。練習状態はページ内だけに保持する。 */
(function () {
  'use strict';
  const stage = document.querySelector('.kd-stage');
  const footer = document.querySelector('.dlg-audio');
  if (!stage || !window.KDPlayer || document.documentElement.dataset.site !== 'kaiwa') return;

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
    return { role, zh: zh.trim(), py: clean(py), jp: clean(jp), file: id + '.mp3' };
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
  open.innerHTML = '<b>役割練習</b><span>A・B に分かれて話す</span><i aria-hidden="true">›</i>';
  stage.querySelector('.kd-pager').after(open);

  const practice = document.createElement('main');
  practice.className = 'rp-stage';
  practice.hidden = true;
  practice.setAttribute('aria-label', '役割練習');
  practice.innerHTML =
    '<nav class="rp-nav" aria-label="練習の場面"><button type="button" class="rp-back">‹ 本文に戻る</button></nav>' +
    '<div class="rp-content"></div><p class="rp-notice" role="status"></p>';
  const sceneLinks = scenes.cloneNode(true);
  const currentScene = sceneLinks.querySelector('[aria-current]');
  const topic = lesson === '2' ? (currentScene.textContent === '1' ? '日付と祝日' : '誕生日と年齢')
    : '第' + lesson + '課・場面 ' + currentScene.textContent;
  sceneLinks.querySelector('.kd-pager-lbl').textContent = '場面';
  // 14-4 は最後の話者が要確認。本文のページ送りはそのまま残す。
  const pending = sceneLinks.querySelector('a[href="14k-h-4.html"]');
  if (pending) pending.remove();
  sceneLinks.querySelectorAll('a').forEach(a => {
    a.setAttribute('href', a.getAttribute('href') + '#role');
    a.setAttribute('aria-label', '場面 ' + a.textContent + ' で役割練習');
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

  let role, index, player, session = 0;
  const otherRole = () => role === 'A' ? 'B' : 'A';
  const myTurn = () => lines[index] && lines[index].role === role;
  function stop() {
    session++;
    if (!player) return;
    player.onended = player.onerror = null;
    player.pause();
    player.removeAttribute('src');
    player.load();
    const active = content.querySelector('.rp-playing');
    if (active) {
      active.classList.remove('rp-playing');
      active.textContent = active.dataset.label;
      active.removeAttribute('aria-pressed');
    }
  }

  // 相手の初回朗読のみ次の台詞へ進める。ヒント・聞き直しは何度聴いても進めない。
  function speak(line, button, advance = false) {
    const wasPlaying = button.classList.contains('rp-playing');
    stop();
    notice.textContent = '';
    if (wasPlaying) {
      if (advance) notice.textContent = '「もう一度聞く」で相手の声を再生します。';
      return;
    }
    if (!player) player = new Audio();
    const audio = player;
    const token = session;
    button.dataset.label = button.textContent;
    button.classList.add('rp-playing');
    button.textContent = '■ 停止';
    button.setAttribute('aria-pressed', 'true');
    audio.onended = () => {
      if (session !== token || !audio.ended) return;
      stop();
      if (advance) move();
    };
    function failed() {
      if (session !== token) return;
      stop();
      notice.textContent = '音声を再生できませんでした。もう一度お試しください。';
      if (advance) {
        next.disabled = false;
        next.textContent = '音声なしで進む';
      }
    }
    if (advance) {
      next.disabled = true;
      next.textContent = '相手の番です';
    }
    audio.onerror = failed;
    audio.src = window.KDPlayer.soundUrl(line.file);
    audio.defaultPlaybackRate = audio.playbackRate = window.KDPlayer.opts().rate;
    const playing = audio.play();
    if (playing) playing.catch(failed);
  }

  function focusTitle() {
    practice.scrollTop = 0;
    content.querySelector('h2').focus({ preventScroll: true });
  }
  function enter() {
    window.myrefresh();
    stop();
    stage.hidden = true;
    if (footer) footer.hidden = true;
    document.body.classList.add('rp-active');
    bar.hidden = true;
    practice.hidden = false;
    notice.textContent = '';
    content.innerHTML =
      '<div class="rp-intro"><p class="rp-kicker">役割練習　' + topic + '</p><h2 tabindex="-1">どちらの役で話しますか？</h2>' +
      '<p>相手の声を聞いて、自分の番に声を出そう。<br>言えたら、自分で次へ進めます。</p></div>' +
      '<div class="rp-choices">' +
      ['A', 'B'].map(as => {
        const first = lines[0].role === as;
        const tip = first ? '自分から話し始めます' : '先に相手の声を聞きます';
        return '<button type="button" data-as="' + as + '"><b>' + as + '</b><span>' + as +
          ' 役で始める<small>' + tip + '</small></span>›</button>';
      }).join('') + '</div>' +
      '<p class="rp-note">録音・採点はありません。ヒントはいつでも見られます。</p>';
    content.querySelectorAll('[data-as]').forEach(btn => {
      btn.onclick = () => begin(btn.dataset.as);
    });
    focusTitle();
  }
  function leave() {
    stop();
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
  function begin(as) {
    stop();
    role = as;
    index = 0;
    swap.textContent = otherRole() + ' 役でやり直す';
    show();
  }
  function move() {
    stop();
    index++;
    show();
  }

  function addText(container, line, keys) {
    for (const key of keys) {
      const text = document.createElement('p');
      text.className = 'rp-' + key;
      if (key === 'zh') text.lang = 'zh-CN';
      text.textContent = line[key];
      container.append(text);
    }
  }
  function show() {
    const done = index === lines.length;
    const mine = myTurn();
    const partner = mine || done ? lines.slice(0, index).reverse().find(l => l.role !== role) : lines[index];
    notice.textContent = '';
    bar.hidden = false;
    next.disabled = !(mine || done);
    next.textContent = done ? 'もう一度練習' : mine ? '言えた！次へ' : '相手の番です';
    content.innerHTML =
      '<div class="rp-heading"><h2 tabindex="-1"></h2><span class="rp-counter"></span></div>' +
      '<div class="rp-meter" aria-hidden="true"></div>';
    const cue = done ? '練習終了' : mine ? 'あなたの番です' : '相手の番です';
    content.querySelector('h2').textContent = (done ? role : lines[index].role) + ' 役　' + cue;
    const n = Math.min(index + 1, lines.length);
    content.querySelector('.rp-counter').textContent = n + ' / ' + lines.length + ' 文';
    content.querySelector('.rp-meter').style.setProperty('--position', (100 * n / lines.length) + '%');

    if (partner) {
      const card = document.createElement('section');
      card.className = 'rp-partner';
      card.dataset.speaker = partner.role;
      card.innerHTML = '<div class="rp-row"><strong><b></b>相手のせりふ</strong>' +
        '<button type="button" class="rp-listen">もう一度聞く</button></div>';
      card.querySelector('b').textContent = partner.role;
      addText(card, partner, ['zh', 'py', 'jp']);
      content.append(card);
      const replay = card.querySelector('button');
      const advance = !mine && !done;
      replay.onclick = () => speak(partner, replay, advance);
      if (advance) speak(partner, replay, true);
    }
    if (mine) showPrompt(lines[index]);
    if (done) {
      const end = document.createElement('p');
      end.className = 'rp-finish';
      end.textContent = 'この場面はここまでです。役を交代して練習できます。';
      content.append(end);
    }
    focusTitle();
  }

  // 自分の台詞は表示する段階になるまで DOM に入れない（読み上げでも答えを伏せる）。
  function showPrompt(line) {
    const card = document.createElement('section');
    card.className = 'rp-self';
    card.dataset.speaker = line.role;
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
    hide.onclick = () => { stop(); reset(); hint.focus(); };
    hint.onclick = () => {
      if (level === 2) { speak(line, hint); return; }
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
    content.append(card);
  }

  open.onclick = enter;
  practice.querySelector('.rp-back').onclick = leave;
  swap.onclick = () => begin(otherRole());
  next.onclick = () => index === lines.length ? begin(role) : move();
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
  window.addEventListener('pagehide', stop);
  if (location.hash === '#role') enter();
})();
