#!/usr/bin/env python3
"""Build the PDF guide.
  python3 scripts/website/make-guide.py OUT.pdf            dark pages (matches the app)
  python3 scripts/website/make-guide.py OUT.pdf --print    light pages, for printing
Needs reportlab and pillow. Screenshots come from website/img, fonts from scripts/website/fonts (Manrope, SIL OFL)."""
import io, os, re, sys
from PIL import Image as PI
from site_pages import LOOKS
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Image, PageBreak, KeepTogether,
                                Table, TableStyle, NextPageTemplate, Flowable, CondPageBreak)
from reportlab.platypus.tableofcontents import TableOfContents

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMG = os.path.join(ROOT, 'website', 'img'); FONTS = os.path.join(ROOT, 'scripts', 'website', 'fonts')
VER = re.search(r"define\('HUB',\s*'([^']+)'\)", open(os.path.join(ROOT, 'src/web/hub/core/lib/boot.php'), encoding='utf-8').read()).group(1)
PRINT = '--print' in sys.argv
OUT = [a for a in sys.argv[1:] if not a.startswith('--')]
OUT = OUT[0] if OUT else os.path.join(ROOT, 'build', 'Homebase-Hub-Guide' + ('-Print' if PRINT else '') + '.pdf')
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
for n in ('Regular', 'Bold', 'ExtraBold'): pdfmetrics.registerFont(TTFont('M-' + n, os.path.join(FONTS, 'Manrope-%s.ttf' % n)))
pdfmetrics.registerFontFamily('M', normal='M-Regular', bold='M-Bold', italic='M-Regular', boldItalic='M-Bold')

H = colors.HexColor
if PRINT: BG, SURF, LINE, TEXT, MUTE, GOLD, GOLDT, INK = H('#ffffff'), H('#f6f1e7'), H('#e4dccd'), H('#1d1913'), H('#655c50'), H('#ffc21a'), H('#a86f00'), H('#1a1204')
else:     BG, SURF, LINE, TEXT, MUTE, GOLD, GOLDT, INK = H('#0a0908'), H('#171512'), H('#2b2722'), H('#efe9df'), H('#a69d90'), H('#ffc21a'), H('#ffc21a'), H('#1a1204')
CBG, CTEXT, CMUTE = H('#000000'), H('#f3eee5'), H('#a69d90')   # the cover is always dark

def st(n, **k):
    d = dict(fontName='M-Regular', fontSize=10.3, leading=15.6, textColor=TEXT, spaceAfter=6); d.update(k); return ParagraphStyle(n, **d)
S = {'b': st('b'), 'mute': st('mute', textColor=MUTE), 'cap': st('cap', fontSize=8.6, leading=12, textColor=MUTE, spaceAfter=12),
     'h1': st('h1', fontName='M-ExtraBold', fontSize=27, leading=31, spaceAfter=8), 'num': st('num', fontName='M-ExtraBold', fontSize=13, leading=16, textColor=GOLDT, spaceAfter=2),
     'lead': st('lead', fontSize=12.2, leading=18, textColor=MUTE, spaceAfter=14), 'h2': st('h2', fontName='M-Bold', fontSize=14.5, leading=19, textColor=GOLDT, spaceBefore=12, spaceAfter=6),
     'cell': st('cell', fontSize=9.4, leading=13.4, spaceAfter=0), 'cellb': st('cellb', fontName='M-Bold', fontSize=9.4, leading=13.4, spaceAfter=0),
     'th': st('th', fontName='M-Bold', fontSize=8.8, leading=12, textColor=MUTE, spaceAfter=0), 'stepn': st('stepn', fontName='M-ExtraBold', fontSize=12, leading=14, textColor=INK, alignment=1, spaceAfter=0),
     'tip': st('tip', fontSize=9.8, leading=14.6, spaceAfter=0)}
def P(t, s='b'): return Paragraph(t, S[s])
def C(t): return '<font name="M-Bold" color="%s">%s</font>' % (GOLDT.hexval().replace('0x', '#'), t)   # names of buttons and menus
W = A4[0] - 40 * mm

class ChapterMark(Flowable):
    """Invisible: tells the contents page where a chapter starts."""
    def __init__(self, title, level=0): super().__init__(); self.title = title; self.level = level
    def wrap(self, *a): return (0, 0)
    def draw(self): pass

def shot(name, cap, w=None):
    p = os.path.join(IMG, name + '.webp'); im = PI.open(p).convert('RGB'); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=86); buf.seek(0)
    w = (w or 170) * mm; w = min(w, W); h = w * im.size[1] / im.size[0]
    if h > 150 * mm: h = 150 * mm; w = h * im.size[0] / im.size[1]
    t = Table([[Image(buf, width=w, height=h)]], colWidths=[w + 2]); t.hAlign = 'LEFT'
    t.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), .8, LINE), ('LEFTPADDING', (0, 0), (-1, -1), 1), ('RIGHTPADDING', (0, 0), (-1, -1), 1), ('TOPPADDING', (0, 0), (-1, -1), 1), ('BOTTOMPADDING', (0, 0), (-1, -1), 1), ('ROUNDEDCORNERS', [5, 5, 5, 5])]))
    return KeepTogether([t, Spacer(1, 4), P(cap, 'cap')])
def phones(names, cap):
    cells = []
    for n in names:
        im = PI.open(os.path.join(IMG, n + '.webp')).convert('RGB'); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=86); buf.seek(0)
        w = 50 * mm; cells.append(Image(buf, width=w, height=w * im.size[1] / im.size[0]))
    t = Table([cells], colWidths=[56 * mm] * len(cells)); t.hAlign = 'LEFT'
    t.setStyle(TableStyle([('LEFTPADDING', (0, 0), (-1, -1), 0), ('VALIGN', (0, 0), (-1, -1), 'TOP')]))
    return KeepTogether([t, Spacer(1, 4), P(cap, 'cap')])
