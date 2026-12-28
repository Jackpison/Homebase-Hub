#!/usr/bin/env python3
"""The languages (1.90.0): one file per language in src/web/hub/core/assets/lang/, the English text as the key.
  * the list in the shell (LANGS), the list in PHP (HUB_LANGS) and the files name the same languages
  * every file can be read the way the page reads it, has the same lines, and keeps the filled-in words, <b> and the right number of plural forms
  * every line is still a text of the site, and every text given to tr() with plain words has a line
    python3 tests/repo/languages_test.py"""
import glob, html, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tests', 'lib'))
from helpers import Checks
check = Checks()
os.chdir(ROOT)
def read(p): return open(p, encoding='utf-8').read()

js = re.search(r"var LANGS = '([^']+)'", read('src/web/hub/core/assets/shell/12-language.js')).group(1).split()
php = re.findall(r"'([\w-]+)'", re.search(r'const HUB_LANGS = \[([^\]]+)\]', read('src/web/hub/core/lib/settings.php')).group(1))
LANG = 'src/web/hub/core/assets/lang/'
PAGES = re.findall(r"'(\w+)'", re.search(r'LANG_PAGES = \[([^\]]*)\]', read('src/web/hub/core/assets/shell/12-language.js')).group(1))   # pages with their own lines
codes = lambda d: sorted(os.path.basename(f)[:-3] for f in glob.glob(d + '*') if not os.path.isdir(f))
files = codes(LANG)
share_js = re.search(r'const LANGS = "([^"]+)"', read('src/web/files/assets/share.js')).group(1).split()   # the page of a shared file has its own list
dirs = sorted(os.path.basename(f) for f in glob.glob(LANG + '*') if os.path.isdir(f))
check('L1 the page, the server and the files list the same %d languages, for the bar and for each page' % len(js), js == php and sorted(js) == files and dirs == sorted(PAGES + ['share']) and all(codes(LANG + p + '/') == files for p in dirs) and sorted(share_js) == files, (js, php, files, dirs, PAGES))

FORMS = {'pl': ['one', 'few', 'many'], 'uk': ['one', 'few', 'many'], 'ru': ['one', 'few', 'many'], 'cs': ['one', 'few', 'other'], 'ro': ['one', 'few', 'other']}
for c in ('id', 'vi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant'): FORMS[c] = ['other']
marks = lambda x: set(re.findall(r'\{\w+\}', x))
plural = lambda k: '|' in k and ' | ' not in k   # "label | URL" is a text with a bar in it
KEYS, broken, bad = {}, [], []
for page in [''] + PAGES + ['share']:   # the page of a shared file reads only its own
    D = {}
    for c in files:
        t = read(LANG + (page + '/' if page else '') + c + '.js')
        try: D[c] = json.loads(t[t.index('{'):t.rindex('}') + 1])   # what 12-language.js does
        except ValueError as e: broken.append((page, c, str(e)))
    keys = KEYS[page] = [k for k in D.get('sv', {}) if k != '_forms']
    for c, d in D.items():
        want = FORMS.get(c, ['one', 'other'])
        if not page and d.get('_forms') != want: bad.append((c, '_forms', d.get('_forms')))
        diff = set(keys) ^ (set(d) - {'_forms'})
        if diff: bad.append((page, c, 'lines', sorted(diff)[:5]))
        for k in keys:
            v = d.get(k, '')
            if not v.strip(): bad.append((page, c, 'empty', k)); continue
            got = v.split('|') if plural(k) else [v]
            if len(got) != (len(want) if plural(k) else 1) or not plural(k) and v.count('|') != k.count('|'): bad.append((page, c, 'forms', k, v))
            words = marks(k.split('|')[-1] if plural(k) else k)
            # the form for 1 may do without the number ("every day"): when the English does, or where that form is for 1 alone (in Russian and Ukrainian it is for 21 too)
            one = [words, words - {'{n}'}] if plural(k) and len(got) > 1 and ('{n}' not in k.split('|')[0] or c not in ('ru', 'uk')) else [words]
            if marks(got[0]) not in one or any(marks(g) != words for g in got[1:]): bad.append((page, c, 'filled-in words', k, v))
            if any(g.count('<b>') != k.split('|')[-1 if plural(k) else 0].count('<b>') for g in got) or v.count('<b>') != v.count('</b>') or re.search(r'<(?!/?b>)', v): bad.append((page, c, 'tags', k, v))
            if k.endswith('…') != v.endswith('…'): bad.append((page, c, 'a choice that opens more keeps its …', k, v))
