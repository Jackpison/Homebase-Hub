"""Pages of the website that are built from data: the home page, the features hub, one page for each of the seven app pages,
Telegram, On your phone, the Tools finder and the FAQ. scripts/make-site.py imports this and wraps each body in the site's
header and footer. Plain HTML, no inline styles or scripts (the site's security policy allows neither), so the colours come
from classes (a-home, a-tasks ...) and the few positions that vary (the numbered dots on screenshots) from hot.css,
which make-site.py writes from HOT.
Every claim here comes from the README, the guide or the app itself. Keep it that way."""
import html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOT = set()          # (x, y) of every numbered dot used: make-site.py writes hot.css from this
REPO = 'https://github.com/Jackpison/Homebase-Hub'
LATEST = REPO + '/releases/latest'



def _shapes(names):
    """The floating shapes behind a page's top section (pictures from website/img; they move in site.js, and stay still for reduced motion)."""
    depth = {'left': .6, 'right': 1, 'ring': 1.6, 'globe': .4}
    return ('<div class="shapes" aria-hidden="true"><span class="glowm"></span>'
            + ''.join('<span class="sh s-%s" data-d="%s"><i></i></span>' % (n, depth[n]) for n in names) + '</div>')


SHAPES = _shapes(['left', 'right', 'ring', 'globe'])
SHAPES_Q = _shapes(['right', 'globe'])

def e(s): return html.escape(s, quote=True)
def I(n): return '{{i:%s}}' % n
def grad(s): return re.sub(r'\*(.+?)\*', r'<span class="grad">\1</span>', e(s))


def img(src, w, h, alt, prio=False):
    return '<img src="img/%s" alt="%s" width="%d" height="%d" %s>' % (src, e(alt), w, h, 'fetchpriority="high" decoding="async"' if prio else 'loading="lazy" decoding="async"')


def frame(src, w, h, alt, url, prio=False):
    return '<div class="frame"><div class="fbar" aria-hidden="true"><i></i><i></i><i></i><b>%s</b></div>%s</div>' % (e(url), img(src, w, h, alt, prio))


def hot(n, x, y):
    HOT.add((x, y)); return '<span class="hot hx%d hy%d" aria-hidden="true">%d</span>' % (x, y, n)


def chip(cls, ac, icon, title, sub):
    return '<div class="chip %s %s"><span class="ci">%s</span><span>%s<small>%s</small></span></div>' % (cls, ac, I(icon), e(title), e(sub))