def steps(items):
    rows = [[P(str(i), 'stepn'), P(t, 'tip')] for i, t in enumerate(items, 1)]
    t = Table(rows, colWidths=[9 * mm, W - 9 * mm], hAlign='LEFT')
    sty = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (1, 0), (1, -1), 10), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]
    for i in range(len(rows)): sty += [('BACKGROUND', (0, i), (0, i), GOLD)]
    sty += [('ROUNDEDCORNERS', [3, 3, 3, 3])]
    t.setStyle(TableStyle(sty))
    # each number sits in its own gold square: draw rows as separate tables so the squares do not join up
    out = []
    for r in rows:
        x = Table([r], colWidths=[8 * mm, W - 8 * mm], hAlign='LEFT')
        x.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('BACKGROUND', (0, 0), (0, 0), GOLD), ('LEFTPADDING', (0, 0), (0, 0), 0), ('RIGHTPADDING', (0, 0), (0, 0), 0),
                               ('TOPPADDING', (0, 0), (0, 0), 3), ('BOTTOMPADDING', (0, 0), (0, 0), 3), ('LEFTPADDING', (1, 0), (1, 0), 10), ('TOPPADDING', (1, 0), (1, 0), 3),
                               ('ROUNDEDCORNERS', [3, 3, 3, 3])]))
        out += [x, Spacer(1, 5)]
    return KeepTogether(out + [Spacer(1, 4)])
def table(head, rows, widths=None):
    data = [[P(h, 'th') for h in head]] + [[P(c, 'cellb' if j == 0 else 'cell') for j, c in enumerate(r)] for r in rows]
    widths = widths or [W * .3, W * .7]
    t = Table(data, colWidths=widths, hAlign='LEFT', repeatRows=1)
    t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), .6, LINE), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                           ('LEFTPADDING', (0, 0), (-1, -1), 4), ('BACKGROUND', (0, 0), (-1, 0), SURF)]))
    return KeepTogether([t, Spacer(1, 10)])
def box(kind, text):
    t = Table([[P('<font name="M-Bold" color="%s">%s</font> %s' % (GOLDT.hexval().replace('0x', '#'), kind, text), 'tip')]], colWidths=[W], hAlign='LEFT')
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), SURF), ('LINEBEFORE', (0, 0), (0, -1), 3, GOLD), ('LEFTPADDING', (0, 0), (-1, -1), 12), ('RIGHTPADDING', (0, 0), (-1, -1), 12),
                           ('TOPPADDING', (0, 0), (-1, -1), 8), ('BOTTOMPADDING', (0, 0), (-1, -1), 9)]))
    return KeepTogether([t, Spacer(1, 10)])
def Tip(t): return box('Tip.', t)
def Note(t): return box('Note.', t)
def chapter(n, title, lead, *flow):
    return [PageBreak(), ChapterMark('%s  %s' % (n, title)), P('Chapter %s' % n if n.isdigit() else n, 'num'), P(title, 'h1'), P(lead, 'lead')] + list(flow)
def sub(title): return [CondPageBreak(40 * mm), ChapterMark(title, 1), P(title, 'h2')]

# ------------------------------------------------------------------ content
story = [NextPageTemplate('page'), PageBreak()]
toc = TableOfContents(); toc.dotsMinLevel = 0
toc.levelStyles = [ParagraphStyle('t0', fontName='M-Bold', fontSize=11.5, leading=17, textColor=TEXT, leftIndent=0, spaceBefore=6),
                   ParagraphStyle('t1', fontName='M-Regular', fontSize=9.6, leading=13.5, textColor=MUTE, leftIndent=14)]
story += [P('Contents', 'h1'), Spacer(1, 6), toc]

story += chapter('1', 'Welcome', 'Homebase Hub puts the small things you open every day in one private place on your own hosting.',
 P('There are seven pages and one Settings page, all behind one login. They share the same bar, the same look and the same backup. There is no database: your data lives in one folder, <font name="M-Bold">site-data</font>, that browsers cannot open.'),
 table(['Page', 'What it is for'], [['Home', 'Your start page, with background photos that change.'], ['Links', 'Bookmarks in tabs and categories.'], ['Info', 'Notes in tabs, arranged as boxes or written as a document.'],
   ['Cards', 'Your cards in one table you can search.'], ['Tasks', 'Bills, renewals and chores with due dates.'], ['Tools', 'Image, PDF and text tools that run in your browser.'], ['Settings', 'Everything about the site: look, security, Telegram, backups, updates, health.']]),
 *sub('The bar'),
 P('On the left are the logo and the site name, then the pages. In the middle is search. On the right are %s (dark or light), %s (green, red while a backup is due) and %s (the gear: Edit This Page, the page\'s own Settings and Site Settings).' % (C('Theme'), C('Backup'), C('Settings'))),
 P('The bar comes in three styles (%s): the %s, which slides away while you scroll down and comes back as soon as you scroll up; the %s, a slim rail on the left; and the %s, one floating pill at the bottom. On a phone the Sidebar opens from a floating button and the Bottom Dock keeps everything in one row.' % (C('Settings › Appearance › Bar'), C('Top Bar'), C('Sidebar'), C('Bottom Dock'))),
 shot('links-crop', 'The bar is the same on every page. Here it sits above Links.'),
 *sub('Search'),
 P('Search covers Links, Info, Tasks and Tools; Cards has its own search box. The sliders button in the search box chooses where to look: everything, one page, or one tab. Names, web addresses and note text are always searched.'),
 P('Press %s to see the keyboard shortcuts. %s then a letter goes to a page (%s Home, %s Links, %s Info, %s Cards, %s Tasks, %s Files, %s Tools, %s Settings), and %s starts editing the page. They never fire while you type in a field.' % (C('?'), C('G'), C('H'), C('L'), C('I'), C('C'), C('T'), C('F'), C('O'), C('S'), C('E'))),
 table(['To do this', 'Press or type'], [['Open search from anywhere', '<font name="M-Bold">/</font> or <font name="M-Bold">Ctrl+K</font>'], ['Search only Links', '<font name="M-Bold">links:</font> followed by your words'], ['Search only Info', '<font name="M-Bold">info:</font> followed by your words']]),
 *sub('Logging in'),
 P('Press the key icon, or anything that needs you to be logged in. The login window shows your logo and %s your site\'s name. The eye button shows the password while you type; a wrong password is explained right under the field. With two-step login on, the next step asks for the code from your app; %s skips that step on this browser for 30 days, and is never ticked for you.' % (C('Log In to'), C('Trust This Browser'))),
 shot('login', 'The login window.'))

