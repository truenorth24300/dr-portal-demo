// 検索語と文章の比べ方。企業ディレクトリーと全件一覧で使う。
var drpText = (function () {
  // 全角・半角、大文字・小文字、ひらがな・カタカナ、空白と記号の違いを無くす。氢（簡体字）と氫（繁体字）も同じとみなす。
  function plain(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 96); })
      .replace(/氫/g, '氢').replace(/[\s・･.,，、。'’&＆\-‐–—−()（）「」]/g, '');
  }
  // 文章は読点ごとに分け、前後の語がつながって別の語に当たるのを防ぐ。
  // 比べる形にした1文字ごとに、元の文章での位置（強調に使う）と、英単語の頭かどうか（小文字から大文字に変わる所も頭とみなす）を覚えておく。
  function key(text) {
    var flat = '', at = [], head = [], last = '';
    Array.from(text).reduce(function (i, c) {
      var s = /[、。]/.test(c) ? '|' : plain(c), first = !/[0-9\p{Script=Latin}]/u.test(last) || /\p{Ll}/u.test(last) && /\p{Lu}/u.test(c);
      for (var n = 0; n < s.length; n++) { at.push([i, i + c.length]); head.push(first); }
      flat += s;
      last = c.normalize('NFKC').slice(-1);
      return i + c.length;
    }, 0);
    return { flat: flat, at: at, head: head };
  }
  // 語が当たる位置。英数字3文字までの語（MAN、GEなど）は、英単語の途中（Germanyなど）には当てない。
  function spots(k, word) {
    var short = /^[a-z0-9]{1,3}$/.test(word), found = [];
    for (var i = k.flat.indexOf(word); word && i > -1; i = k.flat.indexOf(word, i + 1)) {
      if (!short || k.head[i]) found.push(i);
    }
    return found;
  }
  function hit(k, word) { return spots(k, word).length > 0; }
  return { plain: plain, key: key, spots: spots, hit: hit };
})();