# ---------------------------------------------------------------- the seven app pages
# Each: what it is, the facts worth a glance, the everyday problems it solves, the details we are proud of, and the
# numbered points on its screenshot (tour = text, hot = where on the picture, in percent).
NT = len(json.load(open(os.path.join(ROOT, 'tools-src', 'src', 'tools.json'), encoding='utf-8'))['tools'])   # the number of tools, from the one list
FEATURES = [
    dict(id='home', name='Home', ac='a-home', icon='home', url='yourdomain.com',
         h1='A start page that feels like *yours*.',
         lead='Your own start page: a clock, your day in frosted-glass widgets, and background photos that change. Show it with the bar, or without it.',
         pic=('home-2.webp', 1440, 683, "Homebase Hub's start page: a clock over a forest and lake photo, with glass widgets for today's tasks, a countdown, the weather and more"),
         chips=[('calendar', 'Widgets', 'Your day at a glance'), ('image', 'Photos that change', 'Credit in the corner')],
         facts=[('Widgets', 'tasks, notes, weather and more'), ('Photos', 'background photos that change'), ('Bar', 'shown, or left out'), ('App', 'installs on a phone or computer')],
         problems=[('Ten tabs to open every morning', 'One bar with every page, and search on / for Links, Info, Tasks and Tools', 'search'),
                   ('A start page you did not choose', 'Choose the background photos, the look and which pages show in the bar', 'palette'),
                   ('Heavy pictures on a slow phone', 'Every photo gets a phone-sized copy, so it loads fast', 'phone')],
         details=[('calendar', 'Widgets, just for you', "Today's tasks with Quick Add, a live countdown (days, hours, minutes and seconds), a note from Info, recent tools, a calendar, a scratch pad, a quote, world clocks and the weather. Visitors see only the clock."),
                  ('image', 'Photos with credit', 'Each photo keeps its credit in the corner.'), ('phone', 'Phone-sized copies', 'Large photos get a smaller copy for phones, so the page opens quickly.'),
                  ('settings', 'With or without the bar', 'Show the start page full screen, or keep the bar. It is a setting in Settings, Appearance, Look.'), ('search', 'Search from anywhere', 'Press / or Ctrl+K on any page to search Links, Info, Tasks and Tools at once.'),
                  ('image', 'Animated designs', 'Sixteen backgrounds drawn live, from React Bits: light, galaxies, waves and more. Choose which take turns and change their colours. The heaviest are for computers only.'), ('palette', 'Glass your way', 'Home Settings sets the glass: Light, Dark or Solid, how see-through, and how much it blurs.'), ('phone', 'Pull for a new photo', 'On a phone, pull down from the top for the next background.')],
         tour=[('A clock for everyone', 'The time, the date and a greeting, on a background photo that changes.'), ('Widgets in glass', 'Logged in, your day shows below: tasks, a countdown, the weather, a note and more. Click one to open it.'), ('Credit in the corner', 'Every photo keeps its credit, so you know whose picture it is.')],
         hot=[(50, 30), (50, 60), (84, 5)], everyday=('Ten tabs to open every morning', 'One bar with every page, and search on /')),
    dict(id='links', name='Links', ac='a-links', icon='link', url='yourdomain.com/web/links',
         h1='Every bookmark, *in its place*.',
         lead='Bookmarks in tabs and categories, with icons saved on your server. Bring yours from any browser in a minute.',
         pic=('shot-links.webp', 1440, 709, 'Links page with bookmarks in tabs and categories'),
         chips=[('link', 'Import bookmarks', 'Preview first, undo anytime'), ('lock', 'Encrypted tabs', 'Keys made in your browser')],
         facts=[('20', 'tabs of categories'), ('6', 'browsers you can import from'), ('Visits', 'see which links you open most'), ('Locked', 'tabs can be encrypted')],
         problems=[('Bookmarks stuck in one browser', 'Import the .html export from any browser, with a preview first', 'download'),
                   ('Icons that load from other websites', 'Fetch Icons saves each link\'s icon on your server', 'image'),
                   ('Private links in plain sight', 'Make a tab private, or encrypt it with your passphrase', 'lock')],
         details=[('download', 'Import with a preview', 'Pick the file, see how many links and which folders become which categories, then choose a new tab or an existing one. Links you already have are not added twice.'),
                  ('undo', 'Easy to undo', 'A copy of Links is kept just before an import, in Settings, Backup and Restore, Go Back in Time.'),
                  ('palette', 'Colours and sizes', 'Each tab can have its own column colours and text sizes.'), ('lock', 'Encrypted tabs', 'Tabs can be encrypted with your passphrase. The keys are made in your browser. A shield with a check marks a tab: blue for Private, green for Encrypted.'),
                  ('chart', 'See which links you open most', 'Each link shows how often it was opened, at the end of its row. Only you see the numbers; links in encrypted tabs are never counted.'),
                  ('settings', 'One bar while you edit', 'Press the gear, choose Edit This Page, and Colors, Fetch Icons, Import Bookmarks and Links Settings sit in one bar at the bottom.')],
         tour=[('Tabs and categories', 'Group links in categories, and the categories in tabs.'), ('Icons on your server', 'Fetch Icons saves each link\'s icon, so pages load without asking other sites.'),
               ('Private and encrypted tabs', 'Make a tab private, or encrypt it with your passphrase.')],
         hot=[(8, 15), (4, 29), (42, 15)], everyday=('Bookmarks stuck in one browser', 'Import from any browser, preview first, undo anytime')),
    dict(id='info', name='Info', ac='a-info', icon='note', url='yourdomain.com/web/info',
         h1='Notes you can *actually find*.',
         lead='Notes in tabs. Each tab holds 1 to 12 boxes, or is written as one document with an outline.',
         pic=('shot-info.webp', 1440, 709, 'Info page with notes in boxes'),
         chips=[('note', 'Cards or a document', 'Your choice for each tab'), ('lock', 'Encrypted tabs', 'For private notes')],
         facts=[('1 to 12', 'boxes in each tab'), ('2 ways', 'cards, or one document'), ('PDF', 'or text, one tab or all'), ('Locked', 'tabs can be encrypted')],
         problems=[('Notes scattered across apps', 'Boxes in tabs, side by side, in the size and order you want', 'note'),
                   ('Long notes you cannot get around in', 'Write a tab as one document with an outline', 'book'),
                   ('Private notes in plain sight', 'Encrypted tabs, with keys made in your browser', 'lock')],
         details=[('note', 'Boxes you can size and arrange', 'Each tab holds 1 to 12 boxes. Resize them and put them where you want.'), ('book', 'Cards or a document', 'Arrange boxes as cards, or write the tab as one document with an outline.'),
                  ('download', 'Export as PDF or text', 'Export one tab, or all of them.'), ('search', 'Found by search', 'Search covers the text of your notes, not only their titles.'),
                  ('undo', 'Undo after a delete', 'Delete a box or a tab by mistake and a message offers Undo for 7 seconds. It comes back with its text, also in a locked tab.'), ('settings', 'Settings in one window', 'Info Settings holds privacy, text sizes and how the edit bar looks.')],
         tour=[('Tabs of notes', 'Each tab holds up to 12 boxes.'), ('Boxes', 'Notes in boxes you can size and arrange.'), ('Encrypted tabs', 'Lock a tab with your passphrase.')],
         hot=[(24, 13), (38, 40), (62, 13)], everyday=('Notes scattered across apps', 'Boxes you can size, or one document with an outline')),
    dict(id='cards', name='Cards', ac='a-cards', icon='card', url='yourdomain.com/web/cards',
         h1='Every card, *one table*.',
         lead='Your cards in a table you can search and filter, with the yearly charges added up.',
         pic=('cards-crop.webp', 1440, 640, 'Cards page with a table of example cards'),
         chips=[('chart', 'Yearly charges', 'Added up for you'), ('download', 'Export to Excel', 'Whenever you need a copy')],
         facts=[('4', 'filters: bank, network, type, holder'), ('Yearly', 'charges added up'), ('Excel', 'export a copy'), ('Private', 'sent only after you log in')],
         problems=[('Which card was that fee on?', 'Every card in one table you can search and filter', 'card'),
                   ('Adding up yearly fees by hand', 'Yearly charges added up for you', 'calendar'),
                   ('Card details open to anyone', 'Nothing is sent to the browser until you log in', 'lock')],
         details=[('table', 'One searchable table', 'Search your cards, and filter by bank, network, type and holder.'), ('chart', 'Yearly charges added up', 'See what your cards cost you in a year.'),
                  ('card', 'Wallet', 'See each card drawn like a real one, in its bank\'s colour.'), ('download', 'Export to Excel', 'Take a copy whenever you need one.'), ('lock', 'Sent only after login', 'Card data is not sent to a browser until you are logged in.'),
                  ('home', 'Holders and Banks', 'One window to rename or add the people your cards belong to, and one for every bank: its name, the link it opens, and how many cards.')],
         tour=[('The summary', 'Your cards, limits and yearly charges at the top.'), ('Search and views', 'Search, pick a holder, or switch to Wallet.'), ('The table', 'Every card in one searchable table.')],
         hot=[(30, 12), (50, 27), (50, 62)], everyday=('Which card was that fee on?', 'Every card in one table, yearly charges added up')),
    dict(id='tasks', name='Tasks', ac='a-tasks', icon='tasks', url='yourdomain.com/web/tasks',
         h1='Bills, renewals and chores that *remind you*.',
         lead='Add a task in plain words, set it to repeat, and let Telegram nudge you with Done, Skip and Snooze.',
         pic=('shot-tasks.webp', 1440, 709, 'Tasks page with smart lists and a week strip'),
         chips=[('repeat', 'Repeats', 'Monthly, yearly, every 2 months'), ('gift', 'Year in Review', 'A PDF of your year')],
         facts=[('Repeats', 'monthly, yearly, every 2 months and more'), ('Lists', 'today, overdue, this week and more'), ('PDF', 'Year in Review'), ('3', 'buttons on Telegram: Done, Skip, Snooze')],
         problems=[('Missing a renewal date', 'A week strip and smart lists show what is due', 'calendar'),
                   ('Re-typing the same monthly bill', 'Repeats bring it back by itself, with its price', 'repeat'),
                   ('Checking an app to see what is due', 'A daily digest and Due Now messages come to you', 'send')],
         details=[('tasks', 'Add in plain words', 'Type a name, a price and how often, like Netflix 649 monthly 5 Nov, and the task fills itself in.'), ('chart', 'Calendar and analytics', 'See your tasks on a calendar, and how they add up in Analytics.'),
                  ('send', 'Done, Skip or Snooze on Telegram', 'Handle a reminder from the message itself: snooze for 1 hour, 3 hours or until tomorrow.'), ('gift', 'Year in Review', 'A PDF that looks back over your year of bills, renewals and chores.'), ('calendar', 'Calendar Link', 'Turn it on in Tasks Settings for a secret link, and your tasks show up in Google Calendar, Apple Calendar or Outlook. A new link ends the old one.'),
                  ('settings', 'Tasks Settings', 'Your currency, when a task counts as due soon, what the page opens on, and how dates look.')],
         tour=[('Smart lists', 'Today, overdue, this week and more, one click away.'), ('A week at a glance', 'See what is due on each day of the week.'),
               ('Dates, repeats, prices', 'Bills and renewals that come back by themselves.'), ('Add in plain words', 'Type Netflix 649 monthly and it understands.')],
         hot=[(12, 42), (52, 25), (60, 58), (42, 12)], everyday=('Forgotten bills and renewals', 'Due dates, repeats, and a nudge on Telegram')),
    dict(id='files', name='Files', ac='a-files', icon='folder', url='yourdomain.com/web/files',
         h1='Your files, *locked in your browser*.',
         lead='Keep documents, photos and anything else on your own server, in folders you name. Each file is locked in your browser before it is sent, so the server only ever holds scrambled data.',
         pic=('files.webp', 1440, 900, 'Files page with Quick Access, folder tiles, files and the details panel'),
         chips=[('lock', 'Locked in the browser', 'The server can not read a file or its name'), ('link', 'Share links', 'One file, one link, you choose when it ends')],
         facts=[('Locked', 'in your browser, names too'), ('5 GB', 'default limit, you can change it'), ('Links', 'share one file, with an end date'), ('Trash', 'kept 30 days, then removed')],
         problems=[('Documents scattered over free cloud drives', 'Folders, search and a preview on your own server', 'folder'),
                   ('Sending a file to someone', 'A share link where the key is in the link itself, so it never reaches your server', 'link'),
                   ('Deleting the wrong file', 'The Trash keeps it for 30 days, and Undo brings it back at once', 'undo')],
         details=[('folder', 'Folders, search and preview', 'Make folders, search by name, and open a picture, a PDF or a text file without downloading it. A folder downloads as one zip.'),
                  ('lock', 'Locked before it leaves your browser', 'Every file has its own key, and the name is locked too. Your passphrase unlocks them; the server never gets it.'),
                  ('link', 'Share links you control', 'Make a link for one file and choose when it ends. The key sits after the # in the address, so it is never sent to your server. Switch share links off to end them all.'),
                  ('star', 'Starred and Recent', 'Star the files you reach for, and see the newest ones under Recent.'),
                  ('phone', 'Share from your phone', 'In the installed app on Android, share a photo or a file to Homebase Hub and save it to Files, or open it in Tools.'),
                  ('folder', 'Drag and drop', 'Drag a file or folder onto a folder, onto a folder name in the path, or onto the Trash. Drag one of several picked rows to move them all.'),
                  ('settings', 'Files Settings', 'The storage limit, share links on or off, and how long the Trash keeps things.')],
         tour=[('Storage', 'How much room your files take, split by type.'), ('Quick Access and folders', 'Starred and newest files as pictures, then your folders. One click picks a file, a double click opens it.'),
               ('Details on the right', 'Preview, download, share and star the file you picked.'), ('Locked in your browser', 'The server can not read the file or its name.')],
         hot=[(8, 45), (45, 24), (86, 26), (86, 76)], everyday=('Files all over the place', 'Folders on your own server, locked in your browser')),
    dict(id='tools', name='Tools', ac='a-tools', icon='tools', url='yourdomain.com/web/tools',
         h1='%d tools, *right in your browser*.' % NT,
         lead='Resize and convert images, merge and sign PDFs, work out loans and savings, make invoices, scan QR codes and more. Search, star your favourites and get on with your day.',
         pic=('shot-tools.webp', 1440, 709, 'Tools page with search, a place to drop a file and your own tools'),
         chips=[('tools', '%d tools' % NT, 'Images, Photos, PDF, Calculators, Documents, Utilities'), ('star', 'Favourites', 'Star and arrange your own')],
         facts=[(str(NT), 'tools'), ('6', 'sections: Images, Photos, PDF, Calculators, Documents, Utilities'), ('Browser', 'does the work'), ('Yours', 'star favourites, arrange sections')],
         problems=[('Sketchy free PDF websites', 'Merge, compress, sign and protect PDFs in your browser', 'tools'),
                   ('A calculator for every money question', 'EMI, SIP, FD and RD, percentages and dates in one place', 'chart'),
                   ('Typing your details into every invoice', 'Save your business details and logo once as a preset', 'star')],
         details=[('folder', 'Start with a file', 'Drop a photo, a PDF or a table on the page and see every tool that can use it. The one you pick opens with your file in it.'), ('tools', 'Heavy engines load on demand', 'OCR, background removal and PDF encryption load only when a tool needs them.'), ('star', 'Favourites and your own order', 'Star favourites, drag tools to reorder them or move them between sections, and hide the ones you never use.'),
                  ('table', 'Side menu or tabs', 'Show the sections as a side menu, or as tabs on top. Phones always get tabs.'), ('search', 'Search them all', 'Find a tool by name or by what it does.'),
                  ('chart', 'Calculators and documents', 'Loans, savings, deposits, percentages, dates, units and amounts in words; invoices as PDF, text compare, Markdown and spreadsheets.'),
                  ('star', 'Saved presets', 'Keep a signature, a watermark, a QR style, image sizes or your business details on your server, while logged in. They are in your backups too.')],
         tour=[('Search first', 'Type what you want to do and the right tool appears.'), ('Drop a file', 'See every tool that can use it. The one you pick opens with the file in it.'), ('Sections', 'Images, Photos, PDF, Calculators, Documents and Utilities, plus Favourites.')],
         hot=[(40, 32), (80, 28), (9, 48)], everyday=('Sketchy free PDF websites', '%d tools that run in your own browser' % NT)),
]
BY = {f['id']: f for f in FEATURES}
for _f in FEATURES: assert len(_f['tour']) == len(_f['hot']), _f['id']