story += chapter('2', 'Install', 'You need web hosting with PHP 8.3 or newer and a file manager or FTP. HTTPS is recommended.',
 steps(['Download <font name="M-Bold">site-update-X.Y.Z.zip</font> from the latest release on GitHub (github.com/Jackpison/Homebase-Hub/releases).',
        'In your hosting file manager, open your domain\'s folder (for example <font name="M-Bold">public_html</font>). Upload the zip and extract it there.',
        'Open your domain in a browser. The welcome window opens: choose a password and a site name, and press %s.' % C('Create My Site')]),
 Note('Do this right after the upload. Until a password is set, whoever opens the site first can choose it.'),
 Note('Never delete <font name="M-Bold">site-data</font>. It holds all your data, and updates never touch it. Each domain has its own site-data folder, so domains never share data.'),
 *sub('What is in the site folder'),
 table(['Folder', 'What it holds'], [['index.php', 'The start page. The only file in the root of the site folder.'], ['web/', 'Everything the site is made of: the pages, the shared engine (web/hub/core) and the docs (web/hub/docs).'],
   ['web/hub/media/', 'Your own files: your logo, start page photos and uploads, saved link icons. Never replaced by an update.'], ['web/hub/docs/', 'README.txt, CHANGELOG.md and the readable source. Closed to browsers.'],
   ['site-data/', 'Your private data, made by the site. Closed to browsers.']]))

story += chapter('3', 'First steps', 'General in Settings shows what still needs you.',
 steps(['Open %s (the gear in the bar).' % C('Settings'), 'Choose %s. At a Glance and Needs You show where you stand.' % C('General'),
        'Work through it: a strong password, a second step, a passphrase, a first backup, and Telegram.', 'Come back any time: it shows what still needs a look. %s holds the notes of every version.' % C('Updates')]),
 Tip('You can do the steps in any order, and skip the ones you do not need. Each one also lives in its own section of Settings.'),
 *sub('Install on your phone'),
 P('Put your site on the home screen of a phone or computer. It then opens like an app, with its own icon and no browser bars. Your data comes from your server; to read it without a connection, switch on Offline Reading for that device (a read-only copy, deleted when you log out). The steps are also in %s.' % C('Settings, Features')),
 P('<font name="M-Bold">iPhone or iPad</font>'),
 steps(['Open your site in Safari.', 'Tap %s (the square with an arrow).' % C('Share'), 'Choose %s, then %s.' % (C('Add to Home Screen'), C('Add'))]),
 P('<font name="M-Bold">Android</font>'),
 steps(['Open your site in Chrome.', 'Open the menu (the three dots).', 'Choose %s (or %s).' % (C('Install App'), C('Add to Home Screen'))]),
 P('<font name="M-Bold">Computer</font>'),
 steps(['Open your site in Chrome or Edge.', 'Click the install icon at the right end of the address bar, or open the menu and choose %s.' % C('Install'), 'The site opens in its own window and can be pinned like any app.']),
 Tip('On a computer, Settings can also show an %s button when the browser offers it.' % C('Install')),
 *sub('On a phone'),
 P('Swipe left or right to go to the next or previous page, in the order of your bar. Swipes are off while you edit, in a window or in a text field. On Home, pull down from the top for the next photo. After an update the app shows the new version by itself; only the icon on an iPhone changes after removing the app and adding it again.'))

story += chapter('4', 'Home', 'Your start page: the first thing you see when you open your site.',
 shot('home-1', 'Home while you are logged in: the clock, the Glass Dock along the bottom, and Today open with Quick Add. The photo\'s credit is in the top corner, next to the buttons for the next photo and the menu.'),
 P('Background photos change on their own, and the photo\'s credit is shown in the corner. The refresh button swaps the photo at once, because the next one is fetched ahead. Each new photo also gets a phone-sized copy, so the page loads quickly on a phone. Your own photos and uploads are kept in <font name="M-Bold">web/hub/media/home</font>, which updates never replace.'),
 P('The start page can be shown with the bar or without it. Without the bar, the gear button in the corner opens editing, the other pages and Settings once you are logged in.'),
 *sub('Clock and widgets'),
 P('Everyone sees the clock. While you are logged in, Home also shows widgets in frosted glass: %s (with Quick Add, and a tick to mark a task done), %s, %s (one box from Info), %s, %s, %s, %s, %s and %s. Visitors never receive your widgets or their data.' % (C('Today'), C('Countdown'), C('Pinned Note'), C('Recent Tools'), C('Month Calendar'), C('Scratch Pad'), C('Quote of the Day'), C('World Clock'), C('Weather'))),
 steps(['Open editing: a row of buttons appears at the bottom. Choose %s (the four squares).' % C('Widgets'), 'Pick %s (chips under the clock and a dock) or %s (small cards along the bottom).' % (C('Glass Dock'), C('Glance and Expand')),
        'Turn widgets on or off and move them up or down; set the countdown, the pinned note, the World Clock places and your town for Weather. %s off hides them all.' % C('Show Widgets'), 'Press %s.' % C('Save Widgets')]),
 P('%s (the gear in that row) has the page title, %s and the glass look.' % (C('Home Settings'), C('Show the Bar on the Home Page'))),
 Tip('Weather is off at first. Once you turn it on and type your town, your server asks Open-Meteo for the forecast, at most every 30 minutes. Nothing else on Home contacts another site.'),
 shot('home-settings', 'Home Settings: the title, the bar, and the glass (Light, Dark or Solid, how see-through, and the blur).'),
 P('Up to version 1.50 Home had its own list of links. Version 1.51 copies them once into Links, in a category called %s.' % C('From Home')),
 shot('home-3', 'What a visitor sees: the clock on another photo from the rotation, and no widgets.'))

