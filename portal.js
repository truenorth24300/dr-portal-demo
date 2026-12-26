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

  // 狭い画面では、上部メニューを「メニュー」ボタンで開閉する。
  var mast = document.querySelector('.mast'), menu = mast.querySelector('.menu');
  menu.hidden = false;
  mast.classList.add('ready');
  menu.addEventListener('click', function () { menu.setAttribute('aria-expanded', String(mast.classList.toggle('open'))); });

  // 注目ニュース。左の見出しを選ぶと、右の内容と関連情報が替わる。
  var choose = document.querySelector('.spot .choose');
  if (choose) {
    var heads = Array.from(choose.children), shows = Array.from(document.querySelectorAll('.spot article'));
    var turn = function (n) {
      heads.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === n)); shows[i].hidden = i !== n; });
    };
    heads.forEach(function (b, i) { b.addEventListener('click', function () { turn(i); }); });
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
  var feeds = [];

  function setChosen(list) {
    chosen = list;
    document.cookie = COOKIE + '=' + chosen.join('.') + '; path=/; max-age=' + (chosen.length ? 31536000 : 0) + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    paint();
  }
  function paint() {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(chosen.includes(b.dataset.theme))); });
    clear.hidden = !chosen.length;
    feeds.forEach(function (show) { show(false); });
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.theme;
      setChosen(chosen.includes(t) ? chosen.filter(function (x) { return x !== t; }) : chosen.concat(t));
    });
  });
  clear.addEventListener('click', function () { setChosen([]); buttons[0].focus(); });

  // 一覧ごとに、絞り込み・分野の優先表示・「残りを表示」を付ける。
  document.querySelectorAll('.feed[data-limit]').forEach(function (feed) {
    var tabs = feed.querySelector('.tabs');
    if (!tabs) return;
    var limit = Number(feed.dataset.limit);
    var list = feed.querySelector('.latest');
    var rows = Array.from(list.children); // 注目度の順
    var more = feed.querySelector('.more button');
    var tag = '', ranked = rows.slice(), sort = feed.querySelector('.sort');
    function heading(text) {
      var li = document.createElement('li');
      li.className = 'group';
      li.textContent = text;
      return li;
    }
    function show(all) {
      var hits = rows.filter(function (r) { return !tag || r.dataset.tag === tag; });
      var first = hits.filter(function (r) { return r.dataset.themes.split(',').some(function (t) { return chosen.includes(t); }); });
      var rest = hits.filter(function (r) { return !first.includes(r); });
      var order = first.concat(rest);
      rows.forEach(function (r) { r.hidden = true; });
      order.forEach(function (r, i) { r.hidden = !all && i >= limit; });
      list.replaceChildren.apply(list, order.concat(rows.filter(function (r) { return !hits.includes(r); })));
      if (chosen.length) {
        list.prepend(heading(first.length ? '選んだ分野 ' + first.length + '本' : '選んだ分野の記事はありません'));
        if (rest.length && !rest[0].hidden) rest[0].before(heading('そのほか ' + rest.length + '本'));
      }
      more.hidden = all || order.length <= limit;
      more.textContent = '残り' + (order.length - limit) + '本を表示';
      return order;
    }
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      tag = b.dataset.tag;
      tabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      show(false);
    });
    if (sort) {
      sort.hidden = false;
      sort.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var day = function (r) { return r.querySelector('time').dateTime; };
        rows = b.dataset.sort ? ranked.slice().sort(function (x, y) { return day(y).localeCompare(day(x)); }) : ranked;
        sort.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        show(false);
      });
    }
    // 押したボタンは消えるので、続きの1本目へ移る。
    more.addEventListener('click', function () { show(true)[limit].querySelector('a').focus(); });
    tabs.hidden = false;
    feeds.push(show);
  });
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
  var STEP = 30;
  var form = root.querySelector('form'), list = root.querySelector('.firm-list'), sort = root.querySelector('[name=sort]');
  var count = root.querySelector('.bar b'), reset = root.querySelector('.reset'), empty = root.querySelector('.empty'), more = root.querySelector('.more button');
  var keys = Array.from(form.querySelectorAll('[data-key]'));
  var state = { q: '', in: '', place: '', theme: '', kind: '', key: '', sort: 'year' }, limit = STEP;

  // 全角・半角、大文字・小文字、ひらがな・カタカナ、空白と記号の違いを無くす。氢（簡体字）と氫（繁体字）も同じとみなす。
  function plain(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 96); })
      .replace(/氫/g, '氢').replace(/[\s・･.,，、。'’&＆\-‐–—−()（）「」]/g, '');
  }
  // 文章は読点ごとに分け、前後の語がつながって別の語に当たるのを防ぐ。
  function parts(p) {
    var span = p.querySelector('span'), text = span.textContent, flat = '', at = [];
    // 比べる形にした1文字ごとに、元の文章での位置を覚えておく。強調するときに使う。
    Array.from(text).reduce(function (i, c) {
      var s = /[、。]/.test(c) ? '|' : plain(c);
      for (var n = 0; n < s.length; n++) at.push([i, i + c.length]);
      flat += s;
      return i + c.length;
    }, 0);
    var also = p.dataset.also.split('|').filter(Boolean).map(function (x) { return x.split('=').map(plain); });
    return { span: span, text: text, flat: flat, at: at, also: also };
  }
  function has(names, word) { return names.some(function (t) { return t.includes(word); }); }
  function says(part, word) { return part.flat.includes(word) || part.also.some(function (x) { return x[0].includes(word); }); }
  // 当たった語に印を付ける。別の書き方で当たったときは、文章にある方の語に付ける。
  function mark(part, words) {
    var on = [];
    words.forEach(function (w) {
      // そのまま書いてあるときも、同じ意味の語（液体水素と液化水素など）があれば両方に付ける。
      var here = part.flat.includes(w);
      var find = part.also.filter(function (x) { return here ? x[0] === w : x[0].includes(w); }).map(function (x) { return x[1]; }).concat(here ? w : []);
      find.forEach(function (f) {
        for (var i = part.flat.indexOf(f); f && i > -1; i = part.flat.indexOf(f, i + f.length)) {
          for (var n = part.at[i][0]; n < part.at[i + f.length - 1][1]; n++) on[n] = true;
        }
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
    return { li: li, find: d.find.split('|').map(plain), tech: parts(li.querySelector('.tech')), work: parts(biz), biz: biz, year: Number(d.year), place: d.placeOf.split('|'), theme: d.themes.split('|'), kind: [d.kind], key: d.keys.split('|'), date: d.new, lead: Number(d.lead), kana: d.kana };
  });
  var byName = function (a, b) { return a.kana.localeCompare(b.kana, 'ja'); };
  var orders = {
    new: function (a, b) { return b.date.localeCompare(a.date) || b.lead - a.lead || byName(a, b); },
    year: function (a, b) { return b.year - a.year || b.lead - a.lead || b.date.localeCompare(a.date) || byName(a, b); },
    lead: function (a, b) { return b.lead - a.lead || b.date.localeCompare(a.date) || byName(a, b); },
    name: byName
  };

  function paint() {
    var words = state.q.split(/[\s　]+/).map(plain).filter(Boolean);
    var hits = rows.filter(function (r) {
      return ['place', 'theme', 'kind', 'key'].every(function (f) { return !state[f] || r[f].includes(state[f]); }) &&
        words.every(function (w) { return state.in !== 'work' && has(r.find, w) || state.in !== 'name' && (says(r.tech, w) || says(r.work, w)); });
    });
    hits.forEach(function (r) {
      var named = function (w) { return state.in !== 'work' && has(r.find, w); };
      r.later = words.every(named) ? 0 : 1;
      // 一覧に見えている社名と取り組みだけでは一致した理由が分からないとき、事業内容も出す。
      r.biz.hidden = words.every(function (w) { return named(w) || says(r.tech, w); });
    });
    hits.sort(function (a, b) { return a.later - b.later || orders[state.sort](a, b); });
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
    return hits;
  }
  function save() {
    var p = new URLSearchParams();
    Object.keys(state).forEach(function (f) { if (state[f] && !(f === 'sort' && state[f] === 'year')) p.set(f, state[f]); });
    if (limit > STEP) p.set('n', limit);
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '')); } catch (e) { /* 残せない環境でも、この画面の中では使える */ }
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
      state[f] = el.value;
    });
    state.key = keys.some(function (b) { return b.dataset.key === p.get('key') && !b.disabled; }) ? p.get('key') : '';
    limit = Math.min(rows.length, Math.max(STEP, parseInt(p.get('n'), 10) || STEP));
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.elements.q.addEventListener('input', function () { change('q', this.value); });
  Array.from(form.elements.in).forEach(function (r) { r.addEventListener('change', function () { change('in', this.value); }); });
  ['place', 'theme', 'kind'].forEach(function (f) { form.elements[f].addEventListener('change', function () { change(f, this.value); }); });
  sort.addEventListener('change', function () { change('sort', this.value); });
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
  form.hidden = false;
  sort.parentNode.hidden = false;
  read();
  paint();
})();

// 企業ページ：過去の記事の「主語として登場」の切り替えと「残りを表示」。
(function () {
  var past = document.querySelector('.past');
  if (!past) return;
  var limit = Number(past.dataset.limit), rows = Array.from(past.querySelectorAll('.list li'));
  var tabs = past.querySelector('.tabs'), more = past.querySelector('.more button'), lead = '', all = false;
  function show() {
    var hits = rows.filter(function (r) { return !lead || r.dataset.lead; });
    rows.forEach(function (r) { r.hidden = true; });
    hits.forEach(function (r, i) { r.hidden = !all && i >= limit; });
    more.hidden = all || hits.length <= limit;
    more.textContent = '残り' + (hits.length - limit) + '本を表示';
    return hits;
  }
  if (tabs) {
    tabs.hidden = false;
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      lead = b.dataset.lead;
      tabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      show();
    });
  }
  more.addEventListener('click', function () {
    all = true;
    var next = show()[limit];
    next.tabIndex = -1;
    next.focus();
  });
  show();
})();