(function () {
  // 見本・購読案内などのクリックを、種類と、画面のどこから何へ進んだかだけ送る。人や端末の情報は送らない。失敗しても画面の動きには影響させない。
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-click]');
    if (!a || !navigator.sendBeacon) return;
    var sent = { kind: a.dataset.click };
    ['place', 'magazine', 'product', 'article', 'topic'].forEach(function (name) {
      var near = a.closest('[data-' + name + ']');
      if (near) sent[name === 'topic' ? 'theme' : name] = near.getAttribute('data-' + name);
    });
    navigator.sendBeacon(window.drPortal.click, new Blob([JSON.stringify(sent)], { type: 'application/json' }));
  });

  // 上部メニュー。広い画面では項目の下に、狭い画面では「メニュー」ボタンの中に、下位の項目を開く。
  var mast = document.querySelector('.mast'), menu = mast.querySelector('.menu');
  var groups = Array.from(mast.querySelectorAll('nav > ul > li'));
  function open(li, on) {
    li.classList.toggle('open', on);
    li.querySelector('button').setAttribute('aria-expanded', String(on));
  }
  function shut(but) { groups.forEach(function (li) { if (li !== but) open(li, false); }); }
  menu.hidden = false;
  mast.classList.add('ready');
  menu.addEventListener('click', function () { menu.setAttribute('aria-expanded', String(mast.classList.toggle('open'))); });
  groups.forEach(function (li) {
    var hover = false; // マウスを乗せて開いたときは、続けて押しても閉じない。
    li.querySelector('button').addEventListener('click', function () { shut(li); open(li, hover || !li.classList.contains('open')); });
    li.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && menu.offsetParent === null) { shut(li); open(li, true); hover = true; } });
    li.addEventListener('pointerleave', function (e) { if (hover) { open(li, false); hover = false; } });
    li.addEventListener('focusout', function (e) { if (menu.offsetParent === null && !hover && !li.contains(e.relatedTarget)) open(li, false); });
  });
  // 同じ画面の中へ移る項目を選んだときも、メニューを閉じる。
  function close() { shut(); mast.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); }
  mast.addEventListener('click', function (e) { if (e.target.closest('nav a')) close(); });
  document.addEventListener('click', function (e) { if (!mast.contains(e.target)) close(); });
  mast.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var li = groups.find(function (x) { return x.classList.contains('open'); });
    if (li) { open(li, false); li.querySelector('button').focus(); } else if (mast.classList.contains('open')) { close(); menu.focus(); }
  });

  // 注目ニュース。見出しを選ぶと、内容と関連情報が替わる。1列に並ぶ狭い画面では、選んだ内容の先頭まで送る。
  var choose = document.querySelector('.spot .choose');
  if (choose) {
    var heads = Array.from(choose.children), shows = Array.from(document.querySelectorAll('.spot article'));
    var turn = function (n) {
      heads.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === n)); shows[i].hidden = i !== n; });
    };
    heads.forEach(function (b, i) { b.addEventListener('click', function () {
      turn(i);
      if (matchMedia('(max-width:860px)').matches) shows[i].scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }); });
    choose.hidden = false;
    turn(0);
  }

  // 音声解説。章を選ぶと、そこから再生する。
  var audio = document.querySelector('.listen audio');
  if (audio) {
    var marks = Array.from(document.querySelectorAll('.listen [data-at]'));
    marks.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        audio.currentTime = Number(a.dataset.at);
        audio.play();
      });
    });
    // いま流れている章に印を付ける。
    audio.addEventListener('timeupdate', function () {
      var now = marks.filter(function (a) { return Number(a.dataset.at) <= audio.currentTime; }).pop();
      marks.forEach(function (a) { if (a === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    });
  }

  // 知りたい分野。選択はこのブラウザのCookieにだけ残し、サーバーでは記録しない。
  var pick = document.querySelector('.pick');
  if (!pick) return;
  var COOKIE = 'drp_themes';
  var buttons = Array.from(pick.querySelectorAll('[data-theme]'));
  var clear = pick.querySelector('.clear');
  var saved = (document.cookie.match(/(?:^|; )drp_themes=([^;]*)/) || [])[1] || '';
  // 今ある分野だけを受け取る。古い名前や書き換えられた値は無視する。
  var chosen = buttons.map(function (b) { return b.dataset.theme; }).filter(function (t) { return saved.split('.').includes(t); });
  var feeds = [], excerpts = [];

  function setChosen(list) {
    chosen = list;
    document.cookie = COOKIE + '=' + chosen.join('.') + '; path=/; max-age=' + (chosen.length ? 31536000 : 0) + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    paint();
  }
  function paint() {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(chosen.includes(b.dataset.theme))); });
    clear.hidden = !chosen.length;
    feeds.forEach(function (show) { show(); });
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.theme;
      setChosen(chosen.includes(t) ? chosen.filter(function (x) { return x !== t; }) : chosen.concat(t));
    });
  });
  clear.addEventListener('click', function () { setChosen([]); buttons[0].focus(); });

  // 見出しが2行になるとき、言葉の途中では折り返さない。区切ってよい所にだけ <wbr> を入れる（2行の長さはCSSでそろえる）。
  if (window.Intl && Intl.Segmenter) {
    var words = new Intl.Segmenter('ja', { granularity: 'word' });
    document.querySelectorAll('.latest > li > a, .choose button span, .lead h3 a').forEach(function (a) {
      if (a.children.length) return;
      var parts = [], join = false;
      Array.from(words.segment(a.textContent), function (s) { return s.segment; }).forEach(function (w, i, all) {
        var after = /^[ぁ-んー、。・，．」）』】％%\s]+$|^[製級型用系化率網素州省県市社島式圏園]$|^電池$/.test(w);  // 前の言葉に付ける
        if (parts.length && (join || after)) parts[parts.length - 1] += w; else parts.push(w);
        join = /[「（『【・A-Za-z0-9.,/]$/.test(w) && !/^[「（『【]/.test(all[i + 1] || '') && w !== '・' || !after && /^[一-龠]$/.test(w) && /^[一-龠]/.test(all[i + 1] || '') || /[0-9０-９][万億兆]*$|^[万億兆]$/.test(w) && /^(?:[A-Za-z]|トン|ドル|ユーロ|ウォン|元|円)/.test(all[i + 1] || '') || /[ァ-ヶー]$/.test(w) && /^[ァ-ヶー]/.test(all[i + 1] || '');
      });
      a.textContent = '';
      parts.forEach(function (w, i) { if (i) a.appendChild(document.createElement('wbr')); a.appendChild(document.createTextNode(w)); });
      a.classList.add('cut');
    });
  }

  // 最新ニュースのNEW。発表の時刻が分かれば24時間以内、日付だけなら当日（日本時間）。開いた時点で決めるので、後から古くなっても残らない。
  document.querySelectorAll('.latest .when time').forEach(function (t) {
    var at = t.dateTime, now = Date.now(), age = now - Date.parse(at);
    if (at.length > 10 ? age < 0 || age > 864e5 : at !== new Date(now + 324e5).toISOString().slice(0, 10)) return;
    var b = document.createElement('b');
    b.className = 'new';
    b.textContent = 'NEW';
    t.after(b);
  });

  // 一覧ごとに、絞り込み・並べ替え・分野の優先表示を付ける。トップは先頭の数件だけ、全件一覧は全部を出す。
  document.querySelectorAll('.feed').forEach(function (feed) {
    var tabs = feed.querySelector('.tabs');
    if (!tabs) return;
    var list = feed.querySelector('.latest'), sort = feed.querySelector('.sort'), all = feed.querySelector('.all'), full = feed.dataset.list;
    var rows = Array.from(list.children); // 最新ニュースは新着順、Weeklyは注目度の順
    var state = { tag: '', sort: '', q: '' }, limit = Infinity;
    function press(box, name) {
      box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset[name] === state[name])); });
    }
    function group(text) {
      var li = document.createElement('li');
      li.className = 'group';
      li.textContent = text;
      return li;
    }
    function has(r) { return r.dataset.themes.split(',').some(function (t) { return chosen.includes(t); }); }
    // 地域別・分野別のまとまり。分野が複数ある記事は、選んだ分野、無ければ最初の分野に入れる。
    function groups(hits) {
      var region = state.sort === 'region', names = [];
      (region ? tabs : pick).querySelectorAll(region ? '[data-tag]' : '[data-theme]').forEach(function (b) {
        var key = region ? b.dataset.tag : b.dataset.theme;
        if (key) names.push([key, b.textContent.trim().replace(/ \d+$/, '')]);
      });
      if (!region) names.sort(function (x, y) { return chosen.includes(y[0]) - chosen.includes(x[0]); });
      function home(r) {
        var own = r.dataset.themes.split(',');
        return region ? r.dataset.tag : own.find(function (t) { return chosen.includes(t); }) || own[0];
      }
      return names.concat([['', '分野なし']]).map(function (n) { return [n[1], hits.filter(function (r) { return home(r) === n[0]; })]; }).filter(function (g) { return g[1].length; });
    }
    function show() {
      var words = state.q.split(/[\s　]+/).map(drpText.plain).filter(Boolean);
      var hits = rows.filter(function (r) {
        if (state.tag && r.dataset.tag !== state.tag) return false;
        if (words.length && !r.drpKey) r.drpKey = drpText.key(Array.from(r.querySelectorAll('a,p,small span')).map(function (x) { return x.textContent; }).join('、'));
        return words.every(function (w) { return drpText.hit(r.drpKey, w); });
      });
      if (state.sort === 'rank') hits.sort(function (x, y) { return y.dataset.rank - x.dataset.rank; });
      var grouped = state.sort === 'region' || state.sort === 'theme';
      var first = grouped ? [] : hits.filter(has);
      var rest = hits.filter(function (r) { return !first.includes(r); });
      var order = first.concat(rest), seen = order.slice(0, limit);
      rows.forEach(function (r) { r.hidden = !seen.includes(r); });
      list.replaceChildren.apply(list, order.concat(rows.filter(function (r) { return !hits.includes(r); })));
      if (grouped) {
        groups(hits).forEach(function (g) { list.append.apply(list, [group(g[0] + ' ' + g[1].length + '件')].concat(g[1])); });
      } else if (chosen.length && hits.length) {
        list.prepend(group(first.length ? '選んだ分野' + (full ? ' ' + first.length + '件' : '') : '選んだ分野の記事はありません'));
        if (seen.includes(rest[0])) rest[0].before(group('そのほか' + (full ? ' ' + rest.length + '件' : '')));
      }
      if (sort) press(sort, 'sort');
      press(tabs, 'tag');
      return hits.length;
    }
    // いまの絞り込みをURLの引数にする。
    function query(param) {
      var p = new URLSearchParams();
      if (state.tag) p.set(param, state.tag);
      if (state.sort) p.set('sort', state.sort);
      if (state.q.trim()) p.set('q', state.q.trim());
      return p.toString() ? '?' + p : '';
    }
    var changed = function () { show(); };
    if (all) {
      // 全件一覧へのボタン。件数と行き先を、選んだ絞り込みに合わせる。
      var counts = JSON.parse(all.dataset.counts), base = all.href;
      changed = function () {
        show();
        all.querySelector('b').textContent = counts[state.tag] || 0;
        all.href = base + query(feed.classList.contains('week') ? 'magazine' : 'region');
      };
      excerpts.push({ feed: feed, list: list, limit: function (n) { limit = n; show(); }, tag: function () { return state.tag; } });
    }
    if (full) changed = every(feed, state, show, query);
    [[tabs, 'tag'], [sort, 'sort']].forEach(function (x) {
      if (!x[0]) return;
      x[0].hidden = false;
      x[0].addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        state[x[1]] = b.dataset[x[1]];
        changed();
      });
    });
    feed.classList.add('on');
    feeds.push(changed);
  });

  // 全件一覧。条件をURLに残し、記事から戻ったときは、条件と読んでいた場所を元に戻す。
  function every(feed, state, show, query) {
    var param = feed.dataset.param, box = feed.querySelector('.tools label'), input = box.querySelector('input');
    var hits = feed.querySelector('.hits b'), empty = feed.querySelector('.empty');
    var given = new URLSearchParams(location.search);
    if (feed.querySelector('.tabs [data-tag="' + CSS.escape(given.get(param) || '') + '"]')) state.tag = given.get(param) || '';
    if (feed.querySelector('.sort [data-sort="' + CSS.escape(given.get('sort') || '') + '"]')) state.sort = given.get('sort') || '';
    state.q = input.value = (given.get('q') || '').slice(0, 80);
    box.hidden = false;
    var ready = false;
    var changed = function () {
      var n = show();
      hits.textContent = n;
      empty.hidden = n > 0;
      if (!ready) return;
      try { history.replaceState(history.state, '', location.pathname + query(param)); } catch (e) { /* 残せない環境でも、この画面の中では使える */ }
      // 下の方を見ているときに絞り込んだら、一覧の先頭から見せる。
      if (feed.getBoundingClientRect().top < 0) feed.scrollIntoView();
    };
    input.addEventListener('input', function () { state.q = input.value; changed(); });
    empty.querySelector('button').addEventListener('click', function () { state.tag = ''; state.q = input.value = ''; changed(); input.focus(); });
    var up = document.querySelector('.top-link');
    window.addEventListener('scroll', function () { up.hidden = window.scrollY < 900; }, { passive: true });
    up.addEventListener('click', function (e) { e.preventDefault(); window.scrollTo(0, 0); mast.querySelector('.logo').focus({ preventScroll: true }); });
    // 記事ページの「一覧に戻る」で使う。このタブの中だけに残す。
    window.addEventListener('pagehide', function () {
      try { sessionStorage.setItem('drp-every', JSON.stringify({ url: location.pathname + location.search, y: Math.round(window.scrollY), text: document.querySelector('h1').firstChild.textContent.trim() })); } catch (e) { /* 残せない環境では、ブラウザの「戻る」を使う */ }
    });
    setTimeout(function () {
      ready = true;
      try {
        var last = JSON.parse(sessionStorage.getItem('drp-every'));
        if (sessionStorage.getItem('drp-return') && last && last.url === location.pathname + location.search) window.scrollTo(0, last.y);
        sessionStorage.removeItem('drp-return');
      } catch (e) { /* 読めない環境では先頭から見せる */ }
    });
    return changed;
  }

  // トップの2つの欄。最新ニュースは10件。今週のWeeklyは7〜16件の中で、左右の高さが最も近い件数にする。
  function fit() {
    if (excerpts.length < 2 || excerpts.some(function (x) { return x.tag(); })) return;
    if (window.matchMedia('(max-width:860px)').matches) { excerpts[0].limit(10); excerpts[1].limit(10); return; }
    var ends = [[10, 10], [7, 16]].map(function (range, i) {
      var x = excerpts[i], found = [];
      x.limit(range[1]);
      var shown = Array.from(x.list.children).filter(function (r) { return !r.hidden && !r.classList.contains('group'); });
      for (var n = range[0]; n <= Math.min(range[1], shown.length); n++) found.push([n, shown[n - 1].getBoundingClientRect().bottom]);
      return found.length ? found : [[range[0], 0]];
    });
    var best = null;
    ends[0].forEach(function (a) { ends[1].forEach(function (b) { var gap = Math.abs(a[1] - b[1]); if (!best || gap < best.gap - 1) best = { gap: gap, n: [a[0], b[0]] }; }); });
    excerpts.forEach(function (x, i) { x.limit(best.n[i]); });
  }
  if (excerpts.length) {
    feeds.push(fit);
    var width = window.innerWidth, timer;
    window.addEventListener('resize', function () {
      if (window.innerWidth === width) return; // スマホの表示欄の伸び縮みでは数え直さない。
      width = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(fit, 150);
    });
    if (document.fonts) document.fonts.ready.then(fit);
  }
  pick.hidden = false;
  paint();
})();