story += chapter('5', 'Links', 'Bookmarks in tabs, each with categories of links.',
 shot('links-crop', 'Links with six categories. Each link shows its saved icon.'),
 *sub('Edit your bookmarks'),
 steps(['Press the gear in the bar and choose %s.' % C('Edit This Page'), 'Add, rename, reorder or remove tabs, categories and links.', 'Press %s (the tick at the right end of the bar at the bottom) when you are finished.' % C('Done')]),
 P('While you edit, the bar at the bottom has %s, %s (saves each link\'s icon on your server), %s and %s. %s is in the Links Settings window. Each page\'s Settings has %s: Icons Only (the name shows when you point at an icon) or Icons and Text.' % (C('Colors'), C('Fetch Icons'), C('Import Bookmarks'), C('Links Settings'), C('Text Sizes'), C('Edit Bar'))),
 *sub('Import from your browser'),
 steps(['In your browser, open the bookmarks manager and choose %s. Chrome, Edge, Firefox, Brave, Opera and Safari all save an .html file.' % C('Export Bookmarks'),
        'In Links, press the gear, choose %s, then press %s on the bar at the bottom and pick that file.' % (C('Edit This Page'), C('Import Bookmarks')),
        'Check the preview: how many links, which folder becomes which category, and how many are already in Links.',
        'Choose %s (it can be private) or an existing tab, and press %s.' % (C('A New Tab'), C('Import'))]),
 shot('links-import', 'Import Bookmarks with the preview of a browser\'s export.'),
 P('Folders become categories; a folder inside a folder becomes "Folder / Subfolder". Links you already have are not added twice, and addresses that are not web links (such as javascript: or file:) are left out. The file is read in your browser and never uploaded; only the links are saved.'),
 Tip('Changed your mind? Settings, Backup & Restore, Go Back in Time has a copy of Links from just before the import. Choose %s afterwards to save the new links\' icons.' % C('Fetch Icons')),
 *sub('Visit counts'),
 P('Each link shows how often it was opened, as a small number at the end of its row. Clicks by anyone who opens your Links count, but only you see the numbers; the same browser counts again after 30 seconds. %s in Links Settings only hides the numbers. Links in encrypted tabs are never counted.' % C('Show Visit Counts')),
 shot('links-settings', 'Links Settings: privacy, icons from Google, visit counts, text sizes and the edit bar.'),
 *sub('Encrypted tabs'),
 P('A tab can be encrypted with your passphrase (set it in Settings, Security, Encryption). The same passphrase locks Info\'s encrypted tabs and your backup files. Search finds a locked tab by its name, but never shows what is inside.'),
 P('A <font name="M-Bold">gold padlock</font> on a tab means it is private: it is only shown when you are logged in. A <font name="M-Bold">green padlock with a tick</font> means it is encrypted.'),
 Note('A lost passphrase together with a lost recovery key means the encrypted tabs cannot be opened by anyone, including you.'),
 phones(['m-links'], 'Links on a phone.'))

story += chapter('6', 'Info', 'Notes in tabs. Each tab holds from 1 to 12 boxes.',
 shot('info-crop', 'A tab laid out as Notebook Cards: boxes of different widths.'),
 *sub('Two layouts'),
 table(['Layout', 'How it looks'], [['Notebook Cards', 'The default. Boxes are cards that you size and arrange.'], ['Document', 'The boxes make one page, with an outline at the side.']]),
 shot('info-doc-crop', 'A tab laid out as a Document, with its outline.'),
 *sub('Add and size boxes'),
 steps(['Press the gear and choose %s.' % C('Edit This Page'), 'At the end of the tab, click the dashed %s tile.' % C('+ Add Box'), 'Open the box\'s %s to set its width and height, move it earlier or later, or delete it.' % C('Box Settings')]),
 table(['Setting', 'Choices'], [['Width', 'Auto, One Third, Half, Two Thirds, Full'], ['Height', 'Auto, Short, Tall, Extra Tall']]),
 P('On a phone every box is full width. Tabs can be encrypted like Links tabs. %s saves the current tab or all tabs as PDF or text.' % C('Export')),
 P('Delete a box or a tab by mistake and a message offers %s for 7 seconds. It comes back where it was, with its text, also in an encrypted tab.' % C('Undo')),
 Tip('The PDF export uses a built-in font. For text in non-Latin scripts, export as text instead.'))