def load_tools():
    d = json.load(open(os.path.join(ROOT, 'tools-src', 'src', 'tools.json'), encoding='utf-8'))   # the one list the Tools page is built from
    return d['categories'], [{**t, 'desc': t['desc'], 'kw': t['kw']} for t in d['tools']]


# ---------------------------------------------------------------- shared pieces
def tour_tab(f, on):
    return '<button class="tab %s" id="t-%s" role="tab" type="button" aria-selected="%s" aria-controls="p-%s">%s%s</button>' % (f['ac'], f['id'], 'true' if on else 'false', f['id'], I(f['icon']), e(f['name']))


def tour_panel(f, link=True):
    pts = ''.join('<div class="pt"><span class="n">%d</span><div><b>%s</b><span>%s</span></div></div>' % (i + 1, e(t), e(d)) for i, (t, d) in enumerate(f['tour']))
    dots = ''.join(hot(i + 1, x, y) for i, (x, y) in enumerate(f['hot']))
    s, w, h, alt = f['pic']
    btn = '<a class="btn ac" href="features/%s/">Explore %s%s</a>' % (f['id'], e(f['name']), I('arrow')) if link else ''
    return ('<div class="panel %s" id="p-%s" role="tabpanel" aria-labelledby="t-%s"><div class="shot">%s%s</div><div class="side">%s%s</div></div>'
            % (f['ac'], f['id'], f['id'], img(s, w, h, alt), dots, pts, btn))


def problem_cards(items, cols=''):
    out = ''
    for ac, before, after, icon, tag in items:
        out += ('<div class="card hv %s"><div class="ico">%s</div><div class="before">%s</div><div class="after">%s</div>%s</div>'
                % (ac, I(icon), e(before), e(after), '<span class="more">%s</span>' % e(tag) if tag else ''))
    return '<div class="cards %s">%s</div>' % (cols, out)


def tour_video():
    """The two-minute tour: a poster first, and nothing is downloaded until someone presses play (preload none)."""
    return ('<figure class="lp-video"><video controls preload="none" playsinline poster="video/tour-poster.webp" width="1920" height="1080" '
            'aria-label="Homebase Hub in two minutes: a captioned tour of every page and the Settings">'
            '<source src="video/tour.webm" type="video/webm"><source src="video/tour.mp4" type="video/mp4">Your browser cannot play this video. <a href="video/tour.mp4">Download it</a> instead.</video>'
            '<figcaption>A tour of the real app with example data. The captions are in the picture.</figcaption>'
            '<details class="lp-vd"><summary>What the video shows</summary><p>Home with its clock and widgets; Links with tabs, search and import; Info notes and documents; Cards; Tasks with a list, a calendar and analytics; Files; the 47 Tools; eight parts of Settings; switching between light and dark; and the same site on a phone.</p></details></figure>')


def band():
    return ('<section class="s" id="start"><div class="band"><div><h2>Up and running in three steps.</h2><p>No database and no command line. A file manager is enough.</p>'
            '<div class="btns"><a class="btn dark lg" href="%s">%sDownload {{VER}}</a></div></div>'
            '<ol class="steps"><li class="step"><i>1</i>Download the zip</li><li class="step"><i>2</i>Upload and extract it on your hosting</li><li class="step"><i>3</i>Open your domain and choose a password</li></ol></div></section>' % (LATEST, I('download')))


def chat_html(first_note=True):
    cmds = [('/today', 'Due today (3)\n- Electricity bill\n- Netflix\n- Gym fee'), ('/week', 'Next 7 days (5)\n- Mon: Rent\n- Wed: Water bill\n- Fri: Netflix\n- Sat: Gym fee\n- Sun: Plants'),
            ('/next', 'Next up\n1. Electricity bill\n2. Netflix\n3. Gym fee'), ('/add Netflix 649 monthly 5 Nov', 'Added: Netflix, 649, monthly, 5 Nov'),
            ('/done Netflix', 'Marked done: Netflix'), ('/snooze Netflix 2h', 'Snoozed Netflix for 2 hours'), ('/backup', 'Here is your backup file.'), ('/status', 'Everything looks fine.')]
    buttons = ''.join('<button class="cmd" type="button" data-cmd="%s" data-reply="%s">%s</button>' % (e(c), e(r), e(c.split(' ')[0])) for c, r in cmds)
    chat = ('<div class="chat" id="chat" role="log" aria-live="polite" aria-label="Example Telegram chat" tabindex="0"><small>Example chat, with made-up replies</small>'
            '<div class="msg bot"><b>Due now</b>\nElectricity bill<div class="btns2"><span>Done</span><span>Skip</span><span>Snooze</span></div></div></div>')
    return chat, buttons


# ---------------------------------------------------------------- the Home page: the hero stage and the scroll tour
# Pictures: (page id, file, light copy or None, accent class, name, heading, text). They are real screenshots of the app.
LP = [('home', 'home-2', None, 'a-home', 'Home', 'Your start page', 'A clock, a photo or animated background, and small widgets: the tasks due today, a countdown, the weather and the time in other cities.'),
      ('links', 'links', 'links-light', 'a-links', 'Links', 'Every bookmark, in tabs', 'Group links into tabs. Make a tab private, or lock it so the server cannot read it. Bring your bookmarks in from any browser.'),
      ('info', 'info', 'info-light', 'a-info', 'Info', 'Notes in boxes', 'Keep Wi-Fi details, snippets and the things you look up again. Each tab can be private or locked.'),
      ('cards', 'cards', 'cards-light', 'a-cards', 'Cards', 'Your cards, kept private', 'A tidy place for card details with the same lock as the rest of the site.'),
      ('tasks', 'tasks', 'tasks-light', 'a-tasks', 'Tasks', 'Tasks that repeat and remind', 'Lists, a calendar, repeats, and a calendar link for Google, Apple or Outlook. Telegram can send the day\'s list.'),
      ('files', 'files', None, 'a-files', 'Files', 'Files locked in your browser', 'Upload, preview and share. Names and contents are locked here, so the server cannot read them.'),
      ('tools', 'tools', 'tools-light', 'a-tools', 'Tools', '%d small tools' % NT, 'Merge a PDF, resize a picture, make a QR code or work out a loan. They run in your browser.')]
