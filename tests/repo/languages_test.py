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
dirs = sorted(os.path.basename(f) for f in glob.glob(LANG + '*') if os.path.isdir(f))
check('L1 the page, the server and the files list the same %d languages, for the bar and for each page' % len(js), js == php and sorted(js) == files and dirs == sorted(PAGES) and all(codes(LANG + p + '/') == files for p in PAGES), (js, php, files, dirs, PAGES))

FORMS = {'pl': ['one', 'few', 'many'], 'uk': ['one', 'few', 'many'], 'ru': ['one', 'few', 'many'], 'cs': ['one', 'few', 'other'], 'ro': ['one', 'few', 'other']}
for c in ('id', 'vi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant'): FORMS[c] = ['other']
marks = lambda x: set(re.findall(r'\{\w+\}', x))
plural = lambda k: '|' in k and ' | ' not in k   # "label | URL" is a text with a bar in it
KEYS, broken, bad = {}, [], []
for page in [''] + PAGES:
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
            if any(marks(g) != marks(k.split('|')[-1] if plural(k) else k) for g in got): bad.append((page, c, 'filled-in words', k, v))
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
gone = [k for k in keys if not shown(k) and not (plural(k) and all(shown(x) for x in k.split('|')))]
check('L4 every line is a text the site still shows', not gone, gone)

used = set()
for f in ['src/web/hub/core/assets/shell.js', 'src/web/hub/core/assets/tabs.js', 'src/web/home/assets/app.js'] + ['src/web/%s/assets/%s.js' % (p, p) for p in PAGES if p != 'home'] + glob.glob('src/web/links/assets/links-import.js'):
    for m in re.finditer(r"\b(?:tr|msgP)\((?:'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\")\s*[,)]", read(f)):
        used.add((m.group(1) or m.group(2) or '').replace("\\'", "'"))
LATER = {'Welcome!', 'Choose a password to begin.', 'Password (at least 8 characters)', 'Site Name', 'Create My Site', 'Later', 'Use at least 8 characters.', 'Could not save.'}   # the first set-up: before a language can be chosen
missing = sorted(u for u in used if re.search('[A-Za-z]{2}', u) and u not in keys and u not in LATER)
check('L5 every text given to tr() in the bar, on Home and on the translated pages has a line in the languages (%d texts)' % len(used), not missing, missing)
sys.exit(check.done())
