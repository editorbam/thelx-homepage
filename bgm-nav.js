/* THE LX — 음악이 끊기지 않는 페이지 이동 (2026-12-10)
   문제: 페이지를 새로 열면 사파리는 소리를 다시 막는다(브라우저 정책) → 메뉴를 누를 때마다 음악이 멈춤.
   방식: 음악이 흐르는 동안 사이트 안 링크를 누르면 페이지를 새로 열지 않고,
         지금 페이지(음악을 틀고 있는 쪽)는 그대로 둔 채 그 위에 다음 페이지를 화면 가득 끼워 넣는다(iframe).
         주소창·제목·뒤로 가기는 끼워 넣은 페이지에 맞춘다. 음악이 꺼져 있으면 아무것도 하지 않는다(보통 이동).
   짝: 각 페이지 배경 음악 스크립트 첫머리의 "끼워진 페이지면 자기 음악을 켜지 않는다" 가드.
   음악 장치가 있는 페이지를 늘리면 아래 PAGES에도 추가할 것. */
(function () {
  var me = document.currentScript;
  var BASE = '/';
  try { BASE = new URL('.', me.src).pathname; } catch (e) {}
  var PAGES = /^(?:|index\.html|as\.html|faq\.html|heat\.html|pricing\.html|privacy\.html|recommend\.html|safenumber\.html|stores\.html|story\.html|technology\.html|warranty\.html|tesla\.html|night\/|night\/index\.html|night\/coffee\.html|night\/film\.html)$/;

  // 사이트 안, 음악 장치가 있는 페이지로 가는 보통 링크인지
  function pick(a) {
    if (!a || a.hasAttribute('download')) return null;
    var t = (a.getAttribute('target') || '').toLowerCase();
    if (t && t !== '_self') return null;
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return null; }
    if (u.origin !== location.origin || u.pathname.indexOf(BASE) !== 0) return null;
    return PAGES.test(u.pathname.slice(BASE.length)) ? u : null;
  }

  var shellTop = null;
  try { if (window.top !== window.self && window.top.__bgmShell) shellTop = window.top; } catch (e) { shellTop = null; }

  /* ── 끼워진 페이지 쪽 ── */
  if (shellTop) {
    // 사이트 밖·전화·음악 장치 없는 페이지로 가는 링크는 틀 밖(창 전체)으로 보낸다
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var raw = a.getAttribute('href') || '';
      if (raw.charAt(0) === '#' || /^javascript:/i.test(raw)) return;
      if (pick(a)) return;
      var t = (a.getAttribute('target') || '').toLowerCase();
      if (!t || t === '_self') a.setAttribute('target', '_top');
    }, true);

    // 바깥에 떠 있는 소리 버튼: 메뉴·제품 창이 열리면 숨기고, 스크롤 중에는 물러나게
    try {
      var topBody = shellTop.document.body, topBtn = shellTop.document.getElementById('heroSound');
      var mirror = function () {
        var c = document.body.classList;
        topBody.classList.toggle('bgm-hide-btn', c.contains('menu-open') || c.contains('pd-open'));
      };
      new MutationObserver(mirror).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      mirror();
      var dimT = null;
      window.addEventListener('scroll', function () {
        if (!topBtn) return;
        topBtn.classList.add('scrolling');
        clearTimeout(dimT);
        dimT = setTimeout(function () { topBtn.classList.remove('scrolling'); }, 700);
      }, { passive: true });
    } catch (e) {}
    return;
  }

  /* ── 음악을 틀고 있는 바깥 페이지 쪽 ── */
  var audio = document.getElementById('heroAudio');
  var btn = document.getElementById('heroSound');
  if (!audio || !btn || !window.history || !history.pushState) return;

  var css = document.createElement('style');
  css.textContent =
    'html.bgm-shell,html.bgm-shell body{height:100%!important;overflow:hidden!important}' +
    'html.bgm-shell body>*:not(#bgmFrame):not(#heroSound):not(#heroAudio){display:none!important}' +
    '#bgmFrame{position:fixed;top:0;left:0;width:100%;height:100%;border:0;z-index:10000;background:transparent}' +
    'body.bgm-hide-btn .hero-sound{opacity:0!important;pointer-events:none!important}';
  document.head.appendChild(css);

  var frame = null, failT = null, pausedVideos = [];
  var homeTitle = document.title;
  var root = document.documentElement;

  function showShell() {
    if (root.classList.contains('bgm-shell')) return;
    root.classList.add('bgm-shell');
    pausedVideos = [];
    [].forEach.call(document.querySelectorAll('video'), function (v) {
      if (!v.paused) { pausedVideos.push(v); try { v.pause(); } catch (e) {} }
    });
  }

  // 끼워진 페이지를 0.2초마다 살핀다 — 그릴 준비가 되면 바로 보여 주고(무거운 페이지를 끝까지 기다리지 않음),
  // 그 안에서 이동하면 주소창·제목을 맞춘다
  var watchT = null;
  function watch() {
    if (!frame) return;
    var href, doc;
    try {
      href = frame.contentWindow.location.href;
      doc = frame.contentDocument;
    } catch (e) { return; }
    if (!href || href === 'about:blank' || !doc || !doc.body || doc.readyState === 'loading') return;
    if (!root.classList.contains('bgm-shell') || frame.style.visibility === 'hidden') {
      clearTimeout(failT);
      showShell();
      frame.style.visibility = '';
      document.body.classList.remove('bgm-hide-btn');
    }
    if (doc.title && document.title !== doc.title) document.title = doc.title;
    if (location.href !== href) { try { history.replaceState({ bgm: 1, url: href }, '', href); } catch (e) {} }
  }

  function enter(url, push) {
    window.__bgmShell = true;
    if (push) history.pushState({ bgm: 1, url: url }, '', url);
    if (frame) { frame.src = url; return; }
    frame = document.createElement('iframe');
    frame.id = 'bgmFrame';
    frame.title = 'THE LX';
    frame.style.visibility = 'hidden';      // 다 뜰 때까지는 지금 화면을 그대로 보여 준다
    frame.addEventListener('load', watch);
    frame.src = url;
    document.body.appendChild(frame);
    clearInterval(watchT);
    watchT = setInterval(watch, 200);
    clearTimeout(failT);
    failT = setTimeout(function () {         // 10초 안에 못 띄우면 보통 이동으로 물러난다
      if (!root.classList.contains('bgm-shell')) location.reload();
    }, 10000);
  }

  function exit() {
    if (!frame && !root.classList.contains('bgm-shell')) return;
    clearTimeout(failT);
    clearInterval(watchT);
    window.__bgmShell = false;
    if (frame) { frame.parentNode.removeChild(frame); frame = null; }
    root.classList.remove('bgm-shell');
    document.body.classList.remove('bgm-hide-btn');
    document.title = homeTitle;
    pausedVideos.forEach(function (v) { try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} });
    pausedVideos = [];
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (audio.paused) return;                // 음악이 안 흐르면 보통 이동
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var raw = a.getAttribute('href') || '';
    if (raw.charAt(0) === '#') return;
    var u = pick(a);
    if (!u) return;
    if (u.pathname === location.pathname && u.search === location.search) return;   // 같은 페이지 안 이동
    e.preventDefault();
    enter(u.href, true);
  });

  // 뒤로·앞으로: 처음 페이지로 돌아오면 끼운 것을 걷고, 다시 앞으로 가면 다시 끼운다
  window.addEventListener('popstate', function (e) {
    var st = e.state;
    if (st && st.bgm) { if (!frame) enter(st.url, false); }
    else exit();
  });
})();