LP_PHONE = [('home', 'Home', 'm-home', 'a-home'), ('links', 'Links', 'm-links', 'a-links'), ('info', 'Info', 'm-info', 'a-info'), ('cards', 'Cards', 'm-cards', 'a-cards'), ('tasks', 'Tasks', 'm-tasks', 'a-tasks'), ('files', 'Files', 'm-files', 'a-files'), ('tools', 'Tools', 'm-tools', 'a-tools'), ('set', 'Settings', 'm-settings', 'a-gold')]


def lp_img(f, light, alt, w=1440, h=900, cls='', first=False):
    return '<img %ssrc="img/%s.webp"%s alt="%s" width="%d" height="%d" %s>' % (
        'class="%s" ' % cls if cls else '', f, ' data-light="img/%s.webp"' % light if light else '', e(alt), w, h, 'fetchpriority="high" decoding="async"' if first else 'loading="lazy" decoding="async"')


def lp_stage():
    """The hero's picture: a browser that walks through the seven pages (and a phone that does the same), switched by Desktop and Phone."""
    tabs = ''.join('<button class="lp-tab %s" type="button" role="tab" aria-selected="%s">%s</button>' % (ac, 'true' if i == 0 else 'false', n) for i, (_, _, _, ac, n, _, _) in enumerate(LP))
    shots = ''.join(lp_img(f, l, 'The %s page of Homebase Hub on a computer' % n, 1440, 900, 'on' if i == 0 else '', i == 0) for i, (_, f, l, _, n, _, _) in enumerate(LP))
    ptabs = ''.join('<button class="lp-tab lp-ptab %s" type="button" role="tab" aria-selected="%s">%s</button>' % (ac, 'true' if i == 0 else 'false', n) for i, (_, n, _, ac) in enumerate(LP_PHONE))
    pshots = ''.join(lp_img(f, None, 'The %s page of Homebase Hub on a phone' % n, 390, 844, 'on' if i == 0 else '') for i, (_, n, f, _) in enumerate(LP_PHONE))
    return ('<div class="lp-stage" data-view="d"><div class="lp-vsw" role="group" aria-label="Show the site on"><button type="button" aria-pressed="true" data-v="d">Desktop</button><button type="button" aria-pressed="false" data-v="p">Phone</button><button type="button" aria-pressed="false" data-v="v">Video</button></div>'
            '<div class="lp-frame"><div class="lp-tabs" role="tablist" aria-label="Pages of Homebase Hub">%s</div><div class="lp-shots">%s</div></div>'
            '<div class="lp-phone">%s</div>'
            '<div class="lp-vbox"><video controls preload="none" playsinline poster="video/tour-poster.webp" width="1920" height="1080" aria-label="Homebase Hub in two minutes: a captioned tour of every page and the Settings"><source src="video/tour.webm" type="video/webm"><source src="video/tour.mp4" type="video/mp4">Your browser cannot play this video. <a href="video/tour.mp4">Download it</a> instead.</video></div>'
            '<div class="lp-pbig"><div class="lp-ptabs" role="tablist" aria-label="Pages on a phone">%s</div><div class="lp-dev">%s</div></div></div>'
            % (tabs, shots, lp_img('m-home', None, 'Homebase Hub on a phone', 390, 844), ptabs, pshots))


def lp_tour():
    """The tour: the picture stays while the text beside it changes (script on, wide screens); otherwise every page has its own picture and text."""
    pics = ''.join(lp_img(f, l, 'The %s page' % n, 1440, 900, 'on' if i == 0 else '') for i, (_, f, l, _, n, _, _) in enumerate(LP))
    steps = ''.join('<div class="lp-step %s%s" id="p-%s"><span class="lp-tag">%s</span><h3>%s</h3><p>%s</p><div class="lp-pic">%s</div><a class="btn ac" href="features/%s/">Explore %s%s</a></div>' % (
        ac, ' on' if i == 0 else '', k, n, e(h), e(t), lp_img(f, l, 'The %s page' % n, 1440, 900), k, n, I('arrow')) for i, (k, f, l, ac, n, h, t) in enumerate(LP))
    return '<div class="lp-story" id="screenshots"><div class="lp-pin"><div class="lp-stick"><div class="lp-win"><div class="lp-bar" aria-hidden="true"><i></i><i></i><i></i></div><div class="lp-shots">%s</div></div></div><div class="lp-steps">%s</div></div></div>' % (pics, steps)


def lp_marquee():
    cats, tools = load_tools()
    names = ''.join('<span>%s</span>' % e(t['name']) for t in tools[:14])
    return '<div class="lp-marq" aria-label="Some of the built-in tools"><div>%s%s</div></div>' % (names, names.replace('<span>', '<span aria-hidden="true">'))


