  /* ---------- Features (1.76.0): a showcase of what the site offers, page by page (the same words as the website's feature pages).
     It holds no settings: each page keeps its own (Files Settings in Files, Home Settings in Home, and so on). ---------- */
  var FEATS = [
    { id: "home", name: tr("Home"), c: "#3b82f6", ic: ICON.home, url: "web/home/",
      lead: tr("Your own start page: a clock, your day in frosted-glass widgets, and background photos that change. Show it with the bar, or without it."),
      hl: [[tr("Widgets, just for you"), tr("Today's tasks with Quick Add, a countdown, a note from Info, recent tools, a calendar, a scratch pad, a quote, world clocks and the weather. Visitors see only the clock.")],
        [tr("Photos with credit"), tr("Each photo keeps its credit in the corner.")],
        [tr("Phone-sized copies"), tr("Large photos get a smaller copy for phones, so the page opens quickly.")],
        [tr("With or without the bar"), tr("Show the start page full screen, or keep the bar. It is a setting in Settings, Appearance, Look.")],
        [tr("Search from anywhere"), tr("Press / or Ctrl+K on any page to search Links, Info, Tasks and Tools at once.")],
        [tr("Animated designs"), tr("Sixteen backgrounds drawn live, from React Bits: light, galaxies, waves and more. Choose which take turns and change their colours. The heaviest are for computers only.")],
        [tr("Glass your way"), tr("Home Settings sets the glass: Light, Dark or Solid, how see-through, and how much it blurs.")],
        [tr("Pull for a new photo"), tr("On a phone, pull down from the top for the next background.")]] },
    { id: "links", name: tr("Links"), c: "#22c55e", ic: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', url: "web/links/",
      lead: tr("Bookmarks in tabs and categories, with icons saved on your server. Bring yours from any browser in a minute."),
      hl: [[tr("Import with a preview"), tr("Pick the file, see how many links and which folders become which categories, then choose a new tab or an existing one. Links you already have are not added twice.")],
        [tr("Easy to undo"), tr("A copy of Links is kept just before an import, in Settings, Backup and Restore, Go Back in Time.")],
        [tr("Colours and sizes"), tr("Each tab can have its own column colours and text sizes.")],
        [tr("Encrypted tabs"), tr("Tabs can be encrypted with your passphrase. The keys are made in your browser.")],
        [tr("See which links you open most"), tr("Each link shows how often it was opened, at the end of its row. Only you see the numbers; links in encrypted tabs are never counted.")],
        [tr("One bar while you edit"), tr("Press the pencil, choose Edit This Page, and Colors, Fetch Icons, Import Bookmarks and Links Settings sit in one bar at the bottom.")]] },
    { id: "info", name: tr("Info"), c: "#a855f7", ic: ICON.log, url: "web/info/",
      lead: tr("Notes in tabs. Each tab holds 1 to 12 boxes, or is written as one document with an outline."),
      hl: [[tr("Boxes you can size and arrange"), tr("Each tab holds 1 to 12 boxes. Resize them and put them where you want.")],
        [tr("Cards or a document"), tr("Arrange boxes as cards, or write the tab as one document with an outline.")],
        [tr("Export as PDF or text"), tr("Export one tab, or all of them.")],
        [tr("Found by search"), tr("Search covers the text of your notes, not only their titles.")],
        [tr("Undo after a delete"), tr("Delete a box or a tab by mistake and a message offers Undo for 7 seconds. It comes back with its text, also in a locked tab.")],
        [tr("Settings in one window"), tr("Info Settings holds privacy, text sizes and how the edit bar looks.")]] },
    { id: "cards", name: tr("Cards"), c: "#ec4899", ic: 'M3 6h18v12H3zM3 10h18', url: "web/cards/",
      lead: tr("Your cards in a table you can search and filter, with the yearly charges added up."),
      hl: [[tr("One searchable table"), tr("Search your cards, and filter by bank, network, type and holder.")],
        [tr("Table, By Holder or Wallet"), tr("See your cards in a table, by person, or drawn like real cards in their bank's colour.")],
        [tr("Yearly charges added up"), tr("See what your cards cost you in a year.")],
        [tr("Export to Excel"), tr("Take a copy whenever you need one.")],
        [tr("Sent only after login"), tr("Card data is not sent to a browser until you are logged in.")],
        [tr("Holders and Banks"), tr("One window to rename or add the people your cards belong to, and one for every bank: its name, the link it opens, and how many cards.")]] },
    { id: "tasks", name: tr("Tasks"), c: "#f59e0b", ic: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9', url: "web/tasks/",
      lead: tr("Add a task in plain words, set it to repeat, and get a reminder on your phone when it is due."),
      hl: [[tr("Add in plain words"), tr("Type a name, a price and how often, like Netflix 649 monthly 5 Nov, and the task fills itself in.")],
        [tr("Calendar and analytics"), tr("See your tasks on a calendar, and how they add up in Analytics.")],
        [tr("Done, Skip or Snooze on Telegram"), tr("Handle a reminder from the message itself: snooze for 1 hour, 3 hours or until tomorrow.")],
        [tr("Year in Review"), tr("A PDF that looks back over your year of bills, renewals and chores.")],
        [tr("Calendar Link"), tr("Turn it on in Tasks Settings for a secret link, and your tasks show up in Google Calendar, Apple Calendar or Outlook. A new link ends the old one.")],
        [tr("Tasks Settings"), tr("Your currency, when a task counts as due soon, what the page opens on, and how dates look.")]] },
    { id: "files", name: tr("Files"), c: "#0ea5e9", ic: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', url: "web/files/",
      lead: tr("Keep documents, photos and anything else on your own server, in folders you name. Each file is locked in your browser before it is sent, so the server only ever holds scrambled data."),
      hl: [[tr("Quick Access"), tr("Your starred and newest files as pictures on top, then your folders, then your files.")],
        [tr("Point and act"), tr("Share, Download and Star appear when you point at a row, and the list says who can see each file.")], [tr("Folders, search and preview"), tr("Make folders, search by name, and open a picture, a PDF or a text file without downloading it. A folder downloads as one zip.")],
        [tr("Locked before it leaves your browser"), tr("Every file has its own key, and the name is locked too. Your passphrase unlocks them; the server never gets it.")],
        [tr("Share links you control"), tr("Make a link for one file and choose when it ends. The key sits after the # in the address, so it is never sent to your server. Switch share links off to end them all.")],
        [tr("Starred and Recent"), tr("Star the files you reach for, and see the newest ones under Recent.")],
        [tr("Share from your phone"), tr("In the installed app on Android, share a photo or a file to Homebase Hub and save it to Files, or open it in Tools.")],
        [tr("Files Settings"), tr("The storage limit, share links on or off, and how long the Trash keeps things.")]] },
    { id: "tools", name: tr("Tools"), c: "#14b8a6", ic: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z', url: "web/tools/",
      lead: tr("Resize and convert images, merge and sign PDFs, work out loans and savings, make invoices, scan QR codes and more. Search, star your favourites and get on with your day."),
      hl: [[tr("Start with a file"), tr("Drop a photo, a PDF or a table on the page and see every tool that can use it. The one you pick opens with your file in it.")],
        [tr("Heavy engines load on demand"), tr("OCR, background removal and PDF encryption load only when a tool needs them.")],
        [tr("Favourites and your own order"), tr("Star favourites, drag tools to reorder them or move them between sections, and hide the ones you never use.")],
        [tr("Side menu or tabs"), tr("Show the sections as a side menu, or as tabs on top. Phones always get tabs.")],
        [tr("Search them all"), tr("Find a tool by name or by what it does.")],
        [tr("Calculators and documents"), tr("Loans, savings, deposits, percentages, dates, units and amounts in words; invoices as PDF, text compare, Markdown and spreadsheets.")],
        [tr("Saved presets"), tr("Keep a signature, a watermark, a QR style, image sizes or your business details on your server, while logged in. They are in your backups too.")]] }
  ];
  FEATS.forEach(function (f) { f.c = K.pageColor(f.id); });   // (1.79.3) each page wears its own color, the one on its tab in the bar
  // (1.77.3) where each page keeps its settings: buttons under What It Does that open them
  var REL = { home: [[tr('Style'), 'look'], [tr('Controls'), 'controls'], [tr('Glass'), 'glass']],
    links: [[tr('Back Up Links'), 'backup/overview'], [tr('Export Bookmarks'), 'backup/export'], [tr('Import Bookmarks'), 'backup/restore']],
    info: [[tr('Back Up Info'), 'backup/overview'], [tr('Lock Tabs'), 'security/encryption']],
    cards: [[tr('Back Up Cards'), 'backup/overview'], [tr('Lock Cards'), 'security/encryption']],
    tasks: [[tr('Notifications'), 'notifications'], [tr('Instant Replies'), 'notifications/ask']],
    files: [[tr('Encryption'), 'security/encryption'], [tr('Back Up Files'), 'backup/overview']],
    tools: [] };
  FEATS.forEach(function (f) { f.rel = REL[f.id] || []; });
  /* (1.87.0) Telegram has a card too: it is the other part that can be turned off */
  var TG = { id: 'telegram', name: 'Telegram', c: SEC_TILE.telegram[0], ic: ICON.send, go: 'notifications',
    lead: tr('Reminders, login alerts and backups, sent to your phone by your own bot. Answer a reminder right from the message.'),
    hl: [[tr('Reminders with buttons'), tr('A task that is due arrives as a message with Done, Skip and Snooze.')],
      [tr('Login alerts and approval'), tr('Hear about every login, and approve a new one with a tap.')],
      [tr('Backups to Telegram'), tr('A copy of your site sent to the chat on a schedule.')],
      [tr('Instant Replies'), tr('Ask the bot for today\'s tasks, add one, mark one done or get a backup, without opening the site.')]],
    rel: [[tr('Telegram Setup'), 'notifications/setup'], [tr('What You Get'), 'notifications/what'], [tr('Instant Replies'), 'notifications/ask']] };
  /* (1.79.0) Turn Off What You Don't Use: a switch for each page that can go. Off is for real: the page and what it runs stop, and Telegram leaves Settings > Notifications. Your data stays. */
  var OFFS = [['telegram', 'Telegram', tr('The bot, reminders, Telegram backups and login approval stop. Notifications on your devices stay.')], ['tasks', tr('Tasks'), tr('The page and its reminders stop.')], ['cards', tr('Cards'), tr('The page stops.')],
    ['files', tr('Files'), tr('The page and its share links stop.')], ['tools', tr('Tools'), tr('The page stops.')]];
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
          if (!j.ok) { c.checked = !c.checked; er.textContent = trm(j.error || 'Could not save.'); return; }
          if (my !== offN) return;
          S.off = j.state.off || []; remember(S); decorateNav(); redraw();
          if (p.isConnected) { var y = window.scrollY; pFeatures(p); window.scrollTo({ top: y, behavior: 'instant' }); var sw = p.querySelector('[data-off="' + c.dataset.off + '"]'); if (sw) sw.focus({ preventScroll: true }); }   // (1.87.0) the card says Off and drops Open
          toast((c.checked ? 'Turned on again: ' : 'Turned off: ') + (OFFS.filter(function (o) { return o[0] === c.dataset.off; })[0] || [0, ''])[1] + '.');
        }, function () { c.checked = !c.checked; er.textContent = tr("Can't reach the server. Nothing was changed."); });
        offQ = offQ.then(null, function () {});
      };
    });
  }
  /* (1.87.0) Features is one page: a card for each page and for Telegram, with its switch on the card and What It Does opening under it;
     then the help as five small tiles; then one line of notes to read. The old #ft-home and the like open the page with that card open. */
  var ftOpen = '', ftJump = '';
  function ftCard(f) {
    var off = S.off || [], o = OFFS.filter(function (x) { return x[0] === f.id; })[0], isOff = !!o && off.indexOf(f.id) >= 0, open = ftOpen === f.id;
    var isNew = f.hl.some(function (h) { return h[2]; });
    return '<div class="ix-fcard' + (isOff ? ' off' : '') + (open ? ' open' : '') + '" id="ix-ft-' + f.id + '" style="--fc:' + f.c + '">' +
      '<div class="ix-fch"><span class="ix-tile-i ix-fci" aria-hidden="true">' + svg(f.ic) + '</span><b>' + esc(f.name) + (isNew ? ' <span class="ix-cl-tag">' + tr('New') + '</span>' : '') + '</b>' +
        (o ? '<input type="checkbox" class="ix-sw" data-off="' + f.id + '"' + (isOff ? '' : ' checked') + ' aria-label="' + esc(tr('{name} is on', { name: f.name })) + '" title="' + esc(tr('Off') + ': ' + o[2]) + '">' : '<span class="ix-pill">' + tr('Always On') + '</span>') + '</div>' +
      '<p>' + (isOff ? '<b>' + tr('Off.') + '</b> ' + esc(o[2]) + ' ' + tr('Your data stays.') : esc(f.lead)) + '</p>' +
      '<div class="ix-fca">' + (isOff ? '' : (f.go ? '<button type="button" class="ix-btn" data-fgo="' + f.go + '">' + tr('Open') + '</button>' : '<a class="ix-btn" href="' + K.ROOT + f.url + '">' + tr('Open') + '</a>')) +
        '<button type="button" class="ix-btn ix-fmb" data-ftm="' + f.id + '" aria-expanded="' + open + '" aria-controls="ix-fm-' + f.id + '">' + tr('What It Does') + svg('M6 9l6 6 6-6') + '</button></div>' +
      '<div class="ix-fmore" id="ix-fm-' + f.id + '"' + (open ? '' : ' hidden') + '>' +
        '<div class="ix-fhl">' + f.hl.map(function (h, i) { return '<div class="ix-fhl-c"><span class="ix-fhl-n">' + (i + 1) + '</span><div><b>' + esc(h[0]) + (h[2] ? ' <span class="ix-cl-tag">' + tr('New') + '</span>' : '') + '</b><p>' + esc(h[1]) + '</p></div></div>'; }).join('') + '</div>' +
        (f.rel.length || K.tips.has(f.id) ? '<div class="ix-frel"><span>' + tr('Related Settings') + '</span>' + f.rel.map(function (r) { return '<button type="button" class="ix-btn" data-rel="' + r[1] + '">' + esc(r[0]) + '</button>'; }).join('') +
          (K.tips.has(f.id) ? '<button type="button" class="ix-btn" data-tips="' + f.id + '">' + tr('Show Tips') + '</button>' : '') + '</div>' : '') +
      '</div></div>';
  }
  function htile(o) {
    return '<div class="ix-htile' + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><div class="ix-hth"><span class="ix-tile-i" style="--sc:' + o.c + '" aria-hidden="true">' + svg(o.ic) + '</span><b>' + o.title + '</b>' + (o.top || '') + '</div>' +
      '<p>' + o.desc + '</p><div class="ix-hta">' + (o.act || '') + '</div></div>';
  }
  function pFeatures(p) {
    var jump = ftJump; ftJump = ''; if (jump) ftOpen = jump;
    p.innerHTML = '<div class="ix-sect">' + tr('Pages') + '</div><p class="ix-note ix-fnote">' + tr('A switch turns a page off for real, not only hidden: it stops answering and its background work stops. Your data stays.') + '</p>' +
      '<div class="ix-fgrid">' + FEATS.concat([TG]).map(ftCard).join('') + '</div><p class="ix-err" id="ix-offe"></p>' +
      '<div class="ix-sect">' + tr('Help and Tips') + '</div><div class="ix-help"></div><p class="ix-note ix-fread" hidden></p>';
    bindOff(p);
    p.querySelectorAll('[data-ftm]').forEach(function (b) { b.onclick = function () {
      var id = b.dataset.ftm, c = b.closest('.ix-fcard'), m = c.querySelector('.ix-fmore'), open = m.hidden;
      p.querySelectorAll('.ix-fcard.open').forEach(function (x) { if (x !== c) { x.classList.remove('open'); x.querySelector('.ix-fmore').hidden = true; x.querySelector('[data-ftm]').setAttribute('aria-expanded', 'false'); } });
      m.hidden = !open; c.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); ftOpen = open ? id : '';
      if (open) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }; });
    p.querySelectorAll('.ix-fmore').forEach(function (m) { m.onkeydown = function (e) { if (e.key === 'Escape') { e.stopPropagation(); var b = m.closest('.ix-fcard').querySelector('[data-ftm]'); b.click(); b.focus(); } }; });
    p.querySelectorAll('[data-fgo]').forEach(function (b) { b.onclick = function () { go(b.dataset.fgo); }; });
    p.querySelectorAll('[data-rel]').forEach(function (b) { b.onclick = function () { go(b.dataset.rel); }; });
    p.querySelectorAll('[data-tips]').forEach(function (b) { b.onclick = function () { var f = FEATS.filter(function (x) { return x.id === b.dataset.tips; })[0]; K.tips.reset(f.id); location.href = K.ROOT + f.url; }; });   // (1.82.1) the page's tips show again when it opens
    if (jump) { var jc = p.querySelector('#ix-ft-' + jump); if (jc) setTimeout(function () { jc.scrollIntoView({ block: 'start' }); }, 30); }
    helpCards(p.querySelector('.ix-help'));
    // (1.77.2) the notes that used to be a tab of What's New (how updating works and a few things worth knowing): one line of links, each opens in a window
    var nb = p.querySelector('.ix-fread');
    clLoad().then(function (cl) {
      if (!cl.notes.length || !nb.isConnected) return;
      nb.innerHTML = '<span>' + tr('Read more:') + '</span>' + cl.notes.map(function (x, i) { return '<button type="button" class="ix-linkbtn" data-note="' + i + '">' + esc(tr(x.title)) + '</button>'; }).join('');
      nb.hidden = false;
      nb.querySelectorAll('[data-note]').forEach(function (b) { b.onclick = function () {
        var x = cl.notes[+b.dataset.note];
        openDlg('<h2>' + esc(x.title) + '</h2><div class="ix-md">' + mdBlocks(x.body) + '</div><div class="ix-row" style="justify-content:flex-end"><button type="button" class="ix-btn pri" data-ix="close">' + tr('Done') + '</button></div>');
      }; });
    }).catch(function () {});
  }