story += chapter('7', 'Cards', 'Your cards in one table, by holder, or drawn like a wallet, with the totals worked out.',
 shot('cards-crop', 'Cards with example data. The top line counts your cards, adds up their limits and yearly charges, and names the card that expires soon.'),
 table(['Column', 'What it shows'], [['Card', 'The card\'s name, with its bank and your remark under it. Both are linked to their pages where known.'], ['Holder', 'Whose card it is (in Table).'],
   ['Limit', 'The credit limit.'], ['Charges', 'The yearly fee, or Free. A fee is amber.'], ['Expiry', 'Month and year. Amber when it expires within 3 months, red once it has expired.'], ['Network', 'Network and variant, the base (LTF, FD or Paid), and Debit for a debit card.']]),
 P('%s (the default) shows every card together. %s gives each person a section with their totals; click a heading to fold it. %s draws each card in its bank\'s colour. Use the search box, the holder buttons, or %s (the funnel) for bank, network, type and the sort. Click a card to edit it.' % (C('Table'), C('By Holder'), C('Wallet'), C('Filters'))),
 P('Press the gear and choose Edit This Page: the bar at the bottom has %s, %s (add, rename or delete the people the cards belong to), %s (rename a bank or set the link it opens), %s and %s. %s (for Excel and PDF) is inside Cards Settings.' % (C('Add Card'), C('Holders'), C('Banks'), C('Export'), C('Cards Settings'), C('Column Order'))),
 shot('cards-holders', 'Holders: rename a holder in place, add one, or delete one that has no cards.'),
 Note('No card data is sent to a browser until you are logged in. Deleting cards always keeps an earlier version first, so a delete can be undone from Backup and Restore.'))

story += chapter('8', 'Tasks', 'Bills, renewals and chores: anything with a due date.',
 shot('tasks', 'Tasks grouped by when they are due, with this week across the top.'),
 *sub('Add a task'),
 steps(['Type into the quick box at the top, for example "Netflix 649 monthly 5 Nov 9pm", and press %s.' % C('Add'), 'Or press %s to open the full form, with the words you typed already in it.' % C('More Options'), 'Fill in what you need and save.']),
 table(['Field', 'What it is for'], [['Name', 'What the task is.'], ['Due', 'The date (and time) it is due.'], ['Repeat', 'Every few days, weeks, months or years, or never.'], ['Price and currency', 'What it costs, for the money views.'],
   ['Category', 'Your own groups, such as Home or Website.'], ['Payment', 'How you pay, such as Card or Bank transfer.']]),
 *sub('Lists and views'),
 table(['List or view', 'What it shows'], [['Tasks', 'Everything.'], ['Today, Overdue', 'What is due today, and what is late.'], ['This Week, This Month', 'What is coming up, with anything late.'], ['Paused', 'Tasks you stopped for now.'],
   ['Calendar', 'The month at a glance.'], ['Analytics', 'Spending by month and by category, coming payments and repeating costs.'], ['Completed', 'What you have done.']]),
 shot('tasks-analytics-crop', 'Analytics: the next 12 months at a glance.'),
 *sub('Tasks Settings'),
 P('The gear, then %s, has three parts: %s (the default currency, and how many days before a task counts as due soon), %s (the list it opens on, what it shows, the sort and the week strip) and %s (the first day of the week, how dates look, the edit bar, and amounts in the side panel).' % (C('Tasks Settings'), C('General'), C('When the Page Opens'), C('Look'))),
 shot('tasks-settings', 'Tasks Settings.'),
 *sub('Connect a Calendar'),
 P('In the Calendar view press %s. %s adds the events of a Google, Apple or Outlook calendar, of a school or a club, or the public holidays of a country; the window shows where to find the address. The events are only for reading, are checked every hour, and a tick beside the lists shows or hides each calendar.' % (C('Connect a Calendar'), C('Show Another Calendar Here'))),
 P('%s makes a secret link that Google Calendar, Apple Calendar or Outlook reads, so your tasks appear there. A new link ends the old one, and nothing is shared until you make a link.' % C('Show My Tasks Elsewhere')),
 shot('tasks-calendar-link', 'Connect a Calendar: your tasks in another calendar.', 130),
 Tip('Anyone who has the link can see your task names, so treat it like a password. Telegram can remind you when something is due (Settings, Notifications). Analytics also makes a Year in Review PDF.'))

story += chapter('9', 'Files', 'Your files in folders on your own server, locked in your browser before they are sent.',
 shot('files', 'Files: a folder, files, and the details panel for the one you picked.'),
 *sub('Upload and organise'),
 steps(['Press %s and choose %s, or drag files onto the page. The first time, you type your passphrase to unlock.' % (C('New'), C('Upload Files')), 'Press %s to make a folder. Open a folder with a double click.' % C('New Folder'), 'One click picks a file and opens its details on the right. A double click opens a preview (a picture, a PDF or text).']),
 table(['Action', 'What it does'], [['Download', 'Saves the file. A folder downloads as one zip.'], ['Rename, Move', 'Change a name, or put it in another folder.'], ['Star', 'Keeps it under Starred.'], ['Move to Trash', 'Kept for 30 days (you can change it), then removed. An Undo button appears at once.'], ['Recent', 'Your newest files.']]),
 *sub('Locked in your browser'),
 P('Every file has its own key, made in your browser, and the file is locked in pieces before it leaves your computer. The name is locked too. Your passphrase unlocks the keys, and the server never gets it, so the server only holds scrambled data. This is the same passphrase that locks Cards and private tabs (Settings, Security, Encryption).'),
 Note('A lost passphrase together with a lost recovery key means the files cannot be opened by anyone, including you. Make a recovery key in Settings, Security, Encryption.'),
 *sub('Share a file'),
 steps(['Pick the file and press %s.' % C('Share'), 'Choose when the link ends (Never, or a time) and press %s.' % C('Make a New Link'), 'Send the link. Anyone who has it can open that one file; nobody else can.']),
 shot('files-share', 'Share link: the key is after the # in the address, so it never reaches your server.'),
 P('You can remove a link at any time. Switching %s off in Files Settings ends every link at once.' % C('Share Links')),
 *sub('Files Settings'),
 table(['Setting', 'What it does'], [['Hide From Visitors', 'Always on: only you, logged in, can see your files.'], ['Storage Limit', 'In GB. 0 means no limit. The default is 5.'], ['Share Links', 'On or off for the whole page.'], ['Keep in Trash', 'How many days before removed files are deleted for good.']]),
 shot('files-settings', 'Files Settings.'),
 Tip('On Android, in the installed app, you can share a photo or a file from another app to Homebase Hub and save it straight into Files.'))