# ---------------------------------------------------------------- the pages
def home():
    stats = ''.join('<div class="stat %s"><b data-n="%s">%s</b><span>%s</span></div>' % (ac, n, n, e(t)) for ac, n, t in [
        ('a-home', '7', 'pages, one site'), ('a-tools', str(NT), 'tools that run in your browser'), ('a-links', '1', 'login for everything'), ('a-cards', '0', 'databases to set up')])
    # the four things that get simpler: (accent, tag, heading, before, after, picture, light copy or None, alt, wide)
    changes = ''.join('<article class="card lp-bx %s%s"><span class="lp-tag">%s</span><h3>%s</h3><div class="lp-ba">%s<div class="y"><em>After</em>%s</div></div><div class="lp-pic">%s</div></article>' % (
        ac, ' wide' if wide else '', e(tag), e(h), '<div class="x"><em>Before</em>%s</div>' % e(bf) if bf else '', e(af), lp_img(f, l, alt, 1440, 900)) for ac, tag, h, bf, af, f, l, alt, wide in [
        ('a-files', 'Files', 'Files the server cannot read', 'Files sit in a cloud that can read their names.', 'Names and contents are locked in your browser. Share links can have a password and a download limit.', 'files', None, 'The Files page with a locked file selected', True),
        ('a-tasks', 'Tasks', 'Reminders that find you', '', 'Repeating tasks, a calendar link for Google, Apple or Outlook, and a daily list on Telegram if you want it.', 'tasks-calendar-link', None, 'Tasks settings with the calendar link', False),
        ('a-links', 'Links and Info', 'One tabbed home for links and notes', '', 'Tabs of links and boxes of notes. Make a tab private, or lock it.', 'links', 'links-light', 'The Links page with tabs', False),
        ('a-tools', 'Updates', 'Updating without crossing your fingers', 'Copy files over a live site and hope.', 'The update is checked first, needs your password and takes a snapshot. Go Back undoes it.', 's-updates', None, 'Settings, Updates page with the versions on one timeline', True)])
    promises = ''.join('<div class="card %s"><h3>%s</h3><p>%s</p></div>' % (ac, e(t), p) for ac, t, p in [
        ('a-home', 'Your data stays yours', 'It lives in <code>site-data/</code> on your server. Updates never touch it.'),
        ('a-links', 'No quiet calls out', 'The site asks no other server for anything unless you turn a feature on.'),
        ('a-info', 'Keys stay in the browser', 'The server never sees a passphrase or a key for locked data.'),
        ('a-tools', 'Safe updates', 'A zip is checked before anything changes, and a snapshot comes first.')])
    feats = ''.join('<div class="card %s"><h3>%s</h3><p>%s</p></div>' % (ac, e(t), e(p)) for ac, t, p in [
        ('a-home', 'Start page', 'A Home page with a clock, your photo or a design, and cards for the things you check every day.'),
        ('a-links', 'Links', 'Bookmarks in tabs. Import them from any browser, look at the preview first, and undo it if you do not like it.'),
        ('a-info', 'Info', 'Notes in boxes: Wi-Fi details, snippets, lists. Each tab can be private or locked.'),
        ('a-cards', 'Cards', 'Things you keep safe, such as loyalty or membership cards, locked with your passphrase.'),
        ('a-tasks', 'Tasks', 'To-dos that can repeat. Get a calendar link for Google, Apple or Outlook, and a daily list on Telegram.'),
        ('a-files', 'Files', 'Upload files and share one with a link. Names and contents are locked in your browser, so your server holds only scrambled data.'),
        ('a-tools', '%d tools' % NT, 'Merge or sign a PDF, resize an image, make a QR code and more. They run in your browser, so your files are not uploaded.'),
        ('a-gold', '141 looks', 'Pick colours and backgrounds in Settings. It works in light and dark, and on a phone.'),
        ('a-tg', 'Backup and Restore', 'Download an encrypted backup, or send one to a WebDAV folder or an S3 bucket. Restore it any time.')])
    ways = (('a-home', 'Any PHP host', 'Download the zip from Releases, extract it over your site folder, open the site and set a password.', '<a class="btn" href="%s">Open Releases</a>' % LATEST),
            ('a-links', 'Docker', 'The image is public and follows every release.', '<div class="lp-cmd"><code id="lp-c1">docker pull ghcr.io/jackpison/homebase-hub:latest</code><button type="button" data-copy="lp-c1">Copy</button></div>'),
            ('a-info', 'A fresh Ubuntu or Debian server', 'One install script sets up the web server for you. Its steps are in the repo\'s <code>deploy/vps</code> folder.', '<a class="btn" href="%s/tree/main/deploy">See Deploy Files</a>' % REPO))
    ways = ''.join('<div class="card %s"><h3>%s</h3><p>%s</p>%s</div>' % (ac, e(t), p, x) for ac, t, p, x in ways)
    sec = ''.join('<div class="card %s"><h3>%s</h3><p>%s</p></div>' % (ac, e(t), e(p)) for ac, t, p in [
        ('a-info', 'One login', 'Your password is stored as a hash, never as text. Add two-step login or a passkey if you want.'),
        ('a-links', 'Locked in your browser', 'One passphrase locks Cards, Files, private tabs and backups. The server never gets it.'),
        ('a-home', 'No quiet calls out', 'The site asks no other server for anything unless you turn a feature on.')])
    body = f"""<div class="lp-prog" aria-hidden="true"></div>
<section class="hero">{SHAPES}
<div class="in hgrid"><div class="hcopy"><span class="pill"><i class="dot"></i>Self-hosted. No database. One login.</span>
<h1 aria-label="Your links, notes, tasks and files on one site you own."><span class="lp-w">Your</span> <span class="lp-w i1">links,</span> <span class="lp-w i2">notes,</span> <span class="lp-w i3">tasks</span> <span class="lp-w i4">and</span> <span class="lp-w i5">files</span> <span class="lp-w i6">on</span> <span class="lp-w i7 grad">one site you own.</span></h1>
<p class="lead">Homebase Hub is one PHP site with seven pages and one Settings page. Run it on any PHP host, Docker or a small server. Your data stays in a folder you control.</p>
<div class="cta"><a class="btn pri lg" href="{LATEST}">{I('download')}Download {{{{VER}}}}</a><a class="btn lg" href="#pages">Take the tour{I('arrow')}</a></div>
<ul class="trust"><li>PHP 8.3 or newer</li><li>GPL-3.0</li><li>Docker ready</li></ul></div>
<div class="hart">{lp_stage()}</div></div></section>
<section class="stats n4" aria-label="Homebase Hub at a glance"><div class="in">{stats}</div></section>
{lp_marquee()}
<section class="s" id="pages"><div class="in"><span class="eyebrow">Seven pages</span><h2>Scroll through what you get.</h2>
<p class="intro">These are real screenshots of the app. Each page has its own colour and its own job, and they share one bar, one login and one Settings page.</p>
{lp_tour()}
<div class="btns"><a class="btn" href="features/">All the features{I('arrow')}</a></div></div></section>
<section class="s" id="why"><div class="in lp-why"><span class="eyebrow">Why it exists</span>
<p class="lp-scrub" id="lp-scrub">Bookmarks live in one browser, notes in another app, files in a cloud you do not run. Homebase Hub puts them in one place, on a server you choose, behind one login.</p>
<p class="intro">There is no database to set up and no account on someone else's server. Copy the folder, open the site and set a password. It does not call other servers on its own: a feature that needs to, such as Telegram reminders or the weather widget, stays off until you turn it on.</p></div></section>
<section class="s" id="changes"><div class="in"><span class="eyebrow">What changes</span><h2>Four things that get simpler.</h2><div class="lp-bento">{changes}</div></div></section>
<section class="s"><div class="in"><span class="eyebrow">What the project promises</span><h2>Rules the code has to keep.</h2><div class="cards c4">{promises}</div></div></section>
<section class="s"><div class="in"><div class="lp-offer"><div><h2>Free. No account. About five minutes.</h2><p>No launch price and no countdown. Pick the way that fits your server. If something goes wrong, open an issue on GitHub.</p></div>
<div class="btns"><a class="btn dark" href="#install">Choose an Install</a><a class="btn ghost" href="{REPO}/issues">Open an Issue</a></div></div></div></section>
<section class="s" id="features"><div class="in"><span class="eyebrow">Features</span><h2>What you get, in plain words.</h2><p class="intro">Everything is already inside the download. You do not add plugins or set up a database.</p>
<div class="cards">{feats}</div><div class="btns"><a class="btn pri" href="features/">See All Features</a></div></div></section>
<section class="s" id="install"><div class="in"><span class="eyebrow">Install</span><h2>Pick one way.</h2><p class="intro">New to this? The first way needs no command line: download a zip, upload it, open your site and set a password. It takes about five minutes.</p>
<div class="cards">{ways}</div><div class="btns"><a class="btn pri" href="install.html">Full Install Steps</a></div></div></section>
<section class="s" id="guide"><div class="in"><span class="eyebrow">Guide</span><h2>A step-by-step guide, with screenshots.</h2><p class="intro">It covers every page and every setting of the real app, from the first install to recovery when something goes wrong.</p>
<div class="btns"><a class="btn pri" href="guide.html">Read the Guide</a></div></div></section>
<section class="s" id="security"><div class="in"><span class="eyebrow">Security</span><h2>What protects your data, and what does not.</h2><p class="intro">In plain words. Nothing here needs you to be an expert.</p>
<div class="cards">{sec}</div><div class="btns"><a class="btn pri" href="security.html">Read the Security Details</a></div></div></section>
<section class="s lp-final"><div class="in"><h2>Own the one page you open every day.</h2><p class="intro">Version {{{{VER}}}} is the current release. The changelog lists every change since 1.0.0.</p>
<div class="btns"><a class="btn pri lg" href="{LATEST}">{I('download')}Download Homebase Hub</a><a class="btn lg" href="{REPO}">Read the Code{I('arrow')}</a></div></div></section>"""
    return dict(slug='index', title='Homebase Hub: a self-hosted start page, bookmarks, notes and tasks', cls='',
                desc='Homebase Hub is a self-hosted start page with bookmarks, notes, cards, tasks and %d browser tools. One login, private, on your own server. Free and open source.' % NT, body=body)


def features_hub():
    cards = ''.join('<a class="card hv %s" href="features/%s/"><div class="ico">%s</div><h3>%s</h3><p>%s</p><ul class="mini">%s</ul><span class="more">See %s%s</span></a>' % (
        f['ac'], f['id'], I(f['icon']), e(f['name']), e(f['lead']), ''.join('<li>%s</li>' % e(d[1]) for d in f['details'][:3]), e(f['name']), I('arrow')) for f in FEATURES)
    extra = ''.join('<a class="card hv %s" href="%s"><div class="ico">%s</div><h3>%s</h3><p>%s</p><span class="more">Open%s</span></a>' % (ac, href, I(ic), e(t), e(p), I('arrow')) for ac, href, ic, t, p in [
        ('a-links', 'screenshots/', 'image', 'Screenshots', 'Every page, and the settings of each.'), ('a-tools', 'tools/', 'search', 'Tool finder', 'Search all %d tools by name or by what they do.' % NT), ('a-tg', 'telegram/', 'send', 'Telegram', 'Digest, Due Now buttons, commands and backups.'),
        ('a-home', 'phone/', 'phone', 'On your phone', 'Install the site like an app, on iPhone, Android or a computer.'), ('a-info', 'security.html', 'shield', 'Security', 'What protects your data, and what does not.')])
    body = f'''<section class="hero">{SHAPES_Q}
<div class="in"><div class="crumb"><a href="index.html">Home</a> / <b>Features</b></div><h1>Seven pages. <span class="grad">One home.</span></h1><p class="lead">Each page does one job and has its own colour. They share the same bar, login, backup and Settings. Pick one to see what it does.</p></div></section>
<section class="in"><div class="cards c2">{cards}</div></section>
<section class="s"><div class="in"><span class="eyebrow">And around them</span><h2>Everything else.</h2><div class="cards c4">{extra}</div></div></section>{band()}'''
    return dict(slug='features', title='Features: Homebase Hub', cls='', desc='The seven pages of Homebase Hub: Home, Links, Info, Cards, Tasks, Files and Tools, and what each one does for your everyday life.', body=body)


