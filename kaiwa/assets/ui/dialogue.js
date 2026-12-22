/* 会話・第2課本文のみ。教材の表を読み取り、既存の player.js と ui.js の操作を再利用する。 */
(function () {
  'use strict';
  const stage = document.querySelector('.kd-stage');
  const rail = document.querySelector('.kd-rail');
  const select = document.getElementById('language_1');
  const player = window.KDPlayer;
  if (!stage || !rail || !select || !player || document.documentElement.dataset.site !== 'kaiwa') return;

  // 一文を一つの行にまとめる。スピーカーが一文のボタンで、行の空いた所を押しても同じ。
  // 中の語と文法の印は reader.js が押せるようにするので、行そのものは button にしない。
  const source = Array.from(stage.querySelectorAll('.ui-text [id$="_ch"]'));
  const lines = source.map(ch => {
    const prefix = ch.id.slice(0, -3);
    const py = document.getElementById(prefix + '_py');
    const jp = document.getElementById(prefix + '_jp');
    const parts = ch.textContent.trim().match(/^([AB])[:：]\s*(.+)$/);
    if (!parts || !py || !jp || !py.closest('tr') || !jp.closest('tr')) return null;
    const line = document.createElement('div');
    line.className = 'dlg-line';
    line.dataset.role = parts[1];
    line.id = ch.id;
    line.setAttribute('onclick', 'fileStart(this.id)');
    line.innerHTML =
      '<span class="dlg-role"></span><span class="dlg-bubble">' +
      '<button type="button" class="dlg-say"><svg aria-hidden="true" viewBox="0 0 24 24" class="dlg-sound">' +
      '<path class="dlg-speaker" d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 5q7 7 0 14"/>' +
      '<path class="dlg-wave" d="M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4"/></svg></button>' +
      '<span class="dlg-zh" lang="zh-CN"></span></span>';
    line.querySelector('.dlg-role').textContent = parts[1];
    line.querySelector('.dlg-say').setAttribute('aria-label', (source.indexOf(ch) + 1) + ' 文目を聞く');
    line.querySelector('.dlg-zh').textContent = parts[2];
    [py, jp].forEach(aux => {
      // td_* は表示選択用、*_py / *_jp はプレーヤーのハイライト用。
      const row = document.createElement('span');
      row.id = aux.closest('tr').id;
      const text = document.createElement('span');
      text.id = aux.id;
      text.textContent = aux.textContent.trim().replace(/\s+/g, ' ');
      row.append(text);
      line.querySelector('.dlg-bubble').append(row);
    });
    return line;
  });

  const pager = stage.querySelector('.kd-pager');
  const homework = rail.querySelector('.kd-rail-mods a[href$="-l.html"]');
  const lesson = rail.querySelector('.kd-rail-cur-zh');
  const play = stage.querySelector('input[onclick^="playAllRadioList"]');
  const stop = stage.querySelector('input[onclick^="myrefresh"]');
  const options = stage.querySelectorAll('.kd-console-sub [data-popt]');
  const next = stage.querySelector('.ui-text a.ui-btn--next, .ui-text a.ui-btn--prev');
  const vocab = stage.querySelector('.kd-next-step');
  // 構成が異なる教材では元の本文と操作を残す。
  if (!lines.length || lines.includes(null) || !pager || !homework || !lesson || !play || !stop ||
      !options.length || !next) return;

  const title = document.createElement('h1');
  title.innerHTML = '<a><span aria-hidden="true">‹</span> 第2課 <strong lang="zh-CN"></strong></a>';
  title.firstChild.href = lesson.getAttribute('href');
  title.querySelector('strong').textContent = lesson.textContent;
  rail.querySelector('.kd-rail-brand').replaceWith(title);
  const task = document.createElement('a');
  task.className = 'dlg-task';
  task.textContent = '宿題へ ›';
  task.href = homework.getAttribute('href');
  rail.querySelector('.kd-rail-actions').before(task);

  // 初めての学生には両方表示。既存の保存値は player.js の DOMContentLoaded で復元する。
  select.hidden = true;
  select.value = 'everything';
  const aids = document.createElement('div');
  aids.className = 'dlg-aids';
  aids.innerHTML = '<button type="button">ピンイン</button><button type="button">日本語</button>';
  const [pinyin, japanese] = aids.children;
  function syncAids(mode) {
    select.value = mode;
    pinyin.setAttribute('aria-pressed', mode === 'pinyin' || mode === 'everything');
    japanese.setAttribute('aria-pressed', mode === 'japanese' || mode === 'everything');
  }
  aids.addEventListener('click', event => {
    if (event.target.tagName !== 'BUTTON') return;
    const button = event.target;
    button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
    const py = pinyin.getAttribute('aria-pressed') === 'true';
    const jp = japanese.getAttribute('aria-pressed') === 'true';
    window.setViewItem(py && jp ? 'everything' : py ? 'pinyin' : jp ? 'japanese' : 'chinese');
  });
  document.addEventListener('kd:viewchange', event => syncAids(event.detail));
  syncAids(select.value);
  pager.querySelector('.kd-pager-lbl').textContent = '場面';
  pager.append(aids);
  const dialogue = document.createElement('main');
  dialogue.className = 'dlg-script';
  dialogue.setAttribute('aria-label', '会話本文');
  dialogue.append(...lines);
  next.textContent = next.classList.contains('ui-btn--next') ? '次の場面へ →' : '← 前の場面へ';

  // 再生中も「停止」と現在位置は表示したまま。リピート・シャドーの既存設定も引き継ぐ。
  const footer = document.createElement('footer');
  footer.className = 'dlg-audio';
  footer.innerHTML =
    '<div class="dlg-controls"><div class="dlg-state" role="status"></div>' +
    '<button type="button" class="dlg-settings" aria-expanded="false" aria-controls="dlg-options"></button></div>' +
    '<div id="dlg-options" hidden></div>';
  const status = footer.querySelector('.dlg-state');
  const panel = footer.querySelector('#dlg-options');
  const settings = footer.querySelector('.dlg-settings');
  panel.append(...options);
  function syncRate() {
    const opts = player.opts();
    settings.textContent = opts.rate + '× ' + (panel.hidden ? '⌃' : '⌄');
    settings.setAttribute('aria-label', '再生設定　速度 ' + opts.rate + '倍、リピート、シャドー');
    settings.classList.toggle('is-on', opts.loop || opts.shadow);
  }
  settings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    settings.setAttribute('aria-expanded', !panel.hidden);
    syncRate();
  });
  document.addEventListener('kd:playeropts', syncRate);
  syncRate();

  // ボタンの表示は単文・全文とも一つ。単文の時も同じ位置で停止できる。
  stop.value = '停止';
  status.before(play, stop);
  function syncPlayback() {
    const line = dialogue.querySelector('.dlg-line.kd-playing');
    const hadFocus = document.activeElement === play || document.activeElement === stop;
    play.hidden = !!line;
    stop.hidden = !line;
    if (hadFocus) (line ? stop : play).focus({ preventScroll: true });
    if (!line) {
      status.innerHTML = '全 ' + lines.length + ' 文<small>' +
        (dialogue.classList.contains('rd-tap') ? '単語をタップで発音' : 'タップで一文ずつ') + '</small>';
      return;
    }
    // 全文のスクロールは player.js が担当。単文も訳まで表示する。
    if (player.state().pos < 0) line.scrollIntoView({ block: 'nearest' });
    const step = lines.indexOf(line) + 1;
    const cue = line.classList.contains('kd-shadow') ? 'あなたの番' : '再生中';
    status.textContent = line.dataset.role + '　' + cue + '　' + step + ' / ' + lines.length;
    const bar = document.createElement('span');
    bar.className = 'dlg-progress';
    bar.style.setProperty('--played', (100 * step / lines.length) + '%');
    status.append(bar);
  }
  const watch = new MutationObserver(syncPlayback);
  lines.forEach(line => watch.observe(line, { attributes: true, attributeFilter: ['class'] }));
  syncPlayback();
  window.addEventListener('pagehide', window.myrefresh);

  stage.replaceChildren(select, pager, dialogue, next);
  if (vocab) stage.append(vocab);
  stage.after(footer);
  document.body.classList.add('dlg-reader');
})();
