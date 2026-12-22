/* 初級中国語・学習手帳。教材リンクと既存の進捗集計、テーマ切替を再利用する。 */
(() => {
  'use strict';
  const d = document, body = d.body, state = window.KDHandbook;
  if (!state) return;
  const { site, lesson, type, progress, gacha } = state;
  const name = site === 'dokai' ? '読解' : '会話';
  const q = (s, el = d) => el.querySelector(s);
  const qa = (s, el = d) => Array.from(el.querySelectorAll(s));
  const make = (tag, cls, markup) => {
    const node = d.createElement(tag);
    node.className = cls;
    if (markup) node.innerHTML = markup;
    return node;
  };
  function link(href, cls, markup) {
    const a = make('a', cls, markup);
    a.setAttribute('href',href);
    return a;
  }
  function text(el, value) { el.textContent = value; return el; }
  // 日本語の行に混じる中国語の課名を lang 付きにする（字形を日本の漢字と混ぜないため）。
  function markTitle(el, title) {
    const value = el.textContent, at = title ? value.indexOf(title) : -1;
    if (at < 0) return el;
    const zh = d.createElement('span');
    zh.lang = 'zh-CN';
    el.replaceChildren(value.slice(0, at), text(zh, title), value.slice(at + title.length));
    return el;
  }
  // 日本語の説明の中で“ ”に入った中国語も、同じように簡体字の字形で見せる。
  function quoteZh(root) {
    if (!root) return;
    const walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (/“[^”]*”/.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      if (node.parentNode.closest('[lang^="zh"]')) return;
      const parts = node.nodeValue.split(/“([^“”]*)”/).flatMap((part, i) => {
        if (!(i % 2)) return [part];
        if (!part || /[\u3041-\u30fa]/.test(part)) return ['“' + part + '”'];
        const zh = d.createElement('span');
        zh.lang = 'zh-CN';
        return ['“', text(zh, part), '”'];
      });
      node.replaceWith(...parts);
    });
  }
  const strokes = {
    back: 'M14 5l-7 7 7 7', arrow: 'M4 12h16m-7-7 7 7-7 7', go: 'M9 5l7 7-7 7',
    note: 'M5 21h14V4H5zM9 3v3m6-3v3M9 11h6m-6 4h4',
    words: 'M5 20H3V4h9v3M8 8h13v13H8zM12 12h5m-5 4h3',
    chat: 'M7 13H3V4h13v4M9 10h12v8h-3v3l-4-3H9z',
    grammar: 'M4 5h16M4 12h9M4 19h8M16 17l2 2 4-5',
    read: 'M12 6c-3-2-6-2-10-2v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v14',
    edit: 'M19 14v6H4V5h7m4 0 4 4M9 15l1-4 8-8 4 4-8 8-5 1z',
    pin: 'M6 3h12v18l-6-4-6 4z', down: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    plus: 'M5 12h14M12 5v14', check: 'M4 12l6 6L21 6',
    pieces: 'M6 19a9 9 0 1 1 12 0 9 9 0 0 1-12 0M3 11c4 3 12 4 18 2M7 8l2-2',
    hat: 'M2 9l10-5 10 5-10 5zM6 12v5c4 3 8 3 12 0v-5M22 9v7'
  };
  function icon(key) {
    return '<svg class="hb-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + strokes[key] + '"/></svg>';
  }
  // コースの絵は白い丸の中のアイコン。装飾なので読み上げない。
  function cover(key) {
    return '<span class="hb-cover" aria-hidden="true">' + icon(key === 'kaiwa' ? 'chat' : 'read') + '</span>';
  }
  function mark() {
    return '<svg class="hb-mark" viewBox="0 0 42 42" aria-hidden="true"><rect width="42" height="42" rx="13" fill="var(--c-text)"/><path d="M11 14.5h20v11.5H11zM21 8.5v25" stroke="var(--c-text-on)" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function meter(stats) {
    const value = stats.total ? Math.min(100, 100 * stats.done / stats.total) : 0;
    return '<span class="hb-stats"><span class="hb-track" aria-hidden="true"><i style="width:' + value + '%"></i></span><span>正解 ' + stats.done + ' / ' + stats.total + ' 問</span></span>';
  }
  function reviewRow(a) {
    const gs = gacha();
    a.className = 'hb-review';
    a.innerHTML = '<span class="hb-swatch">' + icon('pieces') + '</span><span><b>単語ガチャ</b><small>' +
      gs.coins + ' コイン　·　図鑑 ' + gs.owned + ' / ' + gs.total + ' 語</small></span>' + icon('go');
    return a;
  }
  function portal() {
    const main = q('main'), tools = q('.kd-p-tools'), teacher = q('.kd-portal-foot'), resume = q('.kd-resume');
    const volumes = ['kaiwa','dokai'].map(s => q('.kd-vol--'+s));
    const review = q('.kd-gacha-ticket'), mistakes = q('.kd-mistake-trigger');
    if (!main || !tools || volumes.includes(null) || !review) return;
    const header = make('header','hb-mast');
    header.innerHTML = '<div class="hb-brand">' + mark() + '<h1>初級中国語<small>愛知淑徳大学</small></h1></div>';
    header.append(tools);
    const inner = make('div','hb-home');
    const courses = make('nav','hb-volumes');
    courses.setAttribute('aria-label','コースを選ぶ');
    let done = 0;
    volumes.forEach((a,i) => {
      const key = i ? 'dokai' : 'kaiwa', stats = progress(key,0);
      done += stats.done;
      a.className = 'hb-volume hb-'+key;
      a.innerHTML = '<div class="hb-volume-info"><span class="hb-small">全 14 課</span><strong>' + (i ? '読解' : '会話') +
        '</strong><span class="hb-caption">' + (i ? '文章を読む・聞く' : '音声を聞く・話す') + '</span>' +
        (stats.done ? meter(stats) : '<span class="hb-forward">課を選ぶ' + icon('arrow') + '</span>') +
        '</div>' + cover(key);
      courses.append(a);
    });
    if (resume) {
      const s = q('.kd-resume-title',resume).textContent.replace('初級中国語','').replace(/ から$/,'');
      resume.className = 'hb-resume' + (done ? ' is-progress' : '');
      resume.innerHTML = '<span><b>' + (done ? '前回の続き' : '前回開いたページ') + '</b><span></span></span><span class="hb-resume-go">'+icon('arrow')+'</span>';
      markTitle(text(q('span > span',resume),s), (s.match(/「(.+?)」/) || [])[1]);
      if (done) inner.append(resume);
    }
    inner.append(courses);
    if (resume && !done) inner.append(resume);
    const extras = make('section','hb-tools','<h2>復習</h2>');
    if (mistakes) {
      const count = mistakes.textContent.match(/(\d+)\s*問/);
      mistakes.innerHTML='<span class="hb-swatch">'+icon('note')+'</span><span><b>復習ノート</b><small>間違えた問題'+
        (count ? '　'+count[1]+' 問' : '')+'</small></span>'+icon('go');
      mistakes.classList.add('hb-review');
      extras.append(mistakes);
    }
    extras.append(reviewRow(review));
    inner.append(extras);
    const guide = make('details','hb-how','<summary>使い方と学習記録'+icon('plus')+'</summary>'+
      '<ol><li>コースと課を選び、本文で一文ずつ音声を聞きます。</li><li>単語・文法を確認し、宿題で答え合わせをします。</li><li>間違えた問題は復習ノートで、単語は単語ガチャで復習します。</li></ol>'+
      '<p>正解の記録とコインは、このブラウザーに保存されます。別の端末には引き継がれません。</p>');
    inner.append(guide);
    if (teacher) {
      const a = q('a',teacher);
      teacher.className = 'hb-teacher';
      a.innerHTML = icon('hat') + '<span>先生向け</span>授業アイデアガチャ' + icon('go');
      inner.append(teacher);
    }
    main.replaceChildren(header, inner);
    d.title = '初級中国語｜会話・読解';
    body.classList.add('hb-portal');
  }

  function rail() {
    const rail = q('.kd-rail');
    if (!rail) return;
    const top = q('.kd-rail-pill--top',rail), hub = q('.kd-rail-cur-zh',rail), brand = q('.kd-rail-brand, h1 a',rail);
    const menu = q('.kd-rail-toggle-lessons',rail);
    rail.setAttribute('aria-label','学習メニュー');
    rail.classList.add('hb-rail');
    if (brand && top) {
      // 本文から1回で課トップに、メニューから直接課一覧に戻れるようにする。
      if (lesson && type !== 'hub') {
        const list = site === 'dokai' ? '../../../d1.html' : '../../../k1.html';
        q('.kd-rail-more',rail).prepend(link(list, 'kd-rail-pill',name+'の課一覧'));
      }
      if (type==='index') brand.href=top.getAttribute('href');
      else if (type!=='hub' && hub) brand.href=hub.getAttribute('href');
      brand.classList.add('hb-back');
      brand.innerHTML = icon('back') + '<span>' + (type==='index' ? 'コース' : name) +
        (type==='index' ? '' : type==='hub' ? 'の課一覧' : ' <b>第'+lesson+'課</b>')+'</span>';
      if (lesson && type!=='hub') brand.setAttribute('aria-label',name+' 第'+lesson+'課の教材へ戻る');
    }
    const gachaLabel = q('.kd-rg-lbl',rail);
    if (gachaLabel) text(gachaLabel, '単語ガチャ');
    // 第2課の本文だけにあった「宿題」の近道は、全ページ共通のタブに置き換える。
    q('.dlg-task',rail)?.remove();
    if (menu) {
      const pane = q('.kd-rail-matrix-wrap',rail);
      pane.id = 'hb-lesson-menu';
      menu.setAttribute('aria-controls',pane.id);
      function labelMenu() {
        menu.setAttribute('aria-label',rail.classList.contains('is-open')?'メニューを閉じる':'メニューを開く');
      }
      labelMenu(); menu.addEventListener('click',labelMenu);
      d.addEventListener('keydown', e => {
        if (e.key==='Escape' && rail.classList.contains('is-open') && !q('#kdMistakeModal')) {
          menu.click(); menu.focus();
        }
      });
    }
  }

  function catalogue() {
    const stage=q('.kd-stage'), nav=q('.ui-lessons'), review=q('.kd-btn--gacha');
    if (!nav || !stage) return;
    const rows=qa('.ui-lesson',nav);
    const hero = make('header','hb-heading','<h1>'+name+'</h1><span>全 14 課</span>');
    const overall=progress(site,0);
    if(overall.done) hero.append(make('div','hb-overall',meter(overall)));
    nav.className='hb-list';
    rows.forEach(a=>{
      const n=Number.parseInt(a.getAttribute('href'),10), stats=progress(site,n);
      const title=q('.kd-pcard-title',a).textContent;
      a.className='hb-lesson';
      a.innerHTML='<span class="hb-no">第'+n+'課</span><b lang="zh-CN"></b>'+
        (stats.done?'<span class="hb-score">'+(stats.done===stats.total?icon('check'):stats.done+'/'+stats.total)+'</span>':'')+icon('go');
      text(q('b',a),title);
      if(stats.done) q('.hb-score',a).setAttribute('aria-label',stats.done+'問正解、全'+stats.total+'問');
    });
    body.classList.add('hb-list-page');
    stage.replaceChildren(hero,nav);
    if(review) stage.append(reviewRow(review));
  }

  function chapter() {
    const stage=q('.kd-stage'), nav=q('.ui-grid'), heading=q('.ui-h'), review=q('.kd-btn--gacha');
    if (!stage || !nav || !heading) return;
    const rows=qa('.ui-card',nav);
    const header=make('header','hb-chapter-title','<span>'+name+'　/　第'+lesson+'課</span><h1 lang="zh-CN"></h1>');
    text(q('h1',header),heading.textContent);
    const info = {
      '本文':[site==='kaiwa'?'chat':'read', site==='kaiwa'?'音声を聞く・役割練習':'文章を読む・音声を聞く'],
      '単語':['words','発音と意味'], '文法':['grammar','使い方と例文'], '宿題':['edit','問題を解く']
    };
    const menu=make('nav','hb-chapter');
    menu.setAttribute('aria-label','この課の教材');
    const homework=make('section','hb-chapter-tasks');
    rows.forEach(a=>{
      const label=q('.ui-card-t',a).textContent;
      const [glyph,description]=info[label];
      a.className='hb-entry hb-entry-'+glyph;
      a.innerHTML=icon(glyph)+'<span><b>'+label+'</b><small>'+description+'</small></span>'+icon('go');
      if(label==='宿題') {
        const stats=progress(site,lesson);
        if(stats.done)q('small',a).innerHTML=meter(stats);
        homework.append(a);
      } else menu.append(a);
    });
    stage.replaceChildren(header,menu,homework);
    if(review) stage.append(reviewRow(review));
    body.classList.add('hb-chapter-page');
  }

  // 本文の札から来たときだけ、元の文に戻る道を上と下に出す（#from=本文のページ/文の番号）
  function backToText() {
    const from = location.hash.match(/^#from=(\d+)(k-h-\d+)\/((?:d1-)?(\d+)k-h-\d+)$/);
    if (!from || from[1] !== String(lesson) || from[4] !== from[1]) return;
    const sheet = q('.kd-grammar-sheet');
    const back = () => link(from[1] + from[2] + '.html#' + from[3] + '_ch', 'hb-return', icon('back') + '<span>本文の続きへ戻る</span>');
    sheet.before(back());
    sheet.after(back());
  }

  if (type==='portal') portal();
  else {
    rail();
    if (type==='index') catalogue();
    if (type==='hub') chapter();
    if (type==='vocab') qa('.kd-stage h1').forEach(h => markTitle(text(h, h.textContent.trim()), state.title));
    if (type==='grammar' && q('.kd-grammar-banner')) {
      markTitle(q('.kd-grammar-banner'), state.title);
      q('.kd-grammar-sheet > div[align="center"] > p')?.classList.add('hb-point');
      quoteZh(q('.kd-grammar-sheet'));
      backToText();
    }
    if (type==='grammar-list' && q('.kd-section-head h2')) {
      markTitle(text(q('.kd-section-head .kd-kicker'), name+'　第'+lesson+'課 '+(state.title || '')), state.title);
      text(q('.kd-section-head h2'), '文法');
      quoteZh(q('.kd-stage table'));
      qa('.kd-stage th a').forEach(a => {
        const label = make('span','');
        label.append(...a.childNodes);
        a.append(label);
      });
    }
  }
})();