def feature(f):
    i = [x['id'] for x in FEATURES].index(f['id'])
    prev, nxt = FEATURES[i - 1], FEATURES[(i + 1) % len(FEATURES)]
    s, w, h, alt = f['pic']
    chips = ''.join(chip(c, f['ac'], ic, t, sub) for c, (ic, t, sub) in zip(['c1', 'c3'], f['chips']))
    stats = ''.join('<div class="stat"><b>%s</b><span>%s</span></div>' % (e(b), e(t)) for b, t in f['facts'])
    problems = problem_cards([(f['ac'], b, a, ic, '') for b, a, ic in f['problems']])
    details = ''.join('<div class="card %s"><div class="ico">%s</div><h3>%s</h3><p>%s</p></div>' % (f['ac'], I(ic), e(t), e(p)) for ic, t, p in f['details'])
    body = f'''<section class="hero fh">{SHAPES_Q}
<div class="in hgrid"><div class="hcopy"><div class="crumb"><a href="features/">Features</a> / <b>{e(f['name'])}</b></div><h1>{grad(f['h1'])}</h1><p class="lead">{e(f['lead'])}</p>
<div class="cta"><a class="btn pri lg" href="{LATEST}">{I('download')}Get Homebase Hub</a><a class="btn lg" href="screenshots/#p-{f['id']}">See its screenshots{I('arrow')}</a></div></div>
<div class="hart">{frame(s, w, h, alt, f['url'], True)}{chips}</div></div></section>
<section class="stats n4"><div class="in">{stats}</div></section>
<section class="s"><div class="in"><span class="eyebrow">Everyday problems</span><h2>What {e(f['name'])} takes off your mind.</h2>{problems}</div></section>
<section class="s"><div class="in"><span class="eyebrow">Look closer</span><h2>The real page, point by point.</h2><div id="p-{f['id']}" class="panel {f['ac']}"><div class="shot">{img(s, w, h, alt)}{''.join(hot(n + 1, x, y) for n, (x, y) in enumerate(f['hot']))}</div>
<div class="side">{''.join('<div class="pt"><span class="n">%d</span><div><b>%s</b><span>%s</span></div></div>' % (n + 1, e(t), e(d)) for n, (t, d) in enumerate(f['tour']))}</div></div></div></section>
<section class="s"><div class="in"><span class="eyebrow">Details we are proud of</span><h2>Small things, done properly.</h2><div class="cards c2">{details}</div></div></section>
<section class="s"><div class="in"><div class="pager"><a href="features/{prev['id']}/"><span><small>Previous</small>{e(prev['name'])}</span>{I('arrow')}</a><a href="features/{nxt['id']}/"><span class="nx"><small>Next</small>{e(nxt['name'])}</span>{I('arrow')}</a></div></div></section>{band()}'''
    return dict(slug='features/' + f['id'], title='%s: Homebase Hub' % f['name'], cls=f['ac'], desc=f['lead'], body=body)


def telegram():
    chat, buttons = chat_html()
    feats = ''.join('<div class="card hv a-tg"><div class="ico">%s</div><h3>%s</h3><p>%s</p></div>' % (I(ic), e(t), e(p)) for ic, t, p in [
        ('bell', 'A daily digest', 'What is overdue, due today and coming up, at the hour you choose.'),
        ('tasks', 'Due Now, with buttons', 'Tasks with a time get a message when it arrives. Tap Done, Skip or Snooze (1 hour, 3 hours or tomorrow) right there.'),
        ('send', 'Commands in the chat', 'Send /today, /week, /next, /add, /done, /snooze, /backup or /status to your bot.'),
        ('download', 'Backups and login alerts', 'Backup files every few days, and a message whenever someone logs in.')])
    rows = ''.join('<tr><td><code>%s</code></td><td>%s</td></tr>' % (e(c), e(d)) for c, d in [
        ('/today', 'Overdue and due today, with Done buttons'), ('/week', 'The next 7 days'), ('/next', 'The next 10 tasks'), ('/add Netflix 649 monthly 5 Nov', 'A new task (price, repeat, date and time are optional)'),
        ('/done Netflix', 'Mark a task done'), ('/snooze Netflix 2h', 'Pause its reminders (30m, 2h, 1d or tomorrow)'), ('/backup', 'Send a backup file now'), ('/status', 'A quick check of the site')])
    body = f'''<section class="hero fh a-tg">{SHAPES_Q}
<div class="in hgrid"><div class="hcopy"><div class="crumb"><b>Telegram</b></div><h1>Reminders <span class="grad">where you already are.</span></h1>
<p class="lead">Connect your own Telegram bot and the site tells you what needs you. It only answers your own chat. Tap a command to see the kind of reply you get.</p><div class="cmds">{buttons}</div></div>
<div class="hart">{chat}</div></div></section>
<section class="s a-tg"><div class="in"><span class="eyebrow">What it does</span><h2>Four ways it helps.</h2><div class="cards c2">{feats}</div></div></section>
<section class="s a-tg"><div class="in"><span class="eyebrow">Commands</span><h2>Type it, and it is done.</h2><div class="page flush"><table><tr><th>Command</th><th>What it does</th></tr>{rows}</table></div></div></section>
<section class="s a-tg"><div class="in tg"><div><span class="eyebrow">Set up</span><h2>Three short steps.</h2><p class="intro">Settings, Telegram walks you through making a bot and connecting your chat. It takes a few minutes, and the Overview in Settings shows what is still to do.</p></div>
<div class="frame">{img('s-telegram.webp', 1440, 900, 'Settings, Telegram: three short steps to make a bot, connect your chat and keep it on schedule')}</div></div></section>{band()}'''
    return dict(slug='telegram', title='Telegram: Homebase Hub', cls='a-tg', desc='Homebase Hub can send a daily digest, Due Now reminders with Done, Skip and Snooze buttons, and backups to your own Telegram chat.', body=body)


def phone():
    os_steps = [('ios', 'iPhone or iPad', 'phone', ['Open your site in Safari.', 'Tap Share (the square with an arrow).', 'Choose Add to Home Screen, then Add.']),
                ('android', 'Android', 'phone', ['Open your site in Chrome.', 'Open the menu (the three dots).', 'Choose Install App, or Add to Home Screen.']),
                ('computer', 'Computer', 'server', ['Open your site in Chrome or Edge.', 'Click the install icon at the right end of the address bar, or open the menu and choose Install.', 'The site opens in its own window and can be pinned like any app.'])]
    tabs = ''.join('<button class="tab a-home" id="t-%s" role="tab" type="button" aria-selected="%s" aria-controls="p-%s">%s%s</button>' % (k, 'true' if n == 0 else 'false', k, I(ic), e(t)) for n, (k, t, ic, _) in enumerate(os_steps))
    panels = ''.join('<div class="a-home" id="p-%s" role="tabpanel" aria-labelledby="t-%s"><ol class="os step-list">%s</ol></div>' % (k, k, ''.join('<li class="step"><i>%d</i><span>%s</span></li>' % (j + 1, e(s)) for j, s in enumerate(ss))) for k, t, ic, ss in os_steps)
    perks = ''.join('<div class="card a-home"><div class="ico">%s</div><h3>%s</h3><p>%s</p></div>' % (I(ic), e(t), e(p)) for ic, t, p in [
        ('phone', 'Its own icon', 'The site sits on your home screen with the Homebase Hub icon, or your site name.'), ('home', 'No browser bars', 'It opens in its own window, like an app.'),
        ('link', 'Shortcuts', 'Press and hold the icon, where your phone allows it, to jump to Links, Info, Cards, Tasks or Tools.'), ('shield', 'Offline only if you want', 'Your data comes from your server. Switch on Offline Reading for one phone, and it keeps a read-only copy there.'),
        ('send', 'Share to Homebase Hub', 'In the installed app on Android, share a photo or a file from another app and save it to Files, or open it in Tools. Nothing is sent anywhere else.'),
        ('arrow', 'Swipe between pages', 'Swipe left or right to go to the next or previous page, in the order of your bar. On Home, pull down for the next photo.'),
        ('refresh', 'Always current', 'After an update the app shows the new version by itself. Only the icon on an iPhone changes after removing and adding it again.')])
    body = f'''<section class="hero fh a-home">{SHAPES_Q}
<div class="in hgrid"><div class="hcopy"><div class="crumb"><b>On your phone</b></div><h1>Your site, <span class="grad">on your home screen.</span></h1>
<p class="lead">Add Homebase Hub to a phone or computer and it opens like an app, with its own icon and no browser bars. Your data still comes from your server every time.</p>
<div class="tabs" role="tablist" aria-label="Your device">{tabs}</div>{panels}</div>
<div class="hart"><div class="phones"><img src="img/m-links.webp" alt="Links on a phone" width="390" height="844" loading="lazy"><img src="img/m-info.webp" alt="Info on a phone" width="390" height="844" loading="lazy"><img src="img/m-tasks.webp" alt="Tasks on a phone" width="390" height="844" loading="lazy"></div></div></div></section>
<section class="s a-home"><div class="in"><span class="eyebrow">What you get</span><h2>Like an app, still your site.</h2><div class="cards c4">{perks}</div>
<p class="intro mt">The same steps are in Settings, General, where an Install button also appears when your browser offers one. It works in a sub-folder too.</p></div></section>{band()}'''
    return dict(slug='phone', title='On your phone: Homebase Hub', cls='a-home', desc='Add Homebase Hub to the home screen of an iPhone, an Android phone or a computer and it opens like an app. Nothing is kept offline.', body=body)