// 見出し検索：選んだ見出しをまとめて表示・CSV保存する。選択はページを移っても残り、タブを閉じると消える。
(function () {
  var bar = document.querySelector('.picked');
  if (!bar) return;
  var MAX = 200, KEY = 'drp_picked', FULL = '一度に選べるのは' + MAX + '件までです。';
  var COLUMNS = [['誌名', 'magazine'], ['号数', 'no'], ['発行日', 'date'], ['掲載ページ', 'page'], ['区分', 'kind'], ['地域', 'region'], ['テーマ', 'themes'], ['見出し', 'headline'], ['号のページ', 'url']];
  var count = bar.querySelector('b'), message = bar.querySelector('span');
  var picked = new Map(); // id → 見出しの値
  var rows = Array.from(document.querySelectorAll('[data-row]')).map(function (li) {
    var row = JSON.parse(li.dataset.row);
    var box = document.createElement('input');
    box.type = 'checkbox';
    box.autocomplete = 'off';
    box.setAttribute('aria-label', '「' + row.headline + '」を選ぶ');
    box.addEventListener('change', function () { save(set(row, box.checked) ? '' : FULL); });
    var label = document.createElement('label');
    label.className = 'box';
    label.append(box);
    li.prepend(label);
    li.classList.add('has-box');
    return { row: row, box: box };
  });

  function load() {
    try { picked = new Map(JSON.parse(sessionStorage.getItem(KEY)) || []); } catch (e) { picked = new Map(); }
  }
  // 上限に達していたら false。
  function set(row, on) {
    if (!on) picked.delete(row.id);
    else if (!picked.has(row.id)) {
      if (picked.size >= MAX) return false;
      picked.set(row.id, row);
    }
    return true;
  }
  function save(text) {
    try { sessionStorage.setItem(KEY, JSON.stringify(Array.from(picked))); } catch (e) { /* 保存できない設定でも、このページの中では選べる */ }
    paint(text);
  }
  function paint(text) {
    rows.forEach(function (r) { r.box.checked = picked.has(r.row.id); });
    count.textContent = '選択中 ' + picked.size + '件';
    bar.querySelectorAll('button').forEach(function (b) {
      b.disabled = b.dataset.do === 'all' ? rows.every(function (r) { return picked.has(r.row.id); }) : !picked.size;
    });
    message.textContent = text;
    bar.hidden = !rows.length && !picked.size;
  }
  // 発行日の新しい順、同じ号の中は掲載順。
  function sorted() {
    return Array.from(picked.values()).sort(function (a, b) {
      return b.date.localeCompare(a.date) || a.magazine.localeCompare(b.magazine) || a.seq - b.seq;
    });
  }
  function stamp(sep) {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return sep ? d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
      : '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  // 表計算ソフトが式と解釈する文字で始まる値は、文字のまま開かせる。
  function cell(value) {
    var text = String(value);
    if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function csv() {
    var list = sorted();
    var lines = [COLUMNS.map(function (c) { return cell(c[0]); })].concat(list.map(function (row) { return COLUMNS.map(function (c) { return cell(row[c[1]]); }); }));
    var url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map(function (l) { return l.join(','); }).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = '見出し検索_' + stamp() + '_' + list.length + '件.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    paint(list.length + '件をCSVに保存しました。');
  }
  function sheet() {
    var win = window.open('', '_blank');
    if (!win) return paint('新しいタブを開けませんでした。ブラウザでこのサイトのポップアップを許可してください。');
    var list = sorted(), doc = win.document;
    doc.open();
    doc.write('<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title></head><body class="drp"></body></html>');
    doc.close();
    doc.title = '選んだ見出し ' + list.length + '件';
    var css = document.querySelector('link[href*="portal.css"]');
    if (css) { var link = doc.createElement('link'); link.rel = 'stylesheet'; link.href = css.href; doc.head.append(link); }
    function el(tag, text, name) { var n = doc.createElement(tag); if (text) n.textContent = text; if (name) n.className = name; return n; }
    var main = el('main', '', 'in sheet'), ul = el('ul', '', 'list'), print = el('button', '印刷・PDF保存');
    print.type = 'button';
    print.addEventListener('click', function () { win.print(); });
    list.forEach(function (row) {
      var li = el('li'), box = el('div'), small = el('small'), a = el('a', row.magazine + (row.no ? ' No.' + row.no : '') + (row.page ? ' ' + row.page + 'ページ' : ''), 'issue');
      a.href = row.url;
      small.append(el('span', row.region), el('span', '区分 ' + row.kind));
      if (row.themes) small.append(el('span', row.themes));
      small.append(a);
      box.append(el('p', row.headline), small);
      li.append(el('time', row.date.replace(/-/g, '/')), box);
      ul.append(li);
    });
    main.append(el('h1', '選んだ見出し ' + list.length + '件'), el('p', '作成 ' + stamp(true) + '　並び：発行日の新しい順・同じ号は掲載順', 'note'), print, ul);
    doc.body.append(main);
    paint('');
  }
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.do === 'csv') csv();
    if (b.dataset.do === 'sheet') sheet();
    if (b.dataset.do === 'clear') { picked.clear(); save(''); }
    if (b.dataset.do === 'all') save(rows.every(function (r) { return set(r.row, true); }) ? '' : FULL);
  });
  // 「戻る」で前の画面がそのまま出たときも、選択を合わせる。
  window.addEventListener('pageshow', function (e) { if (e.persisted) { load(); paint(''); } });
  load();
  paint('');
})();

