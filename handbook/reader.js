/* 会話・読解の本文だけ。音声、表示設定、役割練習は既存の処理に任せる。 */
(() => {
  'use strict';
  const body = document.body;
  const stage = document.querySelector('.kd-stage');
  const lesson = location.pathname.match(/\/(\d+)k-h-\d+\.html$/);
  const player = window.KDPlayer;
  if (!stage || !player || !lesson || !body.matches('.ui-reader:not(.ui-vocab,.hb-reader)')) return;

  const isTalk = document.documentElement.dataset.site === 'kaiwa';
  const subject = window.UI_LESSONS?.titles?.[lesson[1]]?.replace(/^第\d+課\s*/, '') ||
    document.querySelector('.kd-rail-cur-zh')?.textContent;
  const select = stage.querySelector('#language_1');
  const pager = stage.querySelector('.kd-pager');
  const practice = stage.querySelector('.rp-open');
  const existing = stage.querySelector('.dlg-script');
  const table = stage.querySelector('.ui-text');
  const play = stage.querySelector('input[onclick^="playAllRadioList"]');
  const stop = stage.querySelector('input[onclick^="myrefresh"]');
  const options = stage.querySelectorAll('.kd-console-sub [data-popt]');
  if (!select || !subject || (!existing && (!table || !play || !stop || !options.length))) return;
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  // 一文ごとに本文の役名を読む。交互に話すことは前提にしない。
  function conversation() {
    const list = make('main', 'dlg-script');
    list.setAttribute('aria-label', '会話本文');
    for (const ch of table.querySelectorAll('[id$="_ch"]')) {
      const pair = ch.textContent.trim().match(/^([AB])\s*[:：]\s*([\s\S]+)$/);
      const key = ch.id.slice(0, -3);
      if (!pair) return null;
      const button = make('button', 'dlg-line');
      button.type = 'button';
      button.dataset.role = pair[1];
      button.id = ch.id;
      button.setAttribute('onclick', ch.getAttribute('onclick'));
      const bubble = make('span', 'dlg-bubble');
      const zh = make('span', 'dlg-zh', pair[2].trim());
      zh.lang = 'zh-CN';
      bubble.append(zh);
      for (const suffix of ['py', 'jp']) {
        const label = document.getElementById(key + '_' + suffix);
        const row = label?.closest('tr');
        if (!row) return null;
        const aux = make('span', 'rd-aux');
        aux.id = row.id;
        aux.style.display = row.style.display;
        const text = make('span', '', label.textContent.trim().replace(/\s+/g, ' '));
        text.id = label.id;
        aux.append(text);
        bubble.append(aux);
      }
      button.append(make('span', 'dlg-role', pair[1]), bubble);
      list.append(button);
    }
    return list;
  }

  // 読解の段落単位を維持する。文のタップ、キー操作、音声 ID を既存のまま移す。
  function article() {
    const list = make('article', 'rd-article');
    list.setAttribute('aria-label', '読解本文');
    let paragraph;
    for (const row of table.querySelectorAll('tr[id^="td_"]')) {
      const code = row.id.slice(3, 5);
      if (code === 'ch') {
        paragraph = make('section', 'rd-paragraph');
        const n = list.children.length + 1;
        const num = make('span', 'rd-number', String(n).padStart(2, '0'));
        num.setAttribute('aria-hidden', 'true');
        paragraph.append(num);
        list.append(paragraph);
      }
      if (!paragraph) continue;
      const line = make('p', 'rd-' + code);
      line.id = row.id;
      line.lang = code === 'ch' ? 'zh-CN' : code === 'py' ? 'zh-Latn' : 'ja';
      line.style.display = row.style.display;
      for (const label of row.querySelectorAll('lable[onclick]')) {
        if (code === 'py' && line.children.length) line.append(' ');
        line.append(label);
      }
      paragraph.append(line);
    }
    return list;
  }

  const bodyText = existing || (isTalk ? conversation() : article());
  if (!bodyText) return;
  const lines = Array.from(bodyText.querySelectorAll('[id$="_ch"]'));
  if (!lines.length) return;

  // 保持された設定があれば優先する。会話は初めてでも音と意味をたどれるよう両方を表示。
  function addAids() {
    const buttons = make('div', 'dlg-aids');
    const py = make('button', '', 'ピンイン');
    const jp = make('button', '', '日本語');
    buttons.append(py, jp);
    const sync = mode => {
      select.value = mode;
      py.setAttribute('aria-pressed', mode === 'everything' || mode === 'pinyin');
      jp.setAttribute('aria-pressed', mode === 'everything' || mode === 'japanese');
    };
    for (const btn of [py, jp]) {
      btn.type = 'button';
      btn.onclick = () => {
        const show = b => (b.getAttribute('aria-pressed') === 'true') !== (b === btn);
        window.setViewItem(show(py) ? (show(jp) ? 'everything' : 'pinyin') : (show(jp) ? 'japanese' : 'chinese'));
      };
    }
    document.addEventListener('kd:viewchange', e => sync(e.detail));
    let saved = '';
    try { saved = localStorage.getItem('kd-view-mode'); } catch (_) { /* 記憶できない端末ではページ内だけ */ }
    if (!saved && isTalk) {
      select.value = 'everything';
      bodyText.querySelectorAll('.rd-aux').forEach(el => { el.style.display = ''; });
    }
    sync(select.value);
    return buttons;
  }
  const aids = stage.querySelector('.dlg-aids') || addAids();
  aids.setAttribute('role', 'group');
  aids.setAttribute('aria-label', '表示の切り替え');
  // 一字ごとのピンインと、読んでいる語の表示。データは handbook/text/<コース>-<課>.js。
  // 本文の字とデータの字が一つでも違えばその課のデータは使わず、文の下に一行で出す従来の表示に戻す。
  function addRuby() {
    const text = window.KD_TEXT || {};
    const squeeze = t => t.replace(/\s+/g, '');
    const plan = lines.map(line => {
      const item = text[line.id.slice(0, -3)];
      const box = line.querySelector('.dlg-zh') || line;
      const chars = item?.map(p => Array.isArray(p) ? p[1] : typeof p === 'string' ? p : '').join('');
      return chars && chars === squeeze(box.textContent) ? { line, box, item } : null;
    });
    if (plan.includes(null)) return;

    for (const row of plan) {
      const parts = [];
      row.words = [];
      row.end = row.item[row.item.length - 1];
      let group = null;
      let opening = '';
      for (const p of row.item) {
        if (typeof p === 'number') break;
        if (typeof p === 'string') {
          // 句読点は前の語に、開きの括弧と引用符は次の語に付け、行の頭や終わりに取り残さない
          const [, close, open] = p.match(/^(.*?)([“‘（《]*)$/);
          if (group) group.append(close); else opening += close;
          opening += open;
          if (close) group = null;
          continue;
        }
        const [at, zh, py] = p;
        group = make('span', 'rd-g', opening);
        opening = '';
        const word = make('span', 'rd-w');
        const chars = /^[0-9０-９]+$/.test(zh) ? [zh] : Array.from(zh);
        const reads = chars.length === 1 ? [py] : py.split(' ');
        chars.forEach((c, i) => {
          const cell = make('span', 'rd-c');
          const read = make('span', 'rd-r', reads[i]);
          read.lang = 'zh-Latn';
          cell.append(read, c);
          word.append(cell);
        });
        group.append(word);
        parts.push(group);
        if (at !== null) row.words.push({ at, word });
      }
      row.box.replaceChildren(...parts);
    }
    bodyText.classList.add('rd-ruby');
    const view = mode => bodyText.classList.toggle('rd-nopy', mode !== 'pinyin' && mode !== 'everything');
    document.addEventListener('kd:viewchange', e => view(e.detail));
    view(select.value);

    // 音声の現在位置から語を選ぶ。速度を変えても、くり返しても、位置だけを見るのでずれない。
    let lit = null;
    let frame = 0;
    const seen = el => {
      const a = el.getBoundingClientRect();
      const b = stage.getBoundingClientRect();
      return a.top >= b.top && a.bottom <= b.bottom;
    };
    const light = word => {
      if (word === lit) return;
      const followed = !lit || seen(lit);
      lit?.classList.remove('is-now');
      word?.classList.add('is-now');
      if (word && followed && !seen(word)) word.scrollIntoView({ block: 'center', behavior: 'smooth' });
      lit = word;
    };
    const follow = audio => {
      cancelAnimationFrame(frame);
      const step = () => {
        const now = player.state().current;
        const row = now && plan.find(r => r.line.id === now + '_ch');
        const on = row && !audio.paused && !audio.ended && audio.currentTime < row.end;
        light(on ? row.words.filter(w => w.at <= audio.currentTime + .02).pop()?.word || null : null);
        if (!audio.paused && !audio.ended) frame = requestAnimationFrame(step);
      };
      step();
    };
    for (const type of ['play', 'playing', 'seeked', 'pause', 'ended']) {
      document.addEventListener(type, e => { if (e.target.id === 'audiolocal') follow(e.target); }, true);
    }
  }
  addRuby();
  const heading = make('header', 'rd-heading');
  const title = make(document.querySelector('.kd-rail h1') ? 'h2' : 'h1', 'rd-title', subject);
  title.lang = 'zh-CN';
  heading.append(title);
  if (practice) {
    practice.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4"/></svg>役割練習';
    practice.setAttribute('aria-label', '役割練習　A・B に分かれて話す');
    heading.append(practice);
  }
  const toolbar = make('div', 'rd-tools');
  if (pager) {
    pager.querySelector('.kd-pager-lbl').textContent = isTalk ? '場面' : '本文';
    pager.classList.toggle('rd-long', pager.querySelectorAll('a').length > 2);
    toolbar.append(pager);
  } else {
    toolbar.append(make('span', 'rd-count', '本文　' + lines.length + ' 文'));
  }
  toolbar.append(aids);
  if (isTalk) {
    for (const button of lines) {
      const bubble = button.querySelector('.dlg-bubble');
      let symbol = bubble.querySelector('.dlg-sound');
      if (!symbol) {
        bubble.insertAdjacentHTML('afterbegin', '<svg class="dlg-sound" aria-hidden="true" viewBox="0 0 24 24"></svg>');
        symbol = bubble.querySelector('.dlg-sound');
      }
      symbol.innerHTML = '<path class="dlg-speaker" d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 010 8M19 5a10 10 0 010 14"/>' +
        '<path class="dlg-wave" d="M3 10v4M7.5 5v14M12 8v8M16.5 3v18M21 9v6"/>';
      bubble.querySelector('[id$="_py"]').lang = 'zh-Latn';
    }
  }
  const tail = make('div', 'rd-next');
  for (const item of stage.querySelectorAll('.ui-btn--prev,.ui-btn--next')) {
    const next = item.classList.contains('ui-btn--next');
    const label = isTalk ? '場面' : 'ページ';
    item.textContent = (next ? '次の' : '前の') + label;
    tail.append(item);
  }
  const further = stage.querySelector('.kd-next-step');
  select.hidden = true;
  stage.replaceChildren(select, heading, toolbar, bodyText);
  if (tail.childElementCount) stage.append(tail);
  if (further) stage.append(further);
  body.classList.add('hb-reader', isTalk ? 'hb-talk' : 'hb-prose');

  // 第2課には同じ構成の操作欄があるため、再生状態の監視を重複させない。
  function addPlayer() {
    const bar = make('footer', 'dlg-audio');
    bar.innerHTML = '<div class="dlg-controls"><div class="dlg-state" role="status"></div>' +
      '<button type="button" class="dlg-settings" aria-expanded="false" aria-controls="dlg-options"></button></div>' +
      '<div id="dlg-options" hidden></div>';
    const status = bar.querySelector('.dlg-state');
    const settings = bar.querySelector('.dlg-settings');
    const panel = bar.querySelector('#dlg-options');
    panel.append(...options);
    stop.value = '停止';
    status.before(play, stop);
    const rate = () => {
      const opts = player.opts();
      settings.textContent = opts.rate + '× ' + (panel.hidden ? '⌃' : '⌄');
      settings.setAttribute('aria-label', '再生設定　速度 ' + opts.rate + '倍、リピート、シャドー');
      settings.classList.toggle('is-on', opts.loop || opts.shadow);
    };
    settings.onclick = () => {
      panel.hidden = !panel.hidden;
      settings.setAttribute('aria-expanded', !panel.hidden);
      rate();
    };
    document.addEventListener('kd:playeropts', rate);
    rate();
    stage.after(bar);

    const sync = () => {
      const current = bodyText.querySelector('[id$="_ch"].kd-playing');
      const focused = [play, stop].includes(document.activeElement);
      play.hidden = !!current;
      stop.hidden = !current;
      if (focused) (current ? stop : play).focus({ preventScroll: true });
      if (!current) {
        status.textContent = '全 ' + lines.length + ' 文';
        status.append(make('small', '', 'タップで一文ずつ'));
        return;
      }
      if (player.state().pos < 0) current.scrollIntoView({ block: 'nearest' });
      const number = lines.indexOf(current) + 1;
      const cue = current.classList.contains('kd-shadow') ? 'あなたの番' : '再生中';
      status.textContent = (isTalk ? current.dataset.role + '　' : '') + cue + '　' + number + ' / ' + lines.length;
      const progress = make('span', 'dlg-progress');
      progress.style.setProperty('--played', (number / lines.length * 100) + '%');
      status.append(progress);
    };
    const observer = new MutationObserver(sync);
    lines.forEach(line => observer.observe(line, { attributes: true, attributeFilter: ['class'] }));
    sync();
    window.addEventListener('pagehide', window.myrefresh);
    return bar;
  }
  const footer = document.querySelector('.dlg-audio') || addPlayer();
  footer.querySelector('[data-popt="loop"]').textContent = 'リピート';
  footer.querySelector('[data-popt="shadow"]').textContent = 'シャドー';
  const control = make('div', 'rd-transport');
  const playControls = footer.querySelectorAll('input[type="button"]');
  playControls[0].before(control);
  control.append(...playControls);
  footer.setAttribute('aria-label', '音声の再生');
})();