def tools_page():
    cats, tools = load_tools()
    cat_ac = {'images': 'a-cards', 'photos': 'a-home', 'pdf': 'a-tasks', 'utilities': 'a-tools', 'calculators': 'a-gold', 'documents': 'a-links'}
    chips = '<button class="chipbtn" type="button" data-cat="all" aria-pressed="true">All %d</button>' % len(tools) + ''.join(
        '<button class="chipbtn" type="button" data-cat="%s" aria-pressed="false">%s %d</button>' % (c['id'], e(c['name']), sum(1 for t in tools if t['cat'] == c['id'])) for c in cats)
    names = {c['id']: c['name'] for c in cats}
    cards = ''.join('<article class="tool %s" data-cat="%s" data-text="%s"><span class="k">%s</span><b>%s</b><p>%s</p></article>' % (
        cat_ac[t['cat']], t['cat'], e((t['name'] + ' ' + t['desc'] + ' ' + ' '.join(t['kw'])).lower()), e(names[t['cat']]), e(t['name']), e(t['desc'])) for t in sorted(tools, key=lambda t: (t['cat'], t['name'])))
    body = f'''<section class="hero fh a-tools">{SHAPES_Q}
<div class="in"><div class="crumb"><a href="features/">Features</a> / <b>Tools</b></div><h1>Find the tool <span class="grad">for the job.</span></h1>
<p class="lead">All {len(tools)} tools in Homebase Hub run in your browser. Search by name or by what you want to do.</p></div></section>
<section class="in a-tools"><div class="finder"><label class="sr" for="tf-q">Search the tools</label><input class="search" id="tf-q" type="search" placeholder="Try pdf, emi, invoice, qr, resize" autocomplete="off">
<div class="cats" role="group" aria-label="Filter by section">{chips}</div><p class="count" id="tf-count" role="status" aria-live="polite">{len(tools)} tools</p>
<div class="tgrid">{cards}</div><p class="none" id="tf-none" hidden>No tool matches that. Try a shorter word.</p></div></section>{band()}'''
    return dict(slug='tools', title='Tool finder: Homebase Hub', cls='a-tools', desc='All %d browser tools in Homebase Hub: images, photos, PDF, calculators, documents and utilities. Search by name or by what you want to do.' % len(tools), body=body)


FAQ = [
    ('Do I need a database?', 'No. Everything is kept as files in site-data, which is closed to browsers.'),
    ('What kind of hosting do I need?', 'Any hosting with PHP 8.3 or newer and a file manager (or FTP). HTTPS is recommended. Settings tells you when your PHP is about to stop getting security fixes.'),
    ('Can I put it in a sub-folder?', 'Yes. Upload it to a folder such as /hub/ and it works the same, including installing it on a phone.'),
    ('Can I bring my bookmarks from my browser?', 'Yes. Export them from Chrome, Edge, Firefox, Brave, Opera or Safari, then press the gear on Links, choose Edit This Page and press Import Bookmarks on the bar at the bottom. You see a preview first, and a copy of Links is kept so you can undo.'),
    ('Does it work offline?', 'Only if you switch it on, one device at a time: Offline Reading (Settings, General) keeps a read-only copy of Home, Links, Info, Cards and Tasks on that device. Off, nothing is kept on the phone. Log Out deletes the copy.'),
    ('Can Tools keep my settings, like my signature?', 'Yes, while you are logged in. Sign PDF, both watermark tools, the QR Code Generator, the Image Resizer and the Invoice Generator have Save as Preset. Presets are kept on your server, are part of the site backup, and can be renamed or deleted in Tools Settings.'),
    ('Why does Tools ask for the microphone or the screen?', 'Only the Screen and Voice Recorder asks, and only when you press its button. Nothing is sent anywhere, and the other pages are not allowed to use them at all.'),
    ('My site is still on version 1.49 or older. Can it update?', 'Yes, with its own updater: install 1.59.1 first (Settings, Updates), then the newest version. From 1.60 the updater no longer installs or goes back to versions from before 1.50, which used another folder layout.'),
    ('What if an update goes wrong?', 'A copy of the current version is kept before every update, and the site checks itself afterwards. If it cannot answer, the saved version comes back by itself. Go Back in Settings, Updates does the same on request. Your data in site-data is never touched by an update.'),
    ('Is my data encrypted?', 'You choose. Encrypted tabs in Links and Info, and encrypted backup files, use one passphrase, and the keys are made in your browser. A lost passphrase and a lost recovery key mean lost data.'),
    ('What if I forget my password?', 'Delete site-data/core/auth.php in your file manager, open the site, click the key icon, and use the setup code from site-data/core/SETUP-CODE.php. Encrypted tabs are locked with your passphrase, so a reset does not touch them.'),
    ('Does Telegram have to be set up?', 'No, it is optional. When you set it up, the bot only answers your own chat.'),
    ('Can I move the site to another host?', 'Yes. Copy the whole site folder, data included, or export a backup and import it on the new site.'),
    ('Which browsers is it tested in?', 'The pages, Tools and this website are tested in Chromium (Chrome, Edge), Firefox and WebKit (Safari) engines, and checked for accessibility.'),
    ('How do I report a problem or ask something?', 'To report a problem, open an issue on GitHub. For anything else, message @Jackpison on Telegram.'),
    ('Is it really free?', 'Yes. Homebase Hub is free software under the GPL-3.0 licence: you may use it, study it, change it and share it.'),
]


def faq():
    items = ''.join('<details><summary>%s</summary><p>%s</p></details>' % (e(q), e(a)) for q, a in FAQ)
    body = f'''<div class="page"><h1>Questions and answers</h1><p class="lead">Short answers about hosting, updates, privacy and more. Search to narrow them down.</p>
<label class="sr" for="faq-q">Search the questions</label><input class="search" id="faq-q" type="search" placeholder="Try update, password, hosting" autocomplete="off"><p class="count mt1" id="faq-count" role="status" aria-live="polite">{len(FAQ)} answers</p>
<div class="faq">{items}</div><p class="none" id="faq-none" hidden>No answer matches that. Ask on <a href="https://t.me/Jackpison">Telegram</a>.</p></div>'''
    return dict(slug='faq', title='Questions and answers: Homebase Hub', cls='', desc='Answers about hosting, updates, privacy, bookmarks, Telegram and more for Homebase Hub.', body=body, wide=True)



