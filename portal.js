(function () {
  // 見本・購読などのクリックを種類だけ送る。失敗しても画面の動きには影響させない。
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-click]');
    if (!a || !navigator.sendBeacon) return;
    navigator.sendBeacon(window.drPortal.click, new Blob([JSON.stringify({ kind: a.dataset.click })], { type: 'application/json' }));
  });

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
    var tag = '';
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
    // 押したボタンは消えるので、続きの1本目へ移る。
    more.addEventListener('click', function () { show(true)[limit].querySelector('a').focus(); });
    tabs.hidden = false;
    feeds.push(show);
  });
  pick.hidden = false;
  paint();
})();