story += chapter('10', 'Tools', 'Small tools that run in your browser.',
 shot('tools-crop', 'Tools, grouped into sections.'),
 table(['Kind', 'Tools'], [['Images', 'Convert (with SVG to PNG and Base64), compress, resize, rotate, edit, watermark, colours, screenshot beautifier'],
   ['Photos', 'Crop, circle crop, background removal, blur and redact, collage, meme, ID photo, metadata'],
   ['PDF', 'Merge, split, compress, organise, annotate, sign, protect, watermark and page numbers, extract text, PDF to images, images to PDF'],
   ['Documents', 'Text tools, JSON formatter, invoice generator (PDF), text compare, Markdown editor, CSV, JSON and Excel converter'],
   ['Calculators', 'EMI, SIP and lumpsum, FD and RD, percentage and discount, age and dates, time zones, units, number to words'],
   ['Utilities', 'QR code and barcode generators, favicon, hashes, random picker, screen and voice recorder']]),
 P('%s (Get from a Website) shows a website\'s icon in 16, 32, 64, 128, 256 and 512 pixels. Press %s under a size and the file is saved right away. Google\'s icon service gives at most 256 pixels, so the 512 picture is enlarged from that.' % (C('Favicon'), C('PNG'))),
 P('Tools has its own sections: Tools, Recent, Favourites, one per category, Organise and Settings. In %s you move whole sections and tools up or down, star favourites, and hide the tools you do not use.' % C('Organise')),
 shot('tools-emi', 'The EMI Calculator: the monthly payment, a chart of principal and interest, and the repayment schedule by year or by month.'),
 shot('tools-invoice-pdf', 'An invoice made by the Invoice Generator: your details and logo, the items, CGST and SGST, the total, and the total in words.'),
 P('While you are logged in, Sign PDF, both watermark tools, the QR Code Generator, the Image Resizer and the Invoice Generator have %s: your signature, a watermark, a QR style, sizes or your business details are kept on your server under a name, and come back from the list next to it. %s lists them to rename or delete. They are part of the site backup.' % (C('Save as Preset'), C('Tools Settings > Presets'))),
 Tip('Heavy engines, such as OCR and background removal, only load when a tool needs them.'))

