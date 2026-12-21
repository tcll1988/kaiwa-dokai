/* 宿題の表示のみ。集計・結果・音声・配布ファイルの参照は教材側のものを使う。 */
(() => {
  'use strict';
  const stage = document.querySelector('.kd-stage');
  const lesson = location.pathname.match(/\/(\d+)k-l(?:\d*-\d+|-o)?\.html$/);
  const course = window.UI_LESSONS;
  if (!stage || stage.classList.contains('hw-book') || !lesson || !course) return;
  const number = lesson[1];
  const courseName = course.site === 'dokai' ? '読解' : '会話';
  const title = course.titles[number] || '第' + number + '課';
  const find = selector => stage.querySelector(selector);
  function create(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }
  function heading(label, action) {
    const head = create('header', 'hw-heading');
    const description = create('div');
    const context = create('p', 'hw-context', courseName + '　第' + number + '課 ');
    const zh = create('span', '', title.replace(/^第\d+課\s*/, ''));
    zh.lang = 'zh-CN';
    context.append(zh);
    description.append(context, create('h1', '', label));
    head.append(description, action);
    return head;
  }
  // 既存の問題一覧リンクはすべてそのまま。正解したページがあれば、その次の未正解にも進める。
  function nextQuestion(exercises) {
    let record;
    try { record = JSON.parse(localStorage.getItem('kd-progress')); } catch (_) { return; }
    if (!record || typeof record !== 'object') return;
    for (const link of exercises) {
      const key = link.getAttribute('href').match(/^(\d+k-l(\d+))-1\.html$/);
      const set = key && course.sets[key[1]];
      if (!set || set[0] !== set[1]) continue;
      const dir = decodeURIComponent(new URL('.', link.href).pathname);
      for (let page = 1; page <= set[0]; page++) {
        const file = key[1] + '-' + page + '.html';
        const answered = record[dir + file];
        if (Array.isArray(answered) && answered.length) continue;
        const resume = create('a', 'hw-resume', '未正解から続ける　問題 ' + key[2] + '-' + page);
        resume.href = file;
        return resume;
      }
    }
  }
  function menu() {
    const exercises = Array.from(stage.querySelectorAll('a.kd-hw-link:not(.kd-hw-submit)'));
    const instructions = find('.kd-hw-submit');
    const meter = find('.kd-hero-meter');
    const back = find('.ui-btn--back');
    if (!exercises.length || !instructions || !meter || !back) return;

    const sheet = create('div', 'hw-menu-grid');
    const list = create('nav', 'hw-list');
    list.setAttribute('aria-label', '練習問題を選ぶ');
    const score = create('section', 'hw-score');
    const scoreText = meter.querySelector('span:last-child');
    score.append(create('h2', '', '練習問題'), meter);
    if (scoreText && parseInt(scoreText.textContent, 10) > 0) {
      const resume = nextQuestion(exercises);
      if (resume) score.append(resume);
    }
    list.append(score);
    for (const link of exercises) {
      const key = link.getAttribute('href').match(/-l(\d+)-1\.html$/);
      const badge = link.querySelector('.kd-hw-idx');
      const text = link.querySelector('.kd-hw-tt');
      const kind = link.querySelector('.kd-hw-kind');
      if (key && badge && text && kind) {
        link.setAttribute('aria-label', '問題 ' + key[1] + '　' + kind.textContent + '　' +
          (link.querySelector('.kd-prog')?.getAttribute('aria-label') || ''));
        const parts = kind.textContent.match(/^(.+?)（(.+?)）$/);
        badge.textContent = key[1].padStart(2, '0');
        const name = parts ? parts[1] : kind.textContent;
        const topic = create('span', 'hw-topic');
        name.split('・').forEach((part, i) => {
          if (i) topic.append('・');
          topic.append(create('span', '', part));
        });
        text.replaceChildren(topic);
        if (parts) text.append(create('span', 'kd-hw-kind', parts[2]));
      } else if (badge && text && /^\d+k-l-1\.html$/.test(link.getAttribute('href'))) {
        // 読解の朗読練習は正解数に含めず、元の問題番号だけをそろえる。
        const reading = link.querySelector('.kd-prog');
        const topic = text.textContent.trim().match(/^問題\s*(\d+)$/);
        if (topic && reading) {
          link.setAttribute('aria-label', topic[0] + '　' + reading.textContent);
          badge.textContent = topic[1].padStart(2, '0');
          text.textContent = reading.textContent;
          reading.remove();
        }
      }
      list.append(link);
    }
    const note = create('aside', 'hw-about');
    note.append(create('h2', '', '提出するには'),
      create('p', '', 'このブラウザーでの正解数は、先生には送信されません。提出用のExcelに答えを記入して保存し、授業で指定された提出先に提出してください。'),
      back);
    instructions.textContent = 'Excel・提出手順';
    instructions.classList.add('hw-link');
    sheet.append(list, note);
    stage.replaceChildren(heading('宿題', instructions), sheet);
  }
  function download() {
    const file = find('.kd-excel-download');
    const instructions = find('.kd-done-submit');
    const destination = find('.kd-submit-steps li:last-child');
    const back = find('.kd-done-back a');
    const score = find('.kd-done-sub b');
    const remaining = find('.kd-done-left');
    const review = find('.kd-btn--gacha');
    if (!file || !instructions || !destination || !back || !score || !review) return;
    const grid = create('div', 'hw-download-grid');
    const head = heading('提出の手順', back);
    back.classList.add('hw-link');
    // このページの教材に書かれた提出先をそのまま表示。ダウンロードは送信扱いにしない。
    const steps = create('ol', 'hw-guide');
    function step(name, description) {
      const item = create('li');
      item.append(create('h2', '', name), create('p', '', description));
      steps.append(item);
      return item;
    }
    const first = step('Excelをダウンロード', 'パソコンにこの課の提出用ファイルを保存します。');
    const note = create('p', 'hw-caution', 'ダウンロードだけでは提出は完了しません。');
    note.id = 'hw-caution';
    file.textContent = '提出用Excelをダウンロード';
    file.setAttribute('aria-describedby', note.id);
    first.append(file, note);
    step('答えを記入して保存', '全問の答えを入力します。サイトの A・B と Excel の ①・② は対応しないことがあります。選択肢の内容を確認してください。');
    step('保存したファイルを提出', destination.textContent.trim().replace(/提出する$/, '提出します。') +
      'このページからは送信されません。');
    instructions.replaceChildren(steps);
    instructions.removeAttribute('id');
    const aside = create('aside', 'hw-about');
    aside.append(create('h2', '', '練習の記録'), create('p', 'hw-count', '正解　' + score.textContent + ' 問'),
      create('p', '', 'このブラウザーでの記録です。先生への送信やExcelへの転記は自動では行われません。'));
    if (remaining) {
      const details = create('details');
      details.append(create('summary', '', '未正解の問題を見る'), remaining);
      aside.append(details);
    }
    aside.append(review);
    grid.append(instructions, aside);
    stage.id = 'kd-submit';
    stage.replaceChildren(head, grid);
    // 古い手順見出しへの既存リンクでも、教材名と手順を一緒に読めるようにする。
    if (location.hash === '#kd-submit') window.scrollTo(0, 0);
  }
  // 表の行に役目の名前を付ける（番号・問題文・語句・記入欄）。文字は変えない。
  const FIELD = 'input,button,select,label,a,img';
  const kana = /[\u3041-\u30fa]/;
  function dress(table) {
    let ask;
    for (const row of Array.from(table.rows)) {
      const cells = Array.from(row.cells);
      const plain = cell => !/kd-|ui-navrow/.test(cell.className);
      const words = cell => cell.textContent.replace(/\s+/g, ' ').trim();
      cells.forEach(cell => {
        if (!cell.querySelector('input,button,label,a') && words(cell)) cell.lang = kana.test(words(cell)) ? 'ja' : 'zh-CN';
      });
      const [first, second] = cells;
      if (!first) { row.classList.add('hw-void'); continue; }
      if (cells.length === 2 && plain(first) && !first.querySelector(FIELD)) {
        if (/^[\d０-９①-⑳()（）.．]{0,4}$/.test(words(first))) {
          row.classList.add('hw-q');
          first.classList.add('hw-no');
          first.hidden = !words(first);
          // 「２」「①」「3」が混ざっているので、丸の中の数字は同じ形にそろえる。
          if (!first.hidden) first.textContent = words(first).normalize('NFKC').replace(/[().\s]/g, '');
          second.classList.add('hw-stem');
          second.classList.remove('kd-prose-cell');
        } else first.classList.add('hw-label');
        continue;
      }
      if (cells.length !== 1) continue;
      // 見えるものがない行（隠した選択欄だけ・空の行）は間を空けない。
      if (!words(first) && !first.querySelector('input,button,label,select:not(.kd-select-hidden)')) { row.classList.add('hw-void'); continue; }
      if (first.querySelector(FIELD) || !plain(first) && !first.matches('.kd-prose-cell')) {
        if (first.querySelector('select.kd-select-hidden') && !first.querySelector('input,button,label')) row.classList.add('hw-void');
        continue;
      }
      if (first.querySelector('font[size="15"]')) { first.classList.add('hw-word'); continue; }
      // 「1这种 2喜欢 3颜色」のような語句は 1 語ずつの札に。元の文字と一致するときだけ置き換える。
      const parts = words(first).match(/\d+\s*[^\d\s]+/g);
      if (parts && parts.length > 1 && parts.join('').replace(/\s/g, '') === words(first).replace(/\s/g, '')) {
        first.classList.add('hw-words');
        first.replaceChildren(...parts.map(part => {
          const [, n, word] = part.match(/^(\d+)\s*(.+)$/);
          const chip = create('span', 'hw-chip');
          chip.append(create('b', '', n), create('span', '', word));
          return chip;
        }));
      } else if (/^[\d０-９]+[)）]/.test(words(first))) {
        // 「１） 这种有点儿贵。」は問題文。語群より上に置く。
        first.classList.add('hw-ask');
        ask = row;
      } else if (plain(first)) first.classList.add('hw-text');
    }
    const top = table.rows[0];
    if (ask && ask !== top && ask.parentNode === top.parentNode) top.before(ask);
  }
  function exercise() {
    const table = find('table[border="1"]');
    const toolbar = find('.kd-pill');
    const pages = find('.kd-steps');
    if (!table || !toolbar || !pages) return;
    pages.setAttribute('role', 'navigation');
    pages.setAttribute('aria-label', '問題番号で移動');
    const label = toolbar.querySelector('.kd-pill-title');
    if (label) {
      label.setAttribute('role', 'heading');
      label.setAttribute('aria-level', '1');
      label.textContent = label.textContent.trim().replace(/\s*\((.+)\)/, '　$1');
    }
    toolbar.querySelector('.kd-pill-ok')?.removeAttribute('aria-hidden');
    dress(table);
    // 既存の確認処理・キー操作・入力要素は置き換えない。
    const fields = table.querySelectorAll('input[type="text"],input:not([type])');
    fields.forEach((input, i) => {
      if (!input.hasAttribute('aria-label') && !input.labels?.length) {
        input.setAttribute('aria-label', '解答欄' + (fields.length > 1 ? ' ' + (i + 1) : ''));
      }
    });
    const select = table.querySelector('select.kd-select-hidden');
    if (select) {
      table.querySelectorAll('button.kd-key[data-opt]').forEach(button => {
        const option = Array.from(select.options).find(item => item.value === button.dataset.opt);
        const word = option?.textContent.trim();
        if (!word || word === button.dataset.opt) return;
        const text = create('span', '', word);
        text.lang = 'zh-CN';
        button.append(text);
      });
      table.querySelectorAll('.kd-keypad').forEach(pad => pad.classList.toggle('hw-keys-short', !pad.querySelector('span')));
    }
    // キーボード操作のため、ラジオボタンの既存クリック処理へ矢印移動をつなぐ。
    const options = Array.from(table.querySelectorAll('[role="radio"]'));
    options.forEach((option, i) => {
      if (option.matches('td.kd-opt-val[data-opt]') && !option.hasAttribute('aria-label')) {
        option.setAttribute('aria-label', option.dataset.opt + '　' + option.textContent.trim());
      }
      option.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const direction = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 :
          ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
        if (!direction) return;
        e.preventDefault();
        const next = options[(i + direction + options.length) % options.length];
        next.focus();
        next.click();
      });
    });
    // 大きな単独の見出し語はピンイン解答欄の直前に置く。
    const kanji = table.querySelector('font[size="15"]')?.closest('tr');
    const inputRow = table.querySelector('.kd-short-input')?.closest('tr');
    if (kanji && inputRow && kanji !== inputRow && kanji.parentNode === inputRow.parentNode &&
        !kanji.querySelector('input,select,button,a')) inputRow.before(kanji);
    const nextLink = find('a.ui-btn--next');
    if (!nextLink) return;
    const last = nextLink.matches('[href$="-l-o.html"]');
    if (last) nextLink.textContent = 'Excel・提出手順';
    document.addEventListener('kd:progress', () => {
      const shortcut = find('#kdAfterOk');
      if (!shortcut) return;
      if (last) shortcut.textContent = nextLink.textContent;
      // 短い問題では隣り合う同一の「次へ」を一つに。長文では解答直下の近道も残す。
      const gap = nextLink.getBoundingClientRect().top - shortcut.getBoundingClientRect().bottom;
      if (gap >= -1 && gap < 80 && shortcut.href === nextLink.href) {
        shortcut.classList.add('hw-duplicate');
        nextLink.scrollIntoView({block: 'nearest'});
      }
    });
  }

  if (document.body.classList.contains('ui-hwmenu')) menu();
  else if (document.body.classList.contains('ui-done')) download();
  else if (document.body.classList.contains('ui-exercise')) exercise();
  else return;
  stage.classList.add('hw-book');
})();