// 企業ディレクトリー：検索・絞り込み・並べ替え。条件はURLに残し、企業ページから戻ったときも同じ一覧を出す。
(function () {
  var root = document.querySelector('.firms');
  if (!root) return;
  var STEP = 30, plain = drpText.plain, key = drpText.key, spots = drpText.spots, hit = drpText.hit;
  var form = root.querySelector('form'), list = root.querySelector('.firm-list'), sort = root.querySelector('[name=sort]');
  var count = root.querySelector('.bar b'), reset = root.querySelector('.reset'), empty = root.querySelector('.empty'), more = root.querySelector('.more button');
  var keys = Array.from(form.querySelectorAll('[data-key]')), fold = form.querySelector('.fold button'), applied = form.querySelector('.fold span');
  var state = { q: '', in: '', place: '', theme: '', kind: '', key: '', sort: '' }, limit = STEP;

  function parts(p) {
    var span = p.querySelector('span'), part = key(span.textContent);
    part.span = span;
    part.text = span.textContent;
    part.also = p.dataset.also.split('|').filter(Boolean).map(function (x) { return x.split('=').map(key); });
    return part;
  }
  // 英数字の語が、1語まるごと一致するか（MITは、Mitsubishiより「MIT」を先にする）。日本語の語は、一致すればよい。
  function whole(k, word) {
    return spots(k, word).some(function (i) { var n = i + word.length; return !/^[a-z0-9]+$/.test(word) || k.head[i] && (n === k.flat.length || k.head[n] || !/[a-z0-9]/.test(k.flat[n])); });
  }
  function has(names, word) { return names.some(function (k) { return hit(k, word); }); }
  function says(part, word) { return hit(part, word) || part.also.some(function (x) { return hit(x[0], word); }); }
  // 当たった語に印を付ける。別の書き方で当たったときは、文章にある方の語に付ける。
  function mark(part, words) {
    var on = [];
    words.forEach(function (w) {
      // そのまま書いてあるときも、同じ意味の語（液体水素と液化水素など）があれば両方に付ける。
      var here = hit(part, w);
      var find = part.also.filter(function (x) { return here ? x[0].flat === w : hit(x[0], w); }).map(function (x) { return x[1].flat; }).concat(here ? w : []);
      find.forEach(function (f) {
        spots(part, f).forEach(function (i) {
          for (var n = part.at[i][0]; n < part.at[i + f.length - 1][1]; n++) on[n] = true;
        });
      });
    });
    part.span.textContent = '';
    for (var i = 0, j; i < part.text.length; i = j) {
      for (j = i + 1; j < part.text.length && !on[j] === !on[i];) j++;
      var node = on[i] ? document.createElement('mark') : '';
      if (node) node.textContent = part.text.slice(i, j);
      part.span.append(node || part.text.slice(i, j));
    }
  }
  var rows = Array.from(list.children).map(function (li) {
    var d = li.dataset, biz = li.querySelector('.biz');
    return { li: li, find: d.find.split('|').map(key), tech: parts(li.querySelector('.tech')), work: parts(biz), biz: biz, year: Number(d.year), place: d.placeOf.split('|'), theme: d.themes.split('|'), kind: [d.kind], key: d.keys.split('|'), date: d.new, lead: Number(d.lead), kana: d.kana };
  });
  var byName = function (a, b) { return a.kana.localeCompare(b.kana, 'ja'); };
  var orders = {
    new: function (a, b) { return b.date.localeCompare(a.date) || b.lead - a.lead || byName(a, b); },
    year: function (a, b) { return b.year - a.year || b.lead - a.lead || b.date.localeCompare(a.date) || byName(a, b); },
    lead: function (a, b) { return b.lead - a.lead || b.date.localeCompare(a.date) || byName(a, b); },
    name: byName
  };
  // 社名に一致した企業を先に、その中は直近12か月の掲載件数順。
  orders.fit = function (a, b) { return a.later - b.later || orders.year(a, b); };
  // 並び順を選んでいないときは、検索語があれば関連度順、無ければ掲載件数順。関連度順は検索語があるときだけ選べる。
  function order() { return state.sort || (state.q ? 'fit' : 'year'); }

  function paint() {
    var words = state.q.split(/[\s　]+/).map(plain).filter(Boolean);
    var hits = rows.filter(function (r) {
      return ['place', 'theme', 'kind', 'key'].every(function (f) { return !state[f] || r[f].includes(state[f]); }) &&
        words.every(function (w) { return state.in !== 'work' && has(r.find, w) || state.in !== 'name' && (says(r.tech, w) || says(r.work, w)); });
    });
    hits.forEach(function (r) {
      var named = function (w) { return state.in !== 'work' && has(r.find, w); };
      r.later = !words.every(named) ? 2 : words.every(function (w) { return r.find.some(function (k) { return whole(k, w); }); }) ? 0 : 1;
      // 一覧に見えている社名と取り組みだけでは一致した理由が分からないとき、事業内容も出す。
      r.biz.hidden = words.every(function (w) { return named(w) || says(r.tech, w); });
    });
    sort.querySelector('[value=fit]').disabled = !state.q;
    sort.value = order();
    hits.sort(orders[order()]);
    rows.forEach(function (r) { r.li.hidden = true; });
    hits.forEach(function (r, i) {
      r.li.hidden = i >= limit;
      if (!r.li.hidden) [r.tech, r.work].forEach(function (part) { mark(part, state.in === 'name' ? [] : words); });
    });
    list.append.apply(list, hits.map(function (r) { return r.li; }));
    count.textContent = hits.length;
    empty.hidden = hits.length > 0;
    more.hidden = hits.length <= limit;
    more.textContent = 'さらに表示（残り' + (hits.length - limit) + '件）';
    reset.hidden = !['q', 'place', 'theme', 'kind', 'key'].some(function (f) { return state[f]; });
    keys.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.key === state.key)); });
    // 狭い画面では詳細条件を閉じているので、効いている条件をボタンの下に出す。
    var on = [state.in && '検索する範囲：' + form.querySelector('[name=in]:checked').parentNode.textContent.trim(), state.kind && '組織区分：' + state.kind, state.key && (/[A-Z]/.test(state.key) ? 'ABC：' : '五十音：') + state.key].filter(Boolean).join('、');
    applied.textContent = on && '適用中　' + on;
    return hits;
  }
  function link() {
    var p = new URLSearchParams();
    Object.keys(state).forEach(function (f) { if (state[f]) p.set(f, state[f]); });
    if (limit > STEP) p.set('n', limit);
    var q = p.toString();
    return location.pathname + (q ? '?' + q : '');
  }
  // 企業ページに「検索結果に戻る」を出すため、条件と件数をこのタブにだけ残す。
  function keep() {
    var words = [state.q.trim(), state.place, state.theme, state.kind, state.key].filter(Boolean).join('・');
    try {
      if (words) sessionStorage.setItem('drp-firms', JSON.stringify({ url: link(), text: words + ' ' + count.textContent + '件' }));
      else sessionStorage.removeItem('drp-firms');
    } catch (e) { /* 残せない環境では、企業ページに出さない */ }
  }
  function save() {
    try { history.replaceState(null, '', link()); } catch (e) { /* 残せない環境でも、この画面の中では使える */ }
    keep();
  }
  function change(field, value) { state[field] = value; limit = STEP; paint(); save(); }
  function read() {
    var p = new URLSearchParams(location.search);
    ['q', 'in', 'place', 'theme', 'kind', 'sort'].forEach(function (f) {
      var el = f === 'sort' ? sort : form.elements[f];
      if (p.get(f)) el.value = p.get(f);
      else if (f === 'q' || f === 'in') el.value = '';
      else el.selectedIndex = 0;
      // 選択肢に無い値は無視する。
      if (el.selectedIndex === -1) el.selectedIndex = 0;
      if (f === 'in' && !el.value) el.value = '';
      state[f] = f === 'sort' && (!p.get('sort') || el.value === 'fit') ? '' : el.value;
    });
    state.key = keys.some(function (b) { return b.dataset.key === p.get('key') && !b.disabled; }) ? p.get('key') : '';
    limit = Math.min(rows.length, Math.max(STEP, parseInt(p.get('n'), 10) || STEP));
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.elements.q.addEventListener('input', function () { change('q', this.value); });
  Array.from(form.elements.in).forEach(function (r) { r.addEventListener('change', function () { change('in', this.value); }); });
  ['place', 'theme', 'kind'].forEach(function (f) { form.elements[f].addEventListener('change', function () { change(f, this.value); }); });
  fold.addEventListener('click', function () {
    var open = form.classList.toggle('open');
    fold.setAttribute('aria-expanded', String(open));
    fold.textContent = open ? '詳細条件を閉じる' : '詳細条件を開く';
  });
  sort.addEventListener('change', function () { change('sort', this.value === 'fit' ? '' : this.value); });
  keys.forEach(function (b) { b.addEventListener('click', function () { change('key', state.key === b.dataset.key ? '' : b.dataset.key); }); });
  reset.addEventListener('click', function () {
    form.reset();
    ['q', 'in', 'place', 'theme', 'kind', 'key'].forEach(function (f) { state[f] = ''; });
    limit = STEP; paint(); save(); form.elements.q.focus();
  });
  more.addEventListener('click', function () {
    var from = limit;
    limit += STEP;
    var hits = paint();
    save();
    hits[from].li.querySelector('a').focus();
  });
  // 「戻る」でこの画面がそのまま出たときも、いまの条件を残し直す。
  window.addEventListener('pageshow', function (e) { if (e.persisted) keep(); });
  form.hidden = false;
  sort.parentNode.hidden = false;
  read();
  paint();
  keep();
})();