story += chapter('11', 'Settings', 'Everything about the site, in one page.',
 P('The menu on the left has four groups: %s (General, Appearance, Features), %s (Security, Backup and Restore), %s (Telegram, Logs) and %s (Updates, Health). The search box at the top of the menu jumps to any setting.' % (C('Your Site'), C('Keep Safe'), C('Messages'), C('Upkeep'))),
 Note('General and Appearance show changes as you make them and are kept with %s; a bar appears at the bottom while something is unsaved. Every other section saves each change at once.' % C('Save Settings')),
 *sub('General'),
 P('Site name, logo and time zone. One logo is used everywhere; until you choose one, Homebase Hub\'s gold house is used.'),
 shot('s-general', 'Settings, General.'),
 *sub('Appearance'),
 table(['Tab', 'What it holds'], [['Style', 'Dark, Light or Follow Device, the accent colour, ready-made looks (%d of them, with a search box and Surprise Me), your own colours, the font and the text sizes. Save your own looks, and export or import them.' % LOOKS], ['Bar and Tabs', 'Where the bar sits (Top Bar, Sidebar or Bottom Dock), whether the start page shows it, whether it hides while you scroll, and the tabs: rename, reorder or hide the pages in the bar.'], ['Controls', 'The shape of buttons, fields and icons, the spacing and the motion.'], ['Glass', 'One glass for the bar, the Home widgets and the menus: how see-through, how much it blurs, and where it is used.']]),
 shot('s-presets', 'Appearance, Style: every ready-made look.'),
 *sub('Security'),
 table(['Part', 'What it holds'], [['Login', 'Your website password, one Second Step choice (an authenticator app, a tap in Telegram, or both) with recovery codes, and passkeys: a fingerprint, face, PIN or security key.'], ['Lock Private Data', 'Set, change or remove the passphrase, and make a recovery key.'], ['Devices', 'Trusted browsers and logged-in devices. Log out one, or all others.']]),
 shot('s-security', 'Settings, Security: where your site stands, from the password to the passphrase.'),
 P('The %s passphrase (Lock Private Data) locks your data in your browser: Cards, Files, Tools presets, private tabs in Links and Info, and the backups you download. Tasks stay readable on purpose, so your site can remind you.' % C('Encryption')),
 shot('s-encryption', 'Security, Lock Private Data.', 130),
 P('%s lets you log in with a fingerprint, face, PIN or security key. Adding or removing one needs your website password, and your password stays as the other way in.' % C('Passkeys')),
 shot('s-passkeys', 'Security, Login.', 130),
 *sub('Notifications'),
 P('Your site can tell you things on your phone and computer, in Telegram, or both: a daily digest, Due Now when the time of a task comes, a backup reminder, login alerts and a security summary. Each is listed once, with a switch for your devices and one for Telegram, and one hour for the daily ones.'),
 steps(['Open %s on the device itself and press %s.' % (C('Settings, Notifications'), C('Turn On')), 'On an iPhone or iPad (iOS 16.4 or newer), first add the site to the home screen: in Safari press Share, then Add to Home Screen. Open it from that icon and turn it on there.', 'Set up the schedule: a cron job in your hosting panel. The page shows the exact command with a copy button.']),
 P('On a device, each one is encrypted before it leaves your server. %s stops them on that device, and a new password stops them on every other one.' % C('Log Out')),
 shot('s-notifications', 'Settings, Notifications.'),
 *sub('Telegram'),
 P('Telegram can send a daily digest, Due Now messages, a backup reminder, login alerts and backup files, and can answer you in a two-way bot. Under a Due Now message you can tap Done, Skip or Snooze (1 hour, 3 hours or tomorrow), and %s holds a task\'s reminders back for the time you choose.' % C('/snooze Netflix 2h')),
 steps(['Make a bot with @BotFather in Telegram and copy its token.', 'In %s, press %s in the Telegram row, paste the token, then connect your chat.' % (C('Settings, Notifications'), C('Set Up')), 'Send a test message.', 'Set up the schedule: a cron job in your hosting panel. The Schedule row shows the exact command with a copy button.']),
 P('Ask your bot any time: %s, %s, %s and %s show what is coming; %s, %s, %s and %s get things done. Type %s in the chat and Telegram lists them. With %s on (your site needs https), the answer comes within a second.' % tuple(C(x) for x in ('/today', '/week', '/next', '/status', '/add', '/done', '/snooze', '/backup', '/', 'Instant Replies'))),
 *sub('Backup and Restore'),
 table(['Part', 'What it holds'], [['At the top', 'Whether your site is backed up and how many days are left. Back Up Now downloads one file with everything; Choose Pages picks what goes in.'], ['Where Copies Go', 'Your device (with a reminder), your Telegram chat, and the cloud: a WebDAV folder (Nextcloud and the like) or an S3 bucket (Amazon S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO).'], ['Go Back in Time', 'Every page\'s earlier versions on one timeline, newest first, each with Restore. What is there now is kept as an earlier version first.'],
   ['Bring In and Take Out', 'One place for any file: a backup, or an export from another app. You see what is inside before anything changes. Beside it: Links, Cards or Tasks as CSV or JSON, and your bookmarks as a file for other browsers.'], ['Start Over', 'Erase everything except your password and two-step login. Needs ERASE and your password.']]),
 Note('A backup holds every page and its settings, and Telegram. It does not hold your password, two-step login, trusted browsers or passphrase. Keep backup files somewhere other than your server.'),
 shot('s-backup', 'Settings, Backup and Restore.'),
 P('%s can send every backup to an S3 bucket as well as to WebDAV. Only a locked copy is sent, so set a passphrase first. Press %s on the Cloud card. Once it is set up, %s shows a short list and %s opens the fields. %s lists the copies in your folder or bucket; pick one and the Restore steps ask for your passphrase in your browser, then let you choose what to bring back. Hold %s to drop the saved connection; the copies already in the cloud stay.' % (C('Cloud Backup'), C('Set Up'), C('Details'), C('Edit'), C('Restore From Cloud'), C('Disconnect'))),
 shot('s-cloud', 'Backup and Restore, Cloud Backup set to an S3 bucket.', 130),
 *sub('Health'),
 P('One page. The top says whether everything is fine or how many things there are to fix, and the menu shows the same. %s lists only what is wrong, each with the button that helps; %s gives you the words to send when only your host can fix it. Press a row to open its details.' % (C('To Fix'), C('Copy Message for Host'))),
 table(['Part', 'What it holds'], [['Your Site', 'Your version, backups (with Test a Restore), the schedule, speed and PHP errors.'], ['Space', 'What fills your site, and Clean Up: old page versions, unused Home photos, expired login files and the host error log, let go with a held button. Nothing you made is touched.'], ['Your Server', 'Whether your hosting can write to the folders it needs, the PHP version, limits and extensions, and files that do not belong. Check Again also tests whether it can reach other websites.']]),
 shot('s-health', 'Health.'),
 *sub('Features'),
 P('%s turns off what you do not use: Telegram, Tasks, Cards, Files and Tools. Off is real: the page says it is off, its server address refuses requests, and Telegram\'s bot, reminders and backups stop. Your data stays, and turning a feature back on restores everything. Install on Your Phone is here too.' % C('Turn Off What You Do Not Use')),
 shot('s-features', 'Settings, Features.'),
 phones(['m-settings', 'm-tasks', 'm-info'], 'On a phone, Settings opens with its menu, and every page fits the screen.'))

story += chapter('12', 'Updates', 'Update from GitHub with one click and your password, or by uploading a zip.',
 shot('s-updates', 'Settings, Updates: a new version on top, yours below it, then the older ones.'),
 *sub('Update from GitHub'),
 steps(['Open %s, then %s.' % (C('Settings'), C('Updates')), 'Press %s.' % C('Check Now'), 'If a newer version exists, press %s. The site downloads it and checks its size and SHA-256, then gives it the same checks as an uploaded zip.' % C('Update Now'),
        'Read what will change and what the new version says about itself.', 'Type your website password and apply it.']),
 Note('The daily check (%s) is off by default. While it is off, the site never contacts GitHub unless you press Check Now. When it is on, the check runs with the Telegram schedule, and nothing ever installs by itself.' % C('Check GitHub Once a Day')),
 *sub('Update by zip'),
 steps(['Download the new zip on your computer.', 'In %s, upload it under %s.' % (C('Updates'), C('Update the Site')), 'Read the changes and apply with your password.']),
 *sub('What happens when you apply'),
 P('The site saves the version it has now, replaces its files one by one, removes old files, and then looks at itself. If it cannot answer, the saved version comes back by itself. %s does the same on request.' % C('Go Back')),
 table(['Never touched by an update', ''], [['site-data/', 'Your data.'], ['web/hub/media/', 'Your logo, photos and saved icons.'], ['web/hub/core/config.php', 'Site limits.'], ['Tools settings', 'Your tools layout and favourites.']]),
 *sub('Files'),
 P('Settings, Health compares your server with this version\'s file list, under %s. It shows files that do not belong, files changed by hand, and missing files. You can delete the ones that do not belong after typing your password.' % C('Files on Your Server')))