# ---------------------------------------------------------------- the Screenshots page (1.60): every page, its highlights and its settings
# (picture, caption, has a light version). Pictures come from scripts/screenshots.py --webp; website_test checks every one exists.
GALLERY = [
    ('home', 'Home', 'a-home', 'home', [
        ('Highlights', [('home-1.webp', 'Logged in: the clock, the Glass Dock and Today open with Quick Add.', False),
                        ('home-2.webp', 'Glance and Expand: the widgets as cards along the bottom.', False),
                        ('home-3.webp', 'What a visitor sees: the clock on a photo, no widgets.', False)]),
        ('Settings', [('home-settings.webp', 'Home Settings: the clock, the greeting, Glass, the bar and more.', False),
                      ('home-widgets.webp', 'Widgets: choose and order them, Glass Dock or Glance and Expand.', False)])]),
    ('links', 'Links', 'a-links', 'link', [
        ('Highlights', [('links.webp', 'Tabs and categories, with how often each link was opened.', True),
                        ('links-menu.webp', 'The gear: Edit This Page, Links Settings and Site Settings.', False),
                        ('links-edit.webp', 'Editing: drag links and categories; the tools sit in one bar at the bottom.', False),
                        ('links-import.webp', 'Import Bookmarks from any browser, with a preview first.', False)]),
        ('Settings', [('links-settings.webp', 'Links Settings: privacy, icons, visit counts, text sizes and the edit bar.', True)])]),
    ('info', 'Info', 'a-info', 'note', [
        ('Highlights', [('info.webp', 'Notebook Cards: boxes of different widths in each tab.', True),
                        ('info-doc.webp', 'A tab laid out as a Document, with its outline.', False),
                        ('info-undo.webp', 'Delete a box and a message offers Undo for 7 seconds.', False)]),
        ('Settings', [('info-settings.webp', 'Info Settings: privacy, encryption, text sizes and the edit bar.', True)])]),
    ('cards', 'Cards', 'a-cards', 'card', [
        ('Highlights', [('cards.webp', 'Every card in one table, with yearly charges added up.', True),
                        ('cards-edit.webp', 'Editing Cards: Add Card, Holders, Banks, Export and Settings in the edit bar.', False)]),
        ('Settings', [('cards-settings.webp', 'Cards Settings: the page, text sizes, the edit bar and the column order.', True),
                      ('cards-holders.webp', 'Holders: rename, add, or delete a holder with no cards.', False),
                      ('cards-banks.webp', 'Banks: each bank, the link its name opens, and how many cards.', False)])]),
    ('tasks', 'Tasks', 'a-tasks', 'tasks', [
        ('Highlights', [('tasks.webp', 'Tasks grouped by when they are due, with this week across the top.', True),
                        ('tasks-calendar.webp', 'The calendar.', False),
                        ('tasks-analytics.webp', 'Analytics: the next 12 months at a glance.', False),
                        ('tasks-calendar-link.webp', 'Tasks Settings, Calendar Link: a secret link for Google, Apple or Outlook.', False)]),
        ('Settings', [('tasks-settings.webp', 'Tasks Settings: General, When the Page Opens, and Look.', True)])]),
    ('files', 'Files', 'a-files', 'folder', [
        ('Highlights', [('files.webp', 'Files: folders, a details panel, and "Locked in your browser" for the file you picked.', False),
                        ('files-share.webp', 'A share link for one file: the key is after the # in the address, so it never reaches your server.', False)]),
        ('Settings', [('files-settings.webp', 'Files Settings: Hide From Visitors, the storage limit, share links and how long the Trash keeps things.', False)])]),
    ('tools', 'Tools', 'a-tools', 'tools', [
        ('Highlights', [('tools.webp', 'Every tool in sections, with search, favourites and recent tools.', True),
                        ('tools-calculators.webp', 'Calculators: loans, savings, deposits, dates, units and amounts in words.', False),
                        ('tools-emi.webp', 'The EMI Calculator with its chart and repayment schedule.', False),
                        ('tools-sip.webp', 'The SIP and Lumpsum Calculator, with yearly step-up and a chart by year.', False),
                        ('tools-invoice.webp', 'The Invoice Generator: your details, items and a tax line in two halves.', False),
                        ('tools-invoice-pdf.webp', 'The invoice it makes: an A4 PDF with the total in words.', False),
                        ('tools-compare.webp', 'Text Compare: what changed, line by line.', False)]),
        ('Settings', [('tools-preset.webp', 'Save as Preset: your signature kept on your server under a name.', False),
                      ('tools-settings.webp', 'Tools Settings: the layout, your data and your presets.', False),
                      ('tools-tabs.webp', 'Tabs on Top instead of the side menu.', False)])]),
    ('settings', 'Settings', 'a-home', 'settings', [
        ('Highlights', [('s-general.webp', 'General: the site name, logo, time zone and what needs a look next.', True),
                        ('login.webp', 'The login window.', False)]),
        ('Settings', [('s-appearance.webp', 'Appearance, Look: the theme, font, accent colour, bar and tabs.', False),
                      ('s-presets.webp', 'Appearance, Presets: 141 ready-made looks, with a Vivid group.', False),
                      ('s-colors.webp', 'Appearance, Colors: every colour of the bar and pages.', False),
                      ('s-security.webp', 'Security: three parts, Login, Lock Private Data and Devices, with where your site stands on top.', False),
                      ('s-encryption.webp', 'Security, Lock Private Data: one passphrase that locks Cards, Files, Tools presets and private tabs in your browser.', False),
                      ('s-passkeys.webp', 'Security, Login: your password, one Second Step choice and passkeys in one place.', False),
                      ('s-telegram.webp', 'Telegram: your bot, what it sends and when, and what you can ask it.', False),
                      ('s-backup.webp', 'Backup and Restore: are you safe, where copies go, and a timeline to go back in time.', False),
                      ('s-updates.webp', 'Updates: your version, every older one with its notes, and Go Back.', False),
                      ('s-health.webp', 'Health: one answer first, then your site, its space and your server.', False)])]),
    ('phone', 'Phone', 'a-home', 'phone', [
        ('Highlights', [('m-links.webp', 'Links on a phone.', False), ('m-tasks.webp', 'Tasks on a phone.', False), ('m-info.webp', 'Info on a phone.', False),
                        ('m-tools.webp', 'Tools on a phone.', False), ('m-settings.webp', 'Settings on a phone.', False), ('m-login.webp', 'Logging in on a phone.', False)])]),
]


def gallery_pics():
    """Every picture the Screenshots page uses (with its light copy), for the website test."""
    out = []
    for _, _, _, _, groups in GALLERY:
        for _, pics in groups:
            for f, _, light in pics: out += [f] + ([f.replace('.webp', '-light.webp')] if light else [])
    return out


def screenshots():
    from PIL import Image
    tabs, panels = '', ''
    for i, (pid, name, ac, icon, groups) in enumerate(GALLERY):
        tabs += '<button class="tab %s" id="t-%s" role="tab" type="button" aria-selected="%s" aria-controls="p-%s">%s%s</button>' % (ac, pid, 'true' if i == 0 else 'false', pid, I(icon), e(name))
        body = ''
        for title, pics in groups:
            figs = ''
            for f, cap, light in pics:
                path = os.path.join(ROOT, 'website', 'img', f)
                w, h = Image.open(path).size if os.path.isfile(path) else (1440, 900)
                lt = ' data-light="img/%s"' % f.replace('.webp', '-light.webp') if light else ''
                figs += ('<figure class="gfig%s"><a class="zoom" href="img/%s"%s>%s</a><figcaption>%s%s</figcaption></figure>'
                         % (' tall' if h > w else '', f, lt, img(f, w, h, cap), e(cap), ' <span class="lt">Light too</span>' if light else ''))
            body += '<h3 class="gh">%s</h3><div class="gallery%s">%s</div>' % (e(title), ' phones-g' if pid == 'phone' else '', figs)
        panels += '<section class="gpanel %s" id="p-%s" role="tabpanel" aria-labelledby="t-%s"><h2 class="sr-h">%s</h2>%s</section>' % (ac, pid, pid, e(name), body)
    n = len(gallery_pics())
    body = ('<section class="hero sm">' + SHAPES_Q + '<div class="in"><div class="crumb"><b>Screenshots</b></div>'
            '<h1>Every page, <span class="grad">and its settings.</span></h1><p class="lead">The real site with example data: the highlights of each page, then the windows where you change it. Click a picture to see it full size.</p>'
            '<div class="gtheme" role="group" aria-label="Show the pictures in"><button type="button" class="chipbtn" data-theme-shots="dark" aria-pressed="true">Dark</button>'
            '<button type="button" class="chipbtn" data-theme-shots="light" aria-pressed="false">Light</button><small>Light switches the pictures marked Light too.</small></div></div></section>'
            '<section class="in lp-vsec"><h2 class="gh">Watch the Tour</h2>' + tour_video() + '</section>'
            '<section class="in shots-page"><div class="tabs" role="tablist" aria-label="Pages">%s</div>%s</section>'
            '<dialog id="lb" class="lb" aria-label="Picture"><button type="button" class="lbx" aria-label="Close">%s</button><img alt=""><p></p>'
            '<button type="button" class="lbp" aria-label="Previous picture">%s</button><button type="button" class="lbn" aria-label="Next picture">%s</button></dialog>%s'
            % (tabs, panels, I('x'), I('left'), I('arrow'), band()))
    return dict(slug='screenshots', title='Screenshots: Homebase Hub', cls='', desc='Screenshots of every page of Homebase Hub and its settings: Home, Links, Info, Cards, Tasks, Tools, Settings and the phone app (%d pictures).' % n, body=body)

def all_pages():
    return [home(), features_hub()] + [feature(f) for f in FEATURES] + [screenshots(), telegram(), phone(), tools_page(), faq()]
