/* The first page of the live demo: starts the service worker (demo-sw.js), shows how far it is, then opens the page that was asked for. */
(function () {
  var root = new URL(document.documentElement.dataset.root || './', location.href), $ = function (id) { return document.getElementById(id); };
  function fail(title, text) { $('wait').hidden = true; $('fail').hidden = false; $('ftitle').textContent = title; $('ftext').textContent = text; }
  function step(t) { if ($('step').textContent !== t) $('step').textContent = t; }
  function part(n) { $('fill').style.transform = 'scaleX(' + n + ')'; $('meter').setAttribute('aria-valuenow', Math.round(n * 100)); }
  if (!('serviceWorker' in navigator) || !window.WebAssembly || !window.indexedDB || !window.TransformStream) return fail('This browser can’t run the demo', 'Private windows and browsers inside other apps often block what it needs. Open this page in a normal Safari, Chrome, Edge or Firefox window.');
  var tries = 0; try { tries = +(sessionStorage.getItem('hh-demo-tries') || 0); if (/[?&]again/.test(location.search)) tries = 0; sessionStorage.setItem('hh-demo-tries', tries + 1); } catch (e) {}
  if (tries > 3) { try { sessionStorage.removeItem('hh-demo-tries'); } catch (e) {} return fail('The demo did not start', 'Something in this browser stops it. Try again, or use another browser.'); }

  function ready(w) {   // the worker that is in charge, or about to be
    if (w.state === 'activated') return Promise.resolve(w);
    return new Promise(function (ok, no) { w.addEventListener('statechange', function () { if (w.state === 'activated') ok(w); else if (w.state === 'redundant') no(new Error('The demo was replaced by a newer one.')); }); });
  }
  navigator.serviceWorker.register(new URL('demo-sw.js', root), { scope: root.pathname, updateViaCache: 'none' }).then(function (reg) {
    return ready(reg.installing || reg.waiting || reg.active);
  }).then(function (w) {
    return new Promise(function (ok, no) {
      var c = new MessageChannel();
      c.port1.onmessage = function (e) {
        var d = e.data; if (d.ok) ok(); else if (d.error) no(new Error(d.error));
        else if (d.step) { part(1); step(d.step); } else if (d.part !== undefined) { part(d.part); step(d.part < 1 ? 'Downloading, about 8 MB, only the first time' : 'Starting'); }
      };
      w.postMessage({ demo: 'start' }, [c.port2]);
    });
  }).then(function () {
    if (/start\.html$/.test(location.pathname)) location.replace(root.href); else location.reload();   // now the app answers at this address
  }).catch(function (e) { fail('The demo did not start', String(e && e.message || e)); });
  $('again').addEventListener('click', function () { try { sessionStorage.removeItem('hh-demo-tries'); } catch (e) {} location.reload(); });
})();
