  /* ---------- Features (1.76.0): a showcase of what the site offers, page by page (the same words as the website's feature pages).
     It holds no settings: each page keeps its own (Files Settings in Files, Home Settings in Home, and so on). ---------- */
  var FEATS = [
    { id: "home", name: "Home", c: "#3b82f6", ic: ICON.home, url: "web/home/",
      lead: "Your own start page: a clock, your day in frosted-glass widgets, and background photos that change. Show it with the bar, or without it.",
      hl: [["Widgets, just for you", "Today's tasks with Quick Add, a countdown, a note from Info, recent tools, a calendar, a scratch pad, a quote, world clocks and the weather. Visitors see only the clock."],
        ["Photos with credit", "Each photo keeps its credit in the corner."],
        ["Phone-sized copies", "Large photos get a smaller copy for phones, so the page opens quickly."],
        ["With or without the bar", "Show the start page full screen, or keep the bar. It is a setting in Settings, Appearance, Look."],
        ["Search from anywhere", "Press / or Ctrl+K on any page to search Links, Info, Tasks and Tools at once."],
        ["Animated designs", "Sixteen backgrounds drawn live, from React Bits: light, galaxies, waves and more. Choose which take turns and change their colours. The heaviest are for computers only."],
        ["Glass your way", "Home Settings sets the glass: Light, Dark or Solid, how see-through, and how much it blurs."],
        ["Pull for a new photo", "On a phone, pull down from the top for the next background."]] },
    { id: "links", name: "Links", c: "#22c55e", ic: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', url: "web/links/",
      lead: "Bookmarks in tabs and categories, with icons saved on your server. Bring yours from any browser in a minute.",
      hl: [["Import with a preview", "Pick the file, see how many links and which folders become which categories, then choose a new tab or an existing one. Links you already have are not added twice."],
        ["Easy to undo", "A copy of Links is kept just before an import, in Settings, Backup and Restore, Earlier Versions."],
        ["Colours and sizes", "Each tab can have its own column colours and text sizes."],
        ["Encrypted tabs", "Tabs can be encrypted with your passphrase. The keys are made in your browser."],
        ["See which links you open most", "Each link shows how often it was opened, at the end of its row. Only you see the numbers; links in encrypted tabs are never counted."],
        ["One bar while you edit", "Press the pencil, choose Edit This Page, and Colors, Fetch Icons, Import Bookmarks and Links Settings sit in one bar at the bottom."]] },
    { id: "info", name: "Info", c: "#a855f7", ic: ICON.log, url: "web/info/",
      lead: "Notes in tabs. Each tab holds 1 to 12 boxes, or is written as one document with an outline.",
      hl: [["Boxes you can size and arrange", "Each tab holds 1 to 12 boxes. Resize them and put them where you want."],
        ["Cards or a document", "Arrange boxes as cards, or write the tab as one document with an outline."],
        ["Export as PDF or text", "Export one tab, or all of them."],
        ["Found by search", "Search covers the text of your notes, not only their titles."],
        ["Undo after a delete", "Delete a box or a tab by mistake and a message offers Undo for 7 seconds. It comes back with its text, also in a locked tab."],
        ["Settings in one window", "Info Settings holds privacy, text sizes and how the edit bar looks."]] },
    { id: "cards", name: "Cards", c: "#ec4899", ic: 'M3 6h18v12H3zM3 10h18', url: "web/cards/",
      lead: "Your cards in a table you can search and filter, with the yearly charges added up.",
      hl: [["One searchable table", "Search your cards, and filter by bank, network, type and holder."],
        ["Yearly charges added up", "See what your cards cost you in a year."],
        ["Export to Excel", "Take a copy whenever you need one."],
        ["Sent only after login", "Card data is not sent to a browser until you are logged in."],
        ["Holders and Banks", "One window to rename or add the people your cards belong to, and one for every bank: its name, the link it opens, and how many cards."]] },
    { id: "tasks", name: "Tasks", c: "#f59e0b", ic: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9', url: "web/tasks/",
      lead: "Add a task in plain words, set it to repeat, and let Telegram nudge you with Done, Skip and Snooze.",
      hl: [["Add in plain words", "Type a name, a price and how often, like Netflix 649 monthly 5 Nov, and the task fills itself in."],
        ["Calendar and analytics", "See your tasks on a calendar, and how they add up in Analytics."],
        ["Done, Skip or Snooze on Telegram", "Handle a reminder from the message itself: snooze for 1 hour, 3 hours or until tomorrow."],
        ["Year in Review", "A PDF that looks back over your year of bills, renewals and chores."],
        ["Calendar Link", "Turn it on in Tasks Settings for a secret link, and your tasks show up in Google Calendar, Apple Calendar or Outlook. A new link ends the old one."],
        ["Tasks Settings", "Your currency, when a task counts as due soon, what the page opens on, and how dates look."]] },
    { id: "files", name: "Files", c: "#0ea5e9", ic: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', url: "web/files/",
      lead: "Keep documents, photos and anything else on your own server, in folders you name. Each file is locked in your browser before it is sent, so the server only ever holds scrambled data.",
      hl: [["Suggested for You", "Your newest files sit above the list as cards, so what you were just working on is one click away.", 1], ["Point and act", "Share, Download and Star appear when you point at a row, and the list says who can see each file.", 1], ["Folders, search and preview", "Make folders, search by name, and open a picture, a PDF or a text file without downloading it. A folder downloads as one zip."],
        ["Locked before it leaves your browser", "Every file has its own key, and the name is locked too. Your passphrase unlocks them; the server never gets it."],
        ["Share links you control", "Make a link for one file and choose when it ends. The key sits after the # in the address, so it is never sent to your server. Switch share links off to end them all."],
        ["Starred and Recent", "Star the files you reach for, and see the newest ones under Recent."],
        ["Share from your phone", "In the installed app on Android, share a photo or a file to Homebase Hub and save it to Files, or open it in Tools."],
        ["Files Settings", "The storage limit, share links on or off, and how long the Trash keeps things."]] },
    { id: "tools", name: "Tools", c: "#14b8a6", ic: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z', url: "web/tools/",
      lead: "Resize and convert images, merge and sign PDFs, work out loans and savings, make invoices, scan QR codes and more. Search, star your favourites and get on with your day.",
      hl: [["Heavy engines load on demand", "OCR, background removal and PDF encryption load only when a tool needs them."],
        ["Favourites and your own order", "Star favourites, drag tools to reorder them or move them between sections, and hide the ones you never use."],
        ["Side menu or tabs", "Show the sections as a side menu, or as tabs on top. Phones always get tabs."],
        ["Search them all", "Find a tool by name or by what it does."],
        ["Calculators and documents", "Loans, savings, deposits, percentages, dates, units and amounts in words; invoices as PDF, text compare, Markdown and spreadsheets."],
        ["Saved presets", "Keep a signature, a watermark, a QR style, image sizes or your business details on your server, while logged in. They are in your backups too."]] }
  ];
  FEATS.forEach(function (f) { f.c = K.pageColor(f.id); });   // (1.79.3) each page wears its own color, the one on its tab in the bar
  // (1.77.3) where each page keeps its settings: buttons on the page's Features tab that open them
  var REL = { home: [['Style', 'look'], ['Controls', 'controls'], ['Glass', 'glass']],
    links: [['Back Up Links', 'backup/overview'], ['Export Bookmarks', 'backup/export'], ['Import Bookmarks', 'backup/restore']],
    info: [['Back Up Info', 'backup/overview'], ['Lock Tabs', 'security/encryption']],
    cards: [['Back Up Cards', 'backup/overview'], ['Lock Cards', 'security/encryption']],
    tasks: [['Telegram Messages', 'telegram/messages'], ['Instant Replies', 'telegram/instant-replies']],
    files: [['Encryption', 'security/encryption'], ['Back Up Files', 'backup/overview']],
    tools: [] };
  FEATS.forEach(function (f) { f.rel = REL[f.id] || []; });
  FEATS.forEach(function (f) { PANES['ft-' + f.id] = function (p) { pFeature(p, f); }; PANE_FN.set('ft-' + f.id, PANES['ft-' + f.id]); });   // (the tabs themselves are listed in SECTIONS)
  /* (1.79.0) Turn Off What You Don't Use: a switch for each page that can go. Off is for real: the page and what it runs stop, and Telegram's settings hide. Your data stays. */
  var OFFS = [['telegram', 'Telegram', 'The bot, reminders, Telegram backups and login approval stop. The Telegram settings hide.'], ['tasks', 'Tasks', 'The page and its reminders stop.'], ['cards', 'Cards', 'The page stops.'],
    ['files', 'Files', 'The page and its share links stop.'], ['tools', 'Tools', 'The page stops.']];
  function applyOff() { var off = S.off || [], b = PAGE && PAGE.querySelector('[data-sec=telegram]'); if (b) b.hidden = off.indexOf('telegram') >= 0; }
  function offCard() {
    var off = S.off || [];
    return rowCard({ ic: ICON.gear, title: 'Turn Off What You Do Not Use', desc: 'Off is for real, not only hidden: the page stops answering and what it runs in the background stops. Your data stays, and turning it on again brings everything back.',
      body: '<div class="ix-offl">' + OFFS.map(function (o) {
        return '<label class="ix-tg"><span>' + o[1] + '<small>' + o[2] + '</small></span><input type="checkbox" data-off="' + o[0] + '"' + (off.indexOf(o[0]) < 0 ? ' checked' : '') + ' aria-label="' + o[1] + ' is on"></label>';
      }).join('') + '</div><p class="ix-err" id="ix-offe"></p>' });
  }
  /* (1.86.17) one save at a time: two switches flipped quickly sent two saves that could land in either order, so the older list
     won and a page came back on. Each save now waits for the one before, sends the switches as they are when it goes out,
     and only the last reply redraws the page (an earlier one would flip back a switch that was changed after it). */
  var offQ = Promise.resolve(), offN = 0;
  function bindOff(p) {
    p.querySelectorAll('[data-off]').forEach(function (c) {
      c.onchange = function () {
        var er = p.querySelector('#ix-offe'), my = ++offN;
        er.textContent = '';
        offQ = offQ.then(function () {
          var off = [].slice.call(p.querySelectorAll('[data-off]')).filter(function (x) { return !x.checked; }).map(function (x) { return x.dataset.off; });
          return api('features_off', { off: off });
        }).then(function (j) {
          if (!j.ok) { c.checked = !c.checked; er.textContent = j.error || 'Could not save.'; return; }
          if (my !== offN) return;
          S.off = j.state.off || []; remember(S); applyOff(); redraw();
          toast((c.checked ? '' : 'Turned off: ') + (OFFS.filter(function (o) { return o[0] === c.dataset.off; })[0] || [0, ''])[1] + (c.checked ? ' is on again.' : '.'));
        }, function () { c.checked = !c.checked; er.textContent = "Can't reach the server. Nothing was changed."; });
        offQ = offQ.then(null, function () {});
      };
    });
  }
  function pFeatures(p) {
    /* (1.84.12) three plain parts under the switches: the pages, then help and tips, then notes to read */
    p.innerHTML = offCard() + '<div class="ix-sect">Pages</div><div class="ix-rcl">' + FEATS.map(function (f) {
      return rowCard({ ic: f.ic, color: f.c, title: esc(f.name) + (f.hl.some(function (h) { return h[2]; }) ? ' <span class="ix-cl-tag">New</span>' : ''), desc: esc(f.lead),
        act: '<a class="ix-btn" href="' + K.ROOT + f.url + '">Open</a><button type="button" class="ix-btn" data-ft="' + f.id + '">See More</button>' });
    }).join('') + '</div>';
    p.querySelectorAll('[data-ft]').forEach(function (b) { b.onclick = function () { subPane('ft-' + b.dataset.ft); }; });
    bindOff(p);
    // (1.82.1) the first-use tips: bring them all back, or turn them off
    p.insertAdjacentHTML('beforeend', '<div class="ix-sect">Help and Tips</div>');
    var hw = document.createElement('div'); hw.className = 'ix-rcl'; p.appendChild(hw);   // (1.86.2) Help and Tips is one box of rows
    var tp = document.createElement('div');
    var tipRow = function () {
      var off = K.tips.isOff();
      tp.innerHTML = rowCard({ ic: ICON.bell, title: 'First-Use Tips', desc: off ? 'Tips are off. Turn them on and they show again, one at a time, as you visit each page.' : 'A short note next to a feature the first time you see it, one per visit. Open a page below and press Show Tips to see its notes again.',
        act: '<button type="button" class="ix-btn" id="ix-tipall">' + (off ? 'Turn Tips On' : 'Show All Tips Again') + '</button>' + (off ? '' : '<button type="button" class="ix-btn" id="ix-tipoff">Turn Tips Off</button>') });
      var a = tp.querySelector('#ix-tipall'), o = tp.querySelector('#ix-tipoff');
      a.onclick = function () { K.tips.reset(); toast(off ? 'Tips are on.' : 'The tips will show again, one at a time.'); tipRow(); };
      if (o) o.onclick = function () { K.tips.setOff(true); toast('Tips are off.'); tipRow(); };
    };
    tipRow(); hw.appendChild(tp);
    // (1.82.5) hover hints: a short sentence with a pointer when you point at a setting or a button; on or off, and how fast
    var hp = document.createElement('div');
    var hintRow = function () {
      var on = K.hints.isOn(), d = K.hints.delay();
      hp.innerHTML = rowCard({ ic: ICON.info, title: 'Hover Hints', desc: on ? 'A short sentence appears when you point at a setting or a button and wait a moment. Computers only.' : 'Hints are off. Turn them on to see a short sentence when you point at a setting or a button.',
        act: '<button type="button" class="ix-btn" id="ix-hintonoff">' + (on ? 'Turn Hints Off' : 'Turn Hints On') + '</button>' +
          (on ? '<select class="ix-btn" id="ix-hintdelay" aria-label="How fast hints appear"><option value="fast">Fast</option><option value="normal">Normal</option><option value="slow">Slow</option></select>' : '') });
      hp.querySelector('#ix-hintonoff').onclick = function () { K.hints.setOn(!on); toast(on ? 'Hints are off.' : 'Hints are on.'); hintRow(); };
      var sel = hp.querySelector('#ix-hintdelay');
      if (sel) { sel.value = d; sel.onchange = function () { K.hints.setDelay(sel.value); toast('Hints appear ' + sel.value.toLowerCase() + '.'); }; }
    };
    hintRow(); hw.appendChild(hp);
    // (1.77.2) Install on Your Phone, Keyboard Shortcuts and Offline Reading moved here from Start Here: they are help about the site, not setup
    var hb = document.createElement('div'); hb.className = 'ix-help'; hw.appendChild(hb); helpCards(hb);
    // (1.77.2) the notes that used to be a tab of What's New (how updating works and a few things worth knowing), as the same row cards
    var nb = document.createElement('div'); p.appendChild(nb);
    clLoad().then(function (cl) {
      if (!cl.notes.length) return;
      nb.innerHTML = '<div class="ix-sect">Read More</div><div class="ix-rcl">' + cl.notes.map(function (x, i) {
        return rowCard({ ic: ICON.file, title: esc(x.title), act: '<button type="button" class="ix-btn" data-note="' + i + '" aria-expanded="false">Read</button>', body: '<div class="ix-md">' + mdBlocks(x.body) + '</div>', hide: true });
      }).join('') + '</div>';
      nb.querySelectorAll('[data-note]').forEach(function (b) { b.onclick = function () {
        var x = b.closest('.ix-rc').querySelector('.ix-rc-x'), open = x.hidden; x.hidden = !open; b.textContent = open ? 'Hide' : 'Read'; b.setAttribute('aria-expanded', open ? 'true' : 'false'); }; });
    }).catch(function () {});
  }
  function pFeature(p, f) {
    p.innerHTML = '<div class="ix-fhero" style="--fc:' + f.c + '"><span class="ix-fhero-i" style="background:' + f.c + '">' + svg(f.ic) + '</span><div class="ix-fhero-t"><div class="ix-fhero-h">' + esc(f.name) + '</div><p>' + esc(f.lead) + '</p></div>' +
      (K.tips.has(f.id) ? '<button type="button" class="ix-btn" data-tips="' + f.id + '">Show Tips</button>' : '') + '<a class="ix-btn pri" href="' + K.ROOT + f.url + '">Open ' + esc(f.name) + '</a></div>' +
      '<div class="ix-fhl">' + f.hl.map(function (h, i) { return '<div class="ix-fhl-c" style="--fc:' + f.c + '"><span class="ix-fhl-n">' + (i + 1) + '</span><div><b>' + esc(h[0]) + (h[2] ? ' <span class="ix-cl-tag">New</span>' : '') + '</b><p>' + esc(h[1]) + '</p></div></div>'; }).join('') + '</div>';
    var tb = p.querySelector('[data-tips]'); if (tb) tb.onclick = function () { K.tips.reset(f.id); location.href = K.ROOT + f.url; };   // (1.82.1) the page's tips show again when it opens
    if (f.rel.length) {
      var rb = document.createElement('div'); rb.className = 'ix-frel ix-autob ix-secb';   // (1.86.12) one row, like the rest of Settings
      rb.innerHTML = rowCard({ ic: ICON.gear, title: 'Related Settings', desc: 'Where ' + esc(f.name) + ' keeps its settings.', act: f.rel.map(function (r) { return '<button type="button" class="ix-btn" data-rel="' + r[1] + '">' + esc(r[0]) + '</button>'; }).join('') });
      p.appendChild(rb);
      rb.querySelectorAll('[data-rel]').forEach(function (b) { b.onclick = function () { go(b.dataset.rel); }; });
    }
  }