// 記事ページ：全件一覧から来たときは、見ていた条件と場所のまま一覧へ戻す。一覧と記事のほかの画面を開いたら忘れる。
(function () {
  var last = null, back = document.querySelector('.piece .back');
  try {
    if (!document.querySelector('.piece,.every')) sessionStorage.removeItem('drp-every');
    last = JSON.parse(sessionStorage.getItem('drp-every'));
  } catch (e) { /* 読めない環境では出さない */ }
  if (!back || !last) return;
  var a = document.createElement('a');
  a.href = last.url;
  a.textContent = '← ' + last.text + 'の一覧に戻る';
  a.addEventListener('click', function () { try { sessionStorage.setItem('drp-return', '1'); } catch (e) { /* 先頭から見せる */ } });
  back.prepend(a);
})();

// 企業ページ：検索から来たときは、条件と件数を付けて検索結果へ戻す。企業・記事・業界マップ以外の画面を開いたら忘れる。
(function () {
  if (document.querySelector('.firms')) return;
  var last = null, back = document.querySelector('.firm .back');
  try {
    if (!document.querySelector('.firm,.piece,.maps')) sessionStorage.removeItem('drp-firms');
    last = JSON.parse(sessionStorage.getItem('drp-firms'));
  } catch (e) { /* 読めない環境では出さない */ }
  if (!back || !last) return;
  var a = document.createElement('a');
  a.href = last.url;
  a.textContent = '← 検索結果に戻る（' + last.text + '）';
  back.prepend(a);
})();

// 企業ページ：過去の記事の「主語として登場」の切り替えと「残りを表示」。
(function () {
  var past = document.querySelector('.past');
  if (!past) return;
  var STEP = 30, first = Number(past.dataset.limit), limit = first, rows = Array.from(past.querySelectorAll('.list li'));
  var tabs = past.querySelector('.tabs'), more = past.querySelector('.more button'), lead = '';
  function show() {
    var hits = rows.filter(function (r) { return !lead || r.dataset.lead; });
    rows.forEach(function (r) { r.hidden = true; });
    hits.forEach(function (r, i) { r.hidden = i >= limit; });
    more.hidden = hits.length <= limit;
    more.textContent = 'さらに表示（残り' + (hits.length - limit) + '本）';
    return hits;
  }
  if (tabs) {
    tabs.hidden = false;
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      lead = b.dataset.lead;
      limit = first;
      tabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      show();
    });
  }
  more.addEventListener('click', function () {
    var from = limit;
    limit += STEP;
    var next = show()[from];
    next.tabIndex = -1;
    next.focus();
  });
  show();
})();