story += chapter('A', 'Help and recovery', 'What to do when something goes wrong.',
 *sub('Forgot the password'),
 steps(['In your hosting file manager, delete <font name="M-Bold">site-data/core/auth.php</font>.', 'Open the site right away and choose a new password. Your data stays.']),
 Note('This turns two-step login off; turn it on again in Settings, Security. Encrypted tabs and backups are locked with your passphrase, not your password, so they are not affected.'),
 *sub('Lost the phone with the authenticator app'),
 P('Log in with a recovery code instead of the 6-digit code. With no codes left, follow Forgot the password.'),
 *sub('Link icons do not load'),
 P('Open Settings, Health and press Check Again. It shows whether your hosting can reach other websites and write to the icon folders. If it cannot reach other websites, Links shows icons from an icon service instead.'),
 *sub('Keeping your site safe'),
 P('The site itself needs no regular work. The one thing to watch is PHP, the language your hosting runs it with. Each PHP version gets security fixes for about four years, and then stops. Homebase Hub needs PHP 8.3 or newer.'),
 table(['What', 'What to do'], [['PHP version', 'Check it in Settings, Health, under Your Server. It says so there when your PHP is about to stop getting fixes. Change it in your hosting panel (in cPanel: MultiPHP Manager) to 8.4 or newer.'], ['New versions', 'Install them from Settings, Updates when you see them. Each release says what changed.'], ['Backups', 'Make one now and then in Settings, Backup and Restore, and keep it somewhere other than your server.']]),
 Note('An update that needs a newer PHP than your server has is refused with a clear message, and nothing changes. Change the PHP version, then try again.'),
 *sub('Moving the site'),
 P('Copy the whole site folder, data included. Or export a backup, install a new site, and import the backup there. Backups made before a passphrase change need the old passphrase.'),
 *sub('Contact'),
 table(['For', 'Where'], [['Bugs and feature requests', 'github.com/Jackpison/Homebase-Hub/issues'], ['Something major, or a question', 'Telegram @Jackpison (t.me/Jackpison) or X @Jackpison (x.com/Jackpison)'], ['Security problems, privately', 'github.com/Jackpison/Homebase-Hub/security'], ['Website and downloads', 'jackpison.github.io/Homebase-Hub']]))

# ------------------------------------------------------------------ pages
class Doc(BaseDocTemplate):
    def afterFlowable(self, f):
        if isinstance(f, ChapterMark): self.notify('TOCEntry', (f.level, f.title, self.page))
def cover(c, d):
    c.saveState(); c.setFillColor(CBG); c.rect(0, 0, A4[0], A4[1], stroke=0, fill=1)
    p = c.beginPath(); p.moveTo(40 * mm, 170 * mm); p.lineTo(110 * mm, 240 * mm); p.lineTo(A4[0], 240 * mm - (A4[0] - 110 * mm)); p.lineTo(A4[0], 0); p.lineTo(40 * mm + 0, 0); p.close()
    c.setFillColor(colors.Color(245 / 255, 158 / 255, 11 / 255, alpha=.14)); c.drawPath(p, stroke=0, fill=1)
    c.setFillAlpha(1); c.setStrokeAlpha(1)
    c.drawImage(os.path.join(ROOT, 'website', 'brand', 'logo-512.png'), 22 * mm, 200 * mm, 50 * mm, 50 * mm, mask='auto')
    c.setFillColor(CTEXT); c.setFont('M-ExtraBold', 44); c.drawString(22 * mm, 172 * mm, 'Homebase Hub')
    c.setFillColor(GOLD); c.setFont('M-Bold', 19); c.drawString(22 * mm, 158 * mm, 'The guide to every page and every setting')
    c.setFillColor(CMUTE); c.setFont('M-Regular', 12.5); c.drawString(22 * mm, 146 * mm, 'Version %s%s' % (VER, '   Print edition' if PRINT else ''))
    c.setFont('M-Regular', 9.5)
    y = 40 * mm
    for ln in ['A self-hosted start page with bookmarks, notes, cards, tasks and browser tools.', 'Screenshots show the real app with example data.',
               'Free software under the GNU General Public License, version 3, without any warranty.', 'github.com/Jackpison/Homebase-Hub']:
        c.drawString(22 * mm, y, ln); y -= 6 * mm
    c.setFillColor(GOLD); c.rect(0, 0, A4[0], 5 * mm, stroke=0, fill=1); c.restoreState()
def page(c, d):
    c.saveState(); c.setFillColor(BG); c.rect(0, 0, A4[0], A4[1], stroke=0, fill=1)
    c.setStrokeColor(LINE); c.setLineWidth(.6); c.line(20 * mm, A4[1] - 13 * mm, A4[0] - 20 * mm, A4[1] - 13 * mm)
    c.drawImage(os.path.join(ROOT, 'website', 'brand', 'logo-192.png'), 20 * mm, A4[1] - 11.4 * mm, 5 * mm, 5 * mm, mask='auto')
    c.setFont('M-Bold', 8.5); c.setFillColor(MUTE); c.drawString(27 * mm, A4[1] - 10 * mm, 'Homebase Hub Guide')
    c.drawRightString(A4[0] - 20 * mm, A4[1] - 10 * mm, 'Version %s' % VER)
    c.setFillColor(GOLDT); c.setFont('M-ExtraBold', 9.5); c.drawRightString(A4[0] - 20 * mm, 10 * mm, str(d.page))
    c.restoreState()
doc = Doc(OUT, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=20 * mm, bottomMargin=18 * mm, title='Homebase Hub Guide', author='Jackpison', subject='Homebase Hub %s' % VER)
fr = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')
doc.addPageTemplates([PageTemplate(id='cover', frames=[fr], onPage=cover), PageTemplate(id='page', frames=[fr], onPage=page)])
doc.multiBuild(story)
print('guide', os.path.basename(OUT), os.path.getsize(OUT) // 1024, 'KB')