check('L2 every language file can be read', not broken, broken)
twice = sorted(k for p in PAGES for k in KEYS[p] if k in KEYS[''])
keys = [k for p in KEYS for k in KEYS[p]]
check('L3 every language has the same %d lines, with their filled-in words, tags and plural forms' % len(keys), not bad and not twice, bad[:6] or twice)

src = '\n'.join(read(f) for f in glob.glob('src/web/**/*.js', recursive=True) + glob.glob('src/web/**/*.php', recursive=True) + glob.glob('src/web/*/index.html')
                if '/assets/lang/' not in f and '/tools/assets/' not in f and '/designs' not in f)
plain = src.replace("\\'", "'").replace('\\"', '"')
plain += '\n' + read('src/web/home/designs/designs.json')   # the names and sentences of the Animated Designs
plain += '\n'.join(re.sub(r'\s*([<>])\s*', r'\1', html.unescape(read(f).replace('&lt;', '').replace('&gt;', ''))) for f in glob.glob('src/web/*/index.html') + ['src/web/home/index.php'])   # the pages as they are read: & for &amp;, no line breaks around a tag
def shown(k):   # as one text, as a list name (Weight: { ... } in the converter), before a name ('Tab saved: ' + title), or a message put together from its pieces, which trm() finds
    if any(q + k + e in plain for q in '\'"`>' for e in '\'"`<') or re.search(r'\b' + re.escape(k) + r':\s*[{\[]', plain) or any(q + k + ': ' in plain for q in '\'"`'): return True
    bits = [x for x in re.split(r'\{\w+\}', k) if x.strip(' .:')]
    return '{' in k and all(any(q + x in plain for q in '\'"`') or x + "'" in plain for x in bits)
# messages put together from pieces: (the line of the language file, the pieces as they stand in the code). A piece that is reworded fails here.
PIECES = [(r'.+ (tabs are|presets are) locked with a different passphrase\. .+', ["' tabs are'", "'Your Files, Cards and saved presets are'", "' locked with a different passphrase. Type it under “Earlier Passphrase” and they move to the new one.'"]),
          (r'\{name\} has changed on another device\. .+', ["' has changed on another device. "]),
          (r'The server refused the user name or password.+', ["'The server refused the user name or password'", "' (or this account may not do that here).'"]),
          (r'Saved \{name\} and removed .+', ["'Saved '", "' and removed '", "' older '", "'copies'"]),
          (r'Tested: it opens, .+', ["'It opens, and every part in it can be read.'", "' Tested: '"]),
          (r'\{n\} holder\|.+', ["'holder')"]),
          (r'locked \(too big for a backup file: .+', ["', locked'", "' (too big for a backup file: copy the folder site-data/files)'"]),
          (r'Ask your host to switch this site to PHP .+', ["' Ask your host to switch this site to PHP 8.4 or newer (in cPanel: MultiPHP Manager).'"]),
          (r'The schedule \(the cron job\) .+', ["'The schedule (the cron job) has not run for '", "' hours'", "'The schedule (the cron job) is not set up'", "', so no messages or automatic backups go out.'"]),
          (r'\{n\} file is not part of this version .+', ["' not part of this version of the site. '"]),
          (r'\{n\} file was changed by hand.+', ["' changed by hand.'"]),
          (r'Can write: (.+)', ["'Can write: '"]), (r'The Site Cannot Save in Its (.+)', ["'The Site Cannot Save in Its '"]),
          (r'Reach: (.+)', ["'Reach: '"]), (r'Your Server Cannot Reach (.+)', ["'Your Server Cannot Reach '"]),
          (r'No connection: \{why\}\. .+', ['Your host may block outgoing requests; ask them to allow outbound HTTPS.', "' Until then, update with a zip.'", "' Link icons then fall back to being loaded by the visitor\\'s browser.'"])]
def pieced(k):
    for pat, bits in PIECES:
        m = re.fullmatch(pat, k)
        if m: return all(b in src for b in bits) and all("'" + g.replace("'", "\\'") + "'" in src for g in (m.groups() if pat.endswith('(.+)') else ()))
    return False