// 業界マップ。下の「関係の一覧」を読んで描く。円は動かせる。JSが動かないときは一覧だけが見える。
(function () {
  var root = document.querySelector('.maps');
  if (!root) return;
  var NS = 'http://www.w3.org/2000/svg';
  var el = function (name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return parent.appendChild(e);
  };
  var build = function (box) {
    var info = box.querySelector('.info'), graph = box.querySelector('.graph'), board = box.querySelector('.board'), rest = box.querySelector('details'), seek = box.querySelector('.seek select'), off = {}, picked = '', moving = 0, heat = 0, calm = false, W, H, svg, zoom = 1, scale = 1;
    var nodes = Array.from(box.querySelectorAll('.members li')).map(function (li) {
      return { key: li.dataset.node, li: li, name: li.dataset.short, hub: li.dataset.node === box.dataset.hub, group: 'group' in li.dataset, page: !!li.querySelector('a'), deg: 0, vx: 0, vy: 0 };
    });
    var by = {};
    nodes.forEach(function (n) { by[n.key] = n; });
    // 狭い画面で大きく表示している間は、画面より広い図を指で動かして見る。
    var roomy = function () { return box.classList.contains('big') && matchMedia('(max-width:860px)').matches; };
    var links = Array.from(box.querySelectorAll('.ties > li')).map(function (li) {
      return { li: li, a: by[li.dataset.a], b: by[li.dataset.b], kind: li.dataset.kind, pending: 'pending' in li.dataset, mark: li.dataset.mark, shift: 0 };
    });
    links.forEach(function (l, i) {
      l.a.deg++; l.b.deg++;
      // 同じ2社に2本あるときは、並べて描く。向きが逆なら、ずらす側も逆になる。
      var twin = links.find(function (m, j) { return j < i && (m.a === l.a && m.b === l.b || m.a === l.b && m.b === l.a); });
      if (twin) { twin.shift = -4; l.shift = twin.a === l.a ? 4 : -4; }
    });
    var size = function (n) { n.r = n.hub ? 19 : 8 + Math.min(6, n.deg); n.w = Math.max(n.r, Array.from(n.name).reduce(function (s, c) { return s + (c.charCodeAt(0) < 256 ? 7.4 : 13.4); }, 0) * zoom * (n.hub ? 1.16 : 1) / 2) + 5; };
    var inside = function (n) {
      n.x = Math.max(n.w + 4, Math.min(W - n.w - 4, n.x));
      n.y = Math.max(n.r + 10, Math.min(H - n.r - 44, n.y));
    };
    var step = function (heat) {
      var wide = Math.sqrt(W / H), far = Math.sqrt(W * H / nodes.length) * .8;
      // 並びが決まった後は、つまんだ円をよけるだけにして、ほかは元の場所へ戻す。
      if (calm) nodes.forEach(function (n) { n.vx += (n.hx - n.x) * .3 * heat; n.vy += (n.hy - n.y) * .3 * heat; });
      else nodes.forEach(function (n, i) {
        n.vx += (W / 2 - n.x) * (n.hub ? .06 : .016) / wide * heat; n.vy += (H / 2 - n.y) * (n.hub ? .06 : .016) * wide * heat;
        for (var j = i + 1; j < nodes.length; j++) {
          var m = nodes[j], dx = m.x - n.x, dy = m.y - n.y, d2 = Math.max(100, dx * dx / wide + dy * dy * wide), f = far * far * .05 / d2 * heat;
          n.vx -= dx * f; n.vy -= dy * f; m.vx += dx * f; m.vy += dy * f;
        }
      });
      if (!calm) links.forEach(function (l) {
        var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - far) / d * .09 * heat;
        l.a.vx += dx * f; l.a.vy += dy * f; l.b.vx -= dx * f; l.b.vy -= dy * f;
      });
      nodes.forEach(function (n) {
        if (n.held) { n.vx = n.vy = 0; return; }
        n.x += Math.max(-24, Math.min(24, n.vx)); n.y += Math.max(-24, Math.min(24, n.vy)); n.vx *= .55; n.vy *= .55;
      });
      // 円と名前が重ならないように離す。
      for (var pass = 0; pass < 3; pass++) nodes.forEach(function (n, i) {
        for (var j = i + 1; j < nodes.length; j++) {
          var m = nodes[j], ox = n.w + m.w - Math.abs(m.x - n.x), top = m.y > n.y ? n : m, low = top === n ? m : n, oy = top.y + top.r + 24 - (low.y - low.r);
          if (ox <= 0 || oy <= 0) continue;
          var sx = m.x > n.x ? 1 : -1, part = n.held || m.held ? 1 : .5;
          if (ox < oy) { if (!n.held) n.x -= sx * ox * part; if (!m.held) m.x += sx * ox * part; }
          else { if (!top.held) top.y -= oy * part; if (!low.held) low.y += oy * part; }
        }
        inside(n);
      });
    };
    // 出資比率などの札は、線の中ほどから、円・名前・矢印の先・ほかの札に重ならない所へずらす。
    var tag = function () {
      var done = [];
      links.forEach(function (l) {
        if (!l.text) return;
        var half = Array.from(l.mark).reduce(function (w, c) { return w + (c > '\u00ff' ? 6 : 3.5); }, 3) * zoom, tall = 8 * zoom, best = null;
        var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.hypot(dx, dy) || 1;
        [0, 1, -1].forEach(function (side) {
          [.5, .42, .58, .34, .66, .26, .74].forEach(function (t) {
            var out = side * (Math.abs(dy / d) * half + Math.abs(dx / d) * tall + 3), x = l.a.x + dx * t - dy / d * out, y = l.a.y + dy * t + dx / d * out;
            var bad = Math.abs(side) * .5 + Math.abs(t - .5) + (x < half || x > W - half || y < tall || y > H - tall ? 9 : 0) + (l.end && Math.abs(x - l.end[0]) < half + 4 && Math.abs(y - l.end[1]) < tall + 3 ? 1 : 0);
            nodes.forEach(function (n) {
              if (Math.abs(x - n.x) < half + n.r && Math.abs(y - n.y) < tall + n.r || Math.abs(x - n.x) < half + n.w - 5 && y + tall > n.y + n.r && y - tall < n.y + n.r + 6 + 14 * zoom) bad += n === l.a || n === l.b ? 3 : 2;
            });
            done.forEach(function (o) { if (joined(l, o.l) && Math.abs(x - o.x) < half + o.half && Math.abs(y - o.y) < tall * 2) bad += 3; });
            if (!best || bad < best.bad) best = { bad: bad, x: x, y: y, l: l, half: half };
          });
        });
        done.push(best);
        l.text.setAttribute('x', best.x); l.text.setAttribute('y', best.y + 4);
      });
    };
    var place = function () {
      links.forEach(function (l) {
        var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d, sx = -uy * l.shift, sy = ux * l.shift;
        // 矢印の先は円の手前。下から来る線は、企業名に隠れないように名前の手前で止める。
        var gap = l.b.r + 3, low = l.b.r + 7 + 14 * zoom;
        if (uy < 0 && Math.abs(ux / uy) * gap < l.b.w) gap = Math.min(d - 14, Math.max(gap, Math.min(low / -uy, l.b.w / Math.max(.001, Math.abs(ux)))));
        var x2 = l.b.x - ux * gap + sx, y2 = l.b.y - uy * gap + sy;
        l.line.setAttribute('x1', l.a.x + sx); l.line.setAttribute('y1', l.a.y + sy);
        l.line.setAttribute('x2', l.tip ? x2 - ux * 6 : l.b.x + sx); l.line.setAttribute('y2', l.tip ? y2 - uy * 6 : l.b.y + sy);
        l.end = l.tip ? [x2 - ux * 5, y2 - uy * 5] : null;
        if (l.tip) l.tip.setAttribute('points', [[x2, y2], [x2 - ux * 10 - uy * 5, y2 - uy * 10 + ux * 5], [x2 - ux * 10 + uy * 5, y2 - uy * 10 - ux * 5]].join(' '));
      });
      tag();
      nodes.forEach(function (n) { n.g.setAttribute('transform', 'translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')'); });
    };
    // 触れている企業（無ければ選んだ企業）と、つながる相手だけを明るくする。
    var count = box.querySelector('.count');
    var light = function (key) {
      var near = {}, left = links.filter(function (l) { return !off[l.kind]; }).length;
      count.textContent = left < links.length ? left + '件／全' + links.length + '件' : left + '件';
      links.forEach(function (l) {
        var shown = !off[l.kind], mine = shown && (l.a.key === key || l.b.key === key);
        if (mine) near[l.a.key] = near[l.b.key] = true;
        [l.line, l.tip, l.text].forEach(function (e) {
          if (!e) return;
          e.style.display = shown ? '' : 'none';
          e.classList.toggle('dim', !!key && !mine);
          e.classList.toggle('near', mine);
        });
        l.li.hidden = !shown;
      });
      nodes.forEach(function (n) {
        var alone = !links.some(function (l) { return !off[l.kind] && (l.a === n || l.b === n); });
        n.g.classList.toggle('dim', key ? !near[n.key] && n.key !== key : alone);
        n.g.classList.toggle('on', n.key === picked);
        n.g.setAttribute('aria-pressed', String(n.key === picked));
      });
    };
    var tell = function () {
      info.textContent = '';
      var n = by[picked];
      info.classList.toggle('none', !n);
      var add = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return info.appendChild(e); };
      if (!n) {
        add('h3', '', '円か企業名を押すと関係が分かります');
        add('p', '', 'つながる相手と、根拠になる記事や発表をここに出します。円はつまんで動かせます。');
        return;
      }
      var who = add('div', 'who', '');
      Array.from(n.li.childNodes).forEach(function (c) { who.appendChild(c.cloneNode(true)); });
      var h = document.createElement('h3');
      h.textContent = who.querySelector('b').textContent;
      who.replaceChild(h, who.querySelector('b'));
      var sum = add('p', 'sum', '');
      add('button', 'clear', '選択を解除').addEventListener('click', function () { pick(''); });
      var ul = add('ul', 'ties', '');
      links.forEach(function (l) { if (!off[l.kind] && (l.a === n || l.b === n)) ul.appendChild(l.li.cloneNode(true)); });
      ul.querySelectorAll('.show').forEach(function (b) { b.remove(); });
      sum.textContent = '関係' + ul.children.length + '件';
      info.scrollTop = 0;
    };
    // 選んだ企業かつながる相手が、画面の外や下の説明の裏に隠れているときだけ、なるべく全部が入る所へ動かす。選んだ企業は必ず見せる。
    var show = function (always) {
      if (!roomy()) return;
      var n = by[picked] || by[box.dataset.hub] || nodes[0], low = picked ? info.offsetHeight : 0, w = graph.clientWidth, h = graph.clientHeight - low;
      svg.style.marginBottom = low + 'px'; box.classList.toggle('told', box.classList.contains('told') || !!picked);
      var all = [n], put = function (axis, size) {
        var at = all.map(function (m) { return m[axis]; }), mid = (Math.min.apply(null, at) + Math.max.apply(null, at)) / 2;
        return Math.max(n[axis] * scale - size + 60, Math.min(n[axis] * scale - 60, mid * scale - size / 2));
      };
      if (picked) links.forEach(function (l) { if (!off[l.kind] && (l.a === n || l.b === n)) all.push(l.a, l.b); });
      var hidden = all.some(function (m) { var x = m.x * scale - graph.scrollLeft, y = m.y * scale - graph.scrollTop; return x < 50 || x > w - 50 || y < 30 || y > h - 50; });
      if (always || hidden) graph.scrollTo(put('x', w), put('y', h));
    };
    // 狭い画面で大きく表示した図の拡大・縮小。いま見ている所を中心に保つ。0 は全体が入る大きさ。
    var sizes = Array.from(box.querySelectorAll('[data-size]'));
    var resize = function (by) {
      var w = graph.clientWidth, h = graph.clientHeight, x = (graph.scrollLeft + w / 2) / scale, y = (graph.scrollTop + h / 2) / scale;
      var whole = Math.min(1, w / W, (h - (picked ? info.offsetHeight : 0)) / H);
      var next = by ? Math.max(whole, Math.min(2, scale * by)) : whole;
      scale = by && (scale - 1) * (next - 1) < -1e-6 ? 1 : next; // 1倍をまたぐときは、必ず1倍で止める
      svg.style.width = W * scale + 'px';
      graph.scrollTo(x * scale - w / 2, y * scale - h / 2);
      sizes[0].disabled = scale <= whole; sizes[1].disabled = scale >= 2;
      box.classList.add('told');
    };
    sizes.forEach(function (b) { b.addEventListener('click', function () { resize(Number(b.dataset.size)); }); });
    graph.addEventListener('pointerdown', function () { box.classList.add('told'); });
    var pick = function (key, quiet) {
      picked = by[key] ? key : '';
      seek.value = picked;
      light(picked); tell();
      if (!quiet) history.replaceState(null, '', '#' + box.dataset.map + (picked ? ':' + picked : ''));
      // 説明が図の下に来る狭い画面では、企業名が見えるところまで送る。
      if (roomy()) show();
      else if (!quiet && picked && info.offsetTop > graph.offsetTop) info.querySelector('.who').scrollIntoView({ block: 'nearest' });
    };
    var run = function () {
      cancelAnimationFrame(moving);
      (function next() {
        step(heat); place(); heat *= .97;
        if (heat > .04) moving = requestAnimationFrame(next);
      })();
    };
    var joined = function (l, m) { return l.a === m.a || l.a === m.b || l.b === m.a || l.b === m.b; };
    var side = function (p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); };
    var cross = function (l, m) { return side(l.a, l.b, m.a) * side(l.a, l.b, m.b) < 0 && side(m.a, m.b, l.a) * side(m.a, m.b, l.b) < 0; };
    // 線が、つながりの無い企業の円や名前の上を通るか。通ると、その企業との関係に見えてしまう。
    var over = function (l, n) {
      if (n === l.a || n === l.b) return false;
      var from = 0, to = 1, cut = function (p, d, low, high) {
        if (Math.abs(d) < .01) { if (p < low || p > high) to = -1; return; }
        var s = (low - p) / d, t = (high - p) / d;
        from = Math.max(from, Math.min(s, t)); to = Math.min(to, Math.max(s, t));
      };
      cut(l.a.x, l.b.x - l.a.x, n.x - n.w, n.x + n.w); cut(l.a.y, l.b.y - l.a.y, n.y - n.r - 5, n.y + n.r + 6 + 14 * zoom);
      return from < to;
    };
    // 同じ企業から出る2本が、ほぼ同じ向きに重なるか。
    var close = function (l, m) {
      var c = l.a === m.a || l.a === m.b ? l.a : l.b, p = l.a === c ? l.b : l.a, q = m.a === c ? m.b : m.a;
      return p !== q && (p.x - c.x) * (q.x - c.x) + (p.y - c.y) * (q.y - c.y) > 0 && Math.abs(side(c, p, q)) < .2 * Math.hypot(p.x - c.x, p.y - c.y) * Math.hypot(q.x - c.x, q.y - c.y);
    };
    // 1つの企業をいまの場所に置いたときの読みにくさ。線の重なり、線の長さ、混み具合を足す。
    var cost = function (n) {
      var far = Math.sqrt(W * H / nodes.length), sum = 0, i, j;
      for (i = 0; i < nodes.length; i++) {
        var m = nodes[i];
        if (m === n) continue;
        var dx = Math.abs(m.x - n.x), dy = Math.abs(m.y - n.y), top = m.y > n.y ? n : m;
        if (dx < n.w + m.w && dy < n.r + m.r + 26) return Infinity;
        sum += Math.min(2, far * far * .12 / (dx * dx + dy * dy)) + (top.y + top.r + 40 > (top === n ? m : n).y - 20 && dx < n.w + m.w ? .6 : 0);
      }
      for (i = 0; i < links.length; i++) {
        var l = links[i];
        if (l.a !== n && l.b !== n) { if (over(l, n)) sum += 9; continue; }
        var long = Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) / far;
        sum += long * .5 + Math.max(0, long - 1.6) * 1.5 + (l.mark && long * far < 80 * zoom ? 1.5 : 0); // 札を置く長さを残す
        for (j = 0; j < nodes.length; j++) if (over(l, nodes[j])) sum += 9;
        for (j = 0; j < links.length; j++) if (links[j] !== l) sum += joined(l, links[j]) ? (close(l, links[j]) ? 3 : 0) : cross(l, links[j]) ? 3 : 0;
      }
      return sum + (n.hub ? Math.hypot(n.x - W / 2, n.y - H / 2) / far * 2 : 0);
    };
    var tangle = function () {
      var bad = 0;
      links.forEach(function (l, i) {
        for (var j = i + 1; j < links.length; j++) if (joined(l, links[j]) ? close(l, links[j]) : cross(l, links[j])) bad += 1;
        nodes.forEach(function (n) { if (over(l, n)) bad += 3; });
      });
      return bad;
    };
    // 企業を1つずつ、読みにくさが最も減る場所へ移す。
    var tidy = function () {
      for (var round = 0; round < 6; round++) {
        var moved = false;
        nodes.forEach(function (n) {
          var x = n.x, y = n.y, now = cost(n), best = [now, x, y];
          for (var i = 0; i < 15; i++) for (var j = 0; j < 13; j++) {
            n.x = W * (i + .5) / 15; n.y = H * (j + .5) / 13; inside(n);
            var c = cost(n);
            if (c < best[0] - .05) best = [c, n.x, n.y];
          }
          n.x = best[1]; n.y = best[2];
          if (best[0] < now) moved = true;
        });
        if (!moved) break;
      }
    };
    // いくつかの並びを試し、いちばん絡みの少ないものを使う。乱数を使わないので、毎回同じ形になる。同じ大きさに戻ったときは、前の結果を使う。
    var known = {};
    var arrange = function () {
      var same = W + 'x' + H, tries = [], best = known[same], put = function (at) { nodes.forEach(function (n, i) { n.x = at[i][0]; n.y = at[i][1]; n.vx = n.vy = 0; }); };
      var spots = function () { return nodes.map(function (n) { return [n.x, n.y]; }); };
      calm = false;
      for (var turn = 0; !best && turn < 16; turn++) {
        nodes.forEach(function (n, i) {
          var way = i * 2.4 * (1 + turn * .37) + turn, out = n.hub ? 0 : .12 + .3 * ((i * (turn + 3)) % nodes.length) / nodes.length;
          n.x = W / 2 + Math.cos(way) * W * out; n.y = H / 2 + Math.sin(way) * H * out; n.vx = n.vy = 0;
        });
        for (var t = 0; t < 260; t++) step(Math.max(.05, 1 - t / 250));
        tries.push({ bad: tangle(), at: spots() });
      }
      if (!best) tries.sort(function (p, q) { return p.bad - q.bad; }).slice(0, 6).forEach(function (one) {
        put(one.at); tidy();
        var bad = tangle();
        if (!best || bad < best.bad) best = { bad: bad, at: spots() };
      });
      known[same] = best;
      put(best.at);
      nodes.forEach(function (n) { n.hx = n.x; n.hy = n.y; });
      box.dataset.tangle = best.bad;
      heat = 0; calm = true;
    };
    var draw = function () {
      var width = Math.round(graph.clientWidth);
      if (width && roomy()) width = Math.max(720, width);
      var tall = roomy() ? Math.max(820, graph.clientHeight) : box.classList.contains('big') ? Math.max(480, graph.clientHeight) : width > 640 ? Math.max(576, Math.min(656, Math.round(width * .72) + 16)) : 636;
      if (!width || width === W && tall === H) return;
      cancelAnimationFrame(moving);
      // 幅があるときは、企業名を大きくする。
      W = width; H = tall; zoom = W > 640 ? 15 / 13 : 1;
      nodes.forEach(size);
      graph.textContent = '';
      svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'class': zoom > 1 ? 'large' : '', 'aria-label': box.querySelector('h2').textContent + 'の関係図' }, graph);
      scale = 1;
      sizes.forEach(function (b) { b.disabled = false; });
      if (roomy()) svg.style.width = W + 'px';
      links.forEach(function (l) {
        var base = { 'data-kind': l.kind };
        l.line = el('line', l.pending ? { 'data-kind': l.kind, 'data-pending': 1 } : base, svg);
        l.tip = l.kind !== '連携' ? el('polygon', { 'data-kind': l.kind, 'class': 'tip' }, svg) : null;
      });
      nodes.forEach(function (n) {
        n.g = el('g', { 'class': 'node' + (n.hub ? ' hub' : ''), tabindex: 0, role: 'button', 'aria-label': n.li.querySelector('b').textContent + '、関係' + n.deg + '件' }, svg);
        if (n.page) n.g.setAttribute('data-page', 1);
        if (n.group) n.g.setAttribute('data-group', 1);
        el('rect', { 'class': 'hit name', x: -n.w, y: 0, width: n.w * 2, height: n.r + 10 + 14 * zoom }, n.g); // 企業名の上も押せるようにする
        el('circle', { 'class': 'hit', r: Math.max(22, n.r + 4) }, n.g);
        if (n.group) el('rect', { 'class': 'dot', x: -n.r * .9, y: -n.r * .9, width: n.r * 1.8, height: n.r * 1.8, rx: 3 }, n.g); else el('circle', { 'class': 'dot', r: n.r }, n.g);
        el('text', { y: n.r + 3 + 13 * zoom }, n.g).textContent = n.name;
        var from = null, dragged = false;
        var at = function (e) { var r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
        n.g.addEventListener('pointerdown', function (e) { dragged = false; from = at(e); from.far = false; from.still = e.pointerType === 'touch' && (roomy() || e.target.matches('.name, text')); if (!from.still) try { n.g.setPointerCapture(e.pointerId); } catch (x) { /* 取れなくても押すことはできる */ } });
        n.g.addEventListener('pointermove', function (e) {
          if (!from) return;
          var p = at(e);
          if (!from.far && Math.abs(p.x - from.x) + Math.abs(p.y - from.y) < (from.still ? 10 : 5)) return;
          if (from.still) { from.far = true; return; } // 指で企業名からなぞったときは、画面を動かす操作とみなし、選びもしない
          from.far = n.held = true; n.x = p.x; n.y = p.y; inside(n); n.hx = n.x; n.hy = n.y;
          if (heat < .3) { heat = .5; run(); }
        });
        var drop = function () { dragged = !!from && from.far; from = null; n.held = false; };
        n.g.addEventListener('pointerup', drop);
        n.g.addEventListener('pointercancel', drop);
        // 離した時点（pointerup）で選ぶと、下から出る説明のリンクを同じ操作で押してしまうので、click で選ぶ。
        n.g.addEventListener('click', function () { if (!dragged) pick(picked === n.key ? '' : n.key); });
        n.g.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') light(n.key); });
        n.g.addEventListener('pointerleave', function () { if (!from) light(picked); });
        n.g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(picked === n.key ? '' : n.key); } });
      });
      links.forEach(function (l) { l.text = l.mark ? el('text', { 'class': 'mark' }, svg) : null; if (l.text) l.text.textContent = l.mark; });
      // 図だけを切り取っても出所が分かるように、図の中に書く。
      el('text', { 'class': 'own', x: W - 10, y: H - 9 }, svg).textContent = '© 有限会社デジタルリサーチ';
      arrange();
      place(); light(picked);
    };
    box.querySelectorAll('.kinds [data-kind]').forEach(function (b) {
      b.addEventListener('click', function () {
        off[b.dataset.kind] = !off[b.dataset.kind];
        b.setAttribute('aria-pressed', String(!off[b.dataset.kind]));
        light(picked); tell();
      });
    });
    // 図を画面いっぱいに広げる。広げている間は、後ろの部分を操作できないようにする。
    var wide = box.querySelector('.wide');
    var grow = function (on) {
      if (on === box.classList.contains('big')) return;
      box.classList.toggle('big', on);
      document.documentElement.classList.toggle('held', on);
      wide.textContent = on ? '元の大きさに戻す' : '大きく表示';
      wide.setAttribute('aria-pressed', String(on));
      box.classList.remove('told');
      seek.options[0].text = on && roomy() ? '企業を選ぶ' : '選んでください';
      for (var e = box; e !== document.body; e = e.parentElement) Array.from(e.parentElement.children).forEach(function (s) { if (s !== e) s.inert = on; });
      draw(); show(true);
    };
    wide.addEventListener('click', function () { grow(!box.classList.contains('big')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('big')) { grow(false); wide.focus(); } });
    // 企業を名前で選ぶ欄（狭い画面だけに出す）。中心の企業、つながりの多い企業の順。
    nodes.slice().sort(function (a, b) { return b.hub - a.hub || b.deg - a.deg; }).forEach(function (n) { seek.add(new Option(n.name + '（' + n.deg + '件）', n.key)); });
    seek.addEventListener('change', function () { pick(this.value); });
    // 図と一覧の行き来。一覧の「図で見る」は、中心でない方の企業を選んで図へ送る。
    var up = function () { board.scrollIntoView({ block: 'start' }); };
    box.querySelector('.to-list').addEventListener('click', function () { rest.open = true; rest.scrollIntoView({ block: 'start' }); rest.querySelector('summary').focus({ preventScroll: true }); });
    box.querySelector('.to-graph button').addEventListener('click', function () { up(); (by[picked] || by[box.dataset.hub] || nodes[0]).g.focus({ preventScroll: true }); });
    links.forEach(function (l) {
      var b = document.createElement('button'), n = l.a.hub ? l.b : l.a;
      b.type = 'button'; b.className = 'show'; b.textContent = '図で見る';
      b.setAttribute('aria-label', l.li.querySelector('h3').textContent + 'を図で見る');
      b.addEventListener('click', function () { pick(n.key); up(); n.g.focus({ preventScroll: true }); });
      l.li.querySelector('.kind').append(b);
    });
    box.querySelectorAll('.kinds, .aim, .board, .board + .note, .to-graph').forEach(function (e) { e.hidden = false; });
    rest.open = false;
    return { id: box.dataset.map, box: box, draw: draw, pick: pick, grow: grow };
  };
  var maps = Array.from(root.querySelectorAll('.map')).map(build), tabs = Array.from(root.querySelectorAll('.which button')), now;
  var open = function (id, key, quiet) {
    now = maps.find(function (m) { return m.id === id; }) || maps[0];
    maps.forEach(function (m) { m.grow(false); m.box.hidden = m !== now; });
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.map === now.id)); });
    now.draw(); now.pick(key, quiet);
  };
  var read = function () { var h = decodeURIComponent(location.hash.slice(1)).split(':'); open(h[0], h[1] || '', true); };
  tabs.forEach(function (b) { b.addEventListener('click', function () { open(b.dataset.map, ''); }); });
  root.querySelector('.which').hidden = false;
  window.addEventListener('hashchange', read);
  window.addEventListener('resize', function () { now.draw(); });
  read();
})();
