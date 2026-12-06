'use strict';

// Config page. String.raw so the backslashes in the page script survive; no backticks or dollar-braces inside.
const PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Void Dub</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;background:radial-gradient(1200px 600px at 50% -10%,#1d1d1d,#000 60%);color:#f2f2f2;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;justify-content:center;padding:40px 16px}
  main{width:100%;max-width:640px}
  h1{font-size:34px;margin:0 0 4px;letter-spacing:-.02em}
  .sub{color:#9a9a9a;margin:0 0 24px}
  .card{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:18px;margin-bottom:16px;backdrop-filter:blur(18px)}
  label{display:block;font-weight:600;margin-bottom:6px}
  label small{font-weight:400;color:#8a8a8a;margin-left:6px}
  label.row{display:flex;gap:10px;align-items:flex-start;font-weight:400;margin:12px 0 0;cursor:pointer}
  textarea,input[type=text],input[type=password]{width:100%;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.14);border-radius:12px;color:#fff;padding:10px 12px;font:13px/1.4 ui-monospace,Consolas,monospace}
  textarea:focus,input:focus{outline:none;border-color:rgba(255,255,255,.4)}
  input[type=checkbox]{margin-top:4px;accent-color:#fff}
  .btns{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}
  button,a.btn{background:#fff;color:#000;border:0;border-radius:999px;padding:9px 18px;font:600 14px system-ui;cursor:pointer;text-decoration:none}
  a.ghost{background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)}
  .hint{color:#8a8a8a;font-size:13px;margin:12px 0 0}
</style>
</head>
<body>
<main>
  <h1>Void Dub</h1>
  <p class="sub">English dub first on foreign-language movies. The original audio stays right underneath.</p>

  <section class="card">
    <label for="ups">Your stream addons <small>one manifest link per line</small></label>
    <textarea id="ups" rows="5" placeholder="https://your-addon.example.com/.../manifest.json"></textarea>
    <label class="row"><input type="checkbox" id="dubOnly"> Hide original-language streams when an English dub exists</label>
    <label class="row"><input type="checkbox" id="keep"> Keep other-language dubs (French, German...) at the very bottom</label>
    <p class="hint">After installing Void Dub, remove those same addons from Nuvio, otherwise you will see their streams twice.</p>
  </section>

  <section class="card">
    <label for="tmdb">TMDB key <small>optional, only if the server has no TMDB_API_KEY set</small></label>
    <input id="tmdb" type="password" autocomplete="off" placeholder="free key from themoviedb.org">
  </section>

  <section class="card">
    <label for="url">Install link</label>
    <input id="url" type="text" readonly placeholder="add at least one stream addon above">
    <div class="btns">
      <button id="copy" type="button">Copy link</button>
      <a id="open" class="btn ghost" href="#">Open in Stremio</a>
    </div>
    <p class="hint">Nuvio: Settings, Addons, Add Addon, paste the link, Install.</p>
  </section>
</main>
<script>
(function () {
  var BASE = '__BASE__';
  var $ = function (id) { return document.getElementById(id); };
  function enc(o) {
    var b = new TextEncoder().encode(JSON.stringify(o)), s = '';
    b.forEach(function (x) { s += String.fromCharCode(x); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dec(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(a));
  }
  var m = location.pathname.slice(BASE.length).match(/^\/([^\/]+)\/configure\/?$/);
  if (m) {
    try {
      var c = dec(m[1]);
      $('ups').value = (c.upstreams || []).join('\n');
      $('dubOnly').checked = !!c.dubOnly;
      $('keep').checked = !!c.keepOthers;
      $('tmdb').value = c.tmdbKey || '';
    } catch (e) {}
  }
  function update() {
    var ups = $('ups').value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!ups.length) { $('url').value = ''; $('open').href = '#'; return; }
    var cfg = { upstreams: ups, dubOnly: $('dubOnly').checked, keepOthers: $('keep').checked, tmdbKey: $('tmdb').value.trim() };
    var path = BASE + '/' + enc(cfg) + '/manifest.json';
    $('url').value = location.origin + path;
    $('open').href = 'stremio://' + location.host + path;
  }
  ['ups', 'dubOnly', 'keep', 'tmdb'].forEach(function (id) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  });
  $('copy').addEventListener('click', function () {
    var v = $('url').value;
    if (!v) return;
    var done = function () { $('copy').textContent = 'Copied'; setTimeout(function () { $('copy').textContent = 'Copy link'; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, function () { $('url').select(); document.execCommand('copy'); done(); });
    else { $('url').select(); document.execCommand('copy'); done(); }
  });
  update();
})();
</script>
</body>
</html>`;

/** base is a fixed mount path chosen by the caller ('' or '/void-dub'), so it is safe to inline. */
function renderPage(base = '') {
  return PAGE.replace('__BASE__', base);
}

module.exports = { PAGE: renderPage(''), renderPage };
