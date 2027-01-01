/* The small Demo button on every page of the live demo: what this is, Start Over, and where to get the real thing. */
(function () {
  // Firefox sends a request marked keepalive past the service worker, which is the server here, so a change was lost: the mark is taken off
  var send = window.fetch; if (!send.hhDemo) { window.fetch = function (u, o) { return send.call(window, u, o && o.keepalive ? Object.assign({}, o, { keepalive: false }) : o); }; window.fetch.hhDemo = true; }
  if (window.top !== window || document.getElementById('hh-demo')) return;
  try { sessionStorage.removeItem('hh-demo-tries'); } catch (e) {}
  var root = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  var box = document.createElement('div'); box.id = 'hh-demo';
  box.innerHTML = '<button type="button" class="hh-pill" aria-expanded="false" aria-controls="hh-pop"><i></i>Demo</button>' +
    '<div id="hh-pop" role="dialog" aria-label="About this demo" hidden><b>You are in a live demo</b><p>Change anything. It stays in this browser, and your copy is deleted after a day.</p>' +
    '<p>Logged out? The password is <code>homebase-demo</code></p><div class="hh-act"><a class="hh-pri">Get Homebase Hub</a><button type="button" class="hh-over">Start Over</button></div>' +
    '<a class="hh-back">Back to the Website</a></div>';
  box.querySelector('.hh-pri').href = new URL('../install/', root).href; box.querySelector('.hh-back').href = new URL('../', root).href;
  document.body.appendChild(box);
  // room under a long page, so the button never covers its last line
  function room() { document.body.classList.toggle('hh-room', document.documentElement.scrollHeight - (document.body.classList.contains('hh-room') ? 60 : 0) > innerHeight + 4); }
  if (window.ResizeObserver) new ResizeObserver(room).observe(document.body); room();
  var pill = box.querySelector('.hh-pill'), pop = box.querySelector('#hh-pop'), over = box.querySelector('.hh-over');
  function show(on) { pop.hidden = !on; pill.setAttribute('aria-expanded', String(on)); }
  pill.addEventListener('click', function () { show(pop.hidden); });
  document.addEventListener('click', function (e) { if (!box.contains(e.target)) show(false); });
  box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); show(false); pill.focus(); } });
  over.addEventListener('click', function () {
    var w = navigator.serviceWorker && navigator.serviceWorker.controller; if (!w) return location.assign(root + 'start.html?again');
    over.disabled = true; over.textContent = 'Starting Over';
    var c = new MessageChannel(); c.port1.onmessage = function (e) { if (e.data.ok) location.assign(root.href); else if (e.data.error) { over.disabled = false; over.textContent = 'Start Over'; } };
    w.postMessage({ demo: 'over' }, [c.port2]);
  });
})();
