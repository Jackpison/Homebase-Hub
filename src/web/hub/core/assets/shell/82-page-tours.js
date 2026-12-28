  /* ---------- (1.84.4) Page tours: Take the Tour in each page's Settings (Links, Info, Cards, Tasks, Files) and as a Quick Action in Ctrl+K (also for Tools).
     The steps live here, one list per page; the tour is the same Stepper card as the Home Tour. It never opens by itself. A Settings row only needs a
     button with data-hub-tour. spot is a selector for the part of the page to light up (the first one that can be seen). */
  var PAGE_TOURS = {
    links: { name: 'Links', steps: [
      { h: 'Tabs and Categories', p: 'Links sit in categories, and categories sit on tabs. Use a tab for each topic, like Work or Home.', spot: '.tabi, #grid' },
      { h: 'Find a Link', p: 'Type in the search box to find a link at once.', spot: '#q' },
      { h: 'Edit', p: 'Press Edit to add links, move them between categories and change tabs.', spot: '#editBtn' },
      { h: 'Make It Yours', p: 'Links Settings has Page Style, Most Used, Visit Counts and more.', spot: '' }] },
    info: { name: 'Info', steps: [
      { h: 'Boxes on Tabs', p: 'Each box keeps a note, a list or some code. Boxes sit on tabs.', spot: '#panels' },
      { h: 'Find Anything', p: 'Search looks inside every box on the page.', spot: '#q' },
      { h: 'Pins and Reminders', p: 'Pin a box to keep it on top. Give a box a reminder date and the page tells you when it is near.', spot: '#panels' },
      { h: 'Edit', p: 'Press Edit to add boxes, move them and make a tab private.', spot: '#editBtn' }] },
    cards: { name: 'Cards', steps: [
      { h: 'Your Cards', p: 'Your cards in one list, with the bank, the holder and the fee dates.', spot: '#list' },
      { h: 'Find and Filter', p: 'Search, pick a holder, or press the funnel for bank, network, type and sort. Wallet draws your cards like real ones.', spot: '#fq, #filters' },
      { h: 'Holders and Banks', p: 'The page menu has Holders and Banks, so each card picks them from a list.', spot: '' },
      { h: 'Keep It Private', p: 'Lock Cards with a password. Locked data is encrypted in your browser.', spot: '#lockBtn' }] },
    tasks: { name: 'Tasks', steps: [
      { h: 'Your Tasks', p: 'Tasks with due dates, prices and repeats.', spot: '#list' },
      { h: 'Three Views', p: 'Your lists, then Calendar, Analytics and Completed.', spot: '#stats [data-view=cal]' },
      { h: 'Add a Task', p: 'Type a task and press Add. More Options opens the full form, with a date and Remind Me.', spot: '#qaf, #addp' },
      { h: 'Filters', p: 'Filters narrow the list by status, price or place. Sort is next to it.', spot: '#fbtn' }] },
    files: { name: 'Files', steps: [
      { h: 'Your Files', p: 'Your starred and newest files are on top in Quick Access, then your folders and files.', spot: '#list' },
      { h: 'New', p: 'New uploads files or a folder and makes folders. You can also drop files anywhere on the page.', spot: '#newb' },
      { h: 'Share and Lock', p: 'A file can have a share link, or be locked with a passphrase that stays in your browser.', spot: '#list' },
      { h: 'Trash', p: 'Deleted files wait in Trash. Files Settings sets how long they stay.', spot: '' }] },
    tools: { name: 'Tools', steps: [
      { h: 'Find a Tool', p: 'Type in the search box, or pick a section on the left. Every tool runs in your browser.', spot: '#tools-q' },
      { h: 'Start With a File', p: 'Drop a file here to see every tool that can use it. The one you pick opens with your file in it.', spot: '.hdrop' },
      { h: 'Favourites and Recent', p: 'Star a tool to keep it in Favourites. Recent shows the ones you used last.', spot: 'a[href="#/favourites"]' },
      { h: 'Organise', p: 'Organise lets you hide the tools you do not use.', spot: 'a[href="#/organise"]' }] }
  };
  function pageTour() {
    var spec = PAGE_TOURS[APP]; if (!spec || document.getElementById('ix-tour')) return;
    langMore('help');
    var box = document.createElement('div'); box.id = 'ix-tour'; box.className = 'ix-tour'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('{page} Tour', { page: tr(spec.name) }));
    document.body.appendChild(box);
    var lit = null;
    function spot(sel) {
      if (lit) lit.classList.remove('ix-spot'); lit = null;
      var l = sel ? document.querySelectorAll(sel) : [];
      for (var i = 0; i < l.length; i++) if (l[i].offsetParent || l[i].getClientRects().length) { lit = l[i]; break; }
      if (lit) { lit.classList.add('ix-spot'); if (lit.scrollIntoView) lit.scrollIntoView({ block: 'nearest' }); }
    }
    function close() { spot(null); box.remove(); }
    stepper(box, { kind: 'dots', frame: true, complete: 'Done', skip: close, done: '', onDone: close,
      steps: spec.steps.map(function (st) { return { title: st.h, html: '<h3 class="ix-tour-h">' + esc(tr(st.h)) + '</h3><p class="ix-tour-p">' + esc(tr(st.p)) + '</p>', enter: function () { spot(st.spot); } }; }) });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-hub-tour]'); if (!b) return;
    var d = b.closest('dialog'); if (d && d.open) d.close();   // the Settings window closes, then the tour opens
    setTimeout(pageTour, 250);
  });