def tools_texts():
    """The texts of Tools: the plain strings in the first part of every tr(...) in tools-src, and the names and sentences of tools.json."""
    src_, out = 'tools-src/src/', set()
    for f in glob.glob(src_ + '*.js') + glob.glob(src_ + 'lib/*.js') + glob.glob(src_ + 'tools/*.js'):
        s = read(f)
        for m in re.finditer(r'(?<![\w.])tr\(', s):
            deep, j, q = 0, m.end() - 1, ''
            while True:   # up to its comma or its end
                c = s[j]
                if q:
                    if c == '\\': j += 1
                    elif c == q: q = ''
                elif c in '\'"`': q = c
                elif c in '([{': deep += 1
                elif c in ')]}':
                    deep -= 1
                    if not deep: break
                elif c == ',' and deep == 1: break
                j += 1
            for t in re.findall(r"'((?:[^'\\]|\\.)*)'", s[m.end():j]):
                t = re.sub(r'\\(.)', lambda e: '\n' if e.group(1) == 'n' else e.group(1), t)
                if re.search('[A-Za-z]{2}', t): out.add(t)
    d = json.loads(read(src_ + 'tools.json'))
    return out | {c[k] for c in d['categories'] for k in ('name', 'desc')} | {t[k] for t in d['tools'] for k in ('name', 'short', 'desc')}
TOOLS = tools_texts()
def help_texts():
    """The tours, the hover hints and the Quick Tips: lists in the code, shown through tr() where they are drawn."""
    s, one = 'src/web/hub/core/assets/shell/', r"'((?:[^'\\]|\\.)*)'"
    hints = read(s + '58-hints.js'); hints = hints[hints.index('var HINTS'):hints.index('HINT_STATE')]
    out = re.findall('(?:h|p): ' + one, read(s + '82-page-tours.js')) + re.findall(r"^\s+'?[\w-]+'?: " + one, hints, re.M)
    for t in re.findall(r'step\(' + one + ', ' + one, read('src/web/home/assets/app/70-tour.js')) + re.findall('title: ' + one + ', text: ' + one, read(s + '57-first-use-tips.js')): out += t
    return {t.replace("\\'", "'") for t in out}
def share_texts():
    """The page of a shared file: the words of the page and of its script, and the two refusals the server words itself."""
    api = read('src/web/files/api.php')
    return set(re.findall(r'data-t>([^<]+)<', read('src/web/files/share.html'))) | set(re.findall(r'(?:\btr|\bfail)\((?:j0?\.error \|\| )?"([^"]+)"', read('src/web/files/assets/share.js'))) \
        | {t for t in ('Too many wrong passwords. Wait ten minutes and try again.', 'This link needs its password.') if t in api}
HELP, SHARE = help_texts(), share_texts()
gone = [k for k in keys if k not in TOOLS and k not in HELP and k not in SHARE and not pieced(k) and not shown(k) and not (plural(k) and all(shown(x) for x in k.split('|')))]
check('L4 every line is a text the site still shows', not gone, gone)

used = set()
for f in ['src/web/hub/core/assets/shell.js', 'src/web/hub/core/assets/tabs.js', 'src/web/home/assets/app.js'] + ['src/web/%s/assets/%s.js' % (p, p) for p in PAGES if p not in ('home', 'tools', 'help')] + ['src/web/links/assets/links-import.js', 'src/web/hub/core/assets/shell-admin.js']:
    for m in re.finditer(r"\b(?:tr|msgP)\((?:'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\")\s*[,)]", read(f)):
        used.add((m.group(1) or m.group(2) or '').replace("\\'", "'"))
lacks = sorted(t for t in HELP if t not in KEYS['help'] and t not in KEYS['']) + sorted(SHARE ^ set(KEYS['share']))
check('L7 every tour, hint and tip has a line, and the page of a shared file has exactly its own (%d and %d texts)' % (len(HELP), len(SHARE)), len(HELP) > 150 and len(SHARE) > 25 and not lacks, lacks)
LATER = {'Welcome!', 'Choose a password to begin.', 'Password (at least 8 characters)', 'Site Name', 'Create My Site', 'Later', 'Use at least 8 characters.', 'Could not save.'}   # the first set-up: before a language can be chosen
missing = sorted(u for u in used if re.search('[A-Za-z]{2}', u) and u not in keys and u not in LATER)
used |= TOOLS
lacks = sorted(t for t in TOOLS if t not in KEYS['tools'] and t not in KEYS[''])   # Tools reads the common file and its own
check('L6 every text of Tools has a line in the common file or in that of Tools (%d texts)' % len(TOOLS), len(TOOLS) > 1000 and not lacks, lacks)
check('L5 every text given to tr() in the bar, on Home and on the translated pages has a line in the languages (%d texts)' % len(used), not missing, missing)
sys.exit(check.done())
